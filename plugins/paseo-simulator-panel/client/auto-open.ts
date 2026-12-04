import type { PluginClientContext } from "@getpaseo/plugin/client";
import { autoOpenTargets, markAutoOpened } from "../shared/auto-open";

async function autoOpenSimulatorTab(client: PluginClientContext, workspaceId: string): Promise<void> {
  try {
    const layout = client.workspaceLayout(workspaceId);
    // 패널이 보여야 serve-sim 이 뜨므로, 이미 있는 탭이어도 앞으로 가져오고 접힌 Explorer 는 펼친다.
    layout.open({ panelId: "simulator" }, { placement: { type: "explorer" } });
    layout.explorer.show();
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
