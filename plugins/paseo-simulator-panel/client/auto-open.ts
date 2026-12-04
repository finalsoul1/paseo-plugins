import type { PluginClientContext } from "@getpaseo/plugin/client";
import { autoOpenTargets, markAutoOpened } from "../shared/auto-open";

const PANEL_ID = "paseo-simulator-panel/simulator";

async function autoOpenSimulatorTab(client: PluginClientContext, workspaceId: string): Promise<void> {
  try {
    const layout = client.workspaceLayout(workspaceId);
    const before = layout.get();
    if (!before.tabs.some((tab) => tab.panelId === PANEL_ID)) {
      layout.open({ panelId: "simulator" }, { placement: { type: "explorer" } });
      // 자동 열기 때문에 사용자가 접어 둔 Explorer 가 펼쳐지지 않게 한다.
      if (!before.explorer.visible && layout.get().explorer.visible) layout.explorer.hide();
    }
    await client.rpc(markAutoOpened, { workspaceId });
  } catch (error) {
    // 앱이 워크스페이스 목록을 아직 받지 않았으면 PluginWorkspaceUnavailableError 가 난다. 다음 알림 때 다시 시도한다.
    console.warn(`[simulator-panel] ${workspaceId} 탭 자동 열기 실패`, error);
  }
}

const RESUBSCRIBE_MS = 5_000;

// 구독이 오류로 닫히면 다시 구독하지 않는 한 자동 열기가 멈춘다.
export function watchAutoOpen(client: PluginClientContext): () => void {
  let disposed = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stop: (() => void) | undefined;
  const subscribe = () => {
    const handle = client.subscribe(
      autoOpenTargets,
      {},
      ({ workspaceIds }) => {
        for (const workspaceId of workspaceIds) void autoOpenSimulatorTab(client, workspaceId);
      },
      {
        onClosed: () => {
          if (!disposed) timer = setTimeout(subscribe, RESUBSCRIBE_MS);
        },
      },
    );
    handle.ready.catch(() => undefined);
    stop = () => handle();
  };
  subscribe();
  return () => {
    disposed = true;
    clearTimeout(timer);
    stop?.();
  };
}
