import type { PluginButtonRegistration, PluginClientContext } from "@getpaseo/plugin/client";
import { Dimensions, Platform } from "react-native";
import { claimAutoOpen, seedAutoOpen } from "../shared";

// 앱이 이보다 좁으면 Explorer 가 대화를 덮는다.
const COMPACT_WIDTH = 600;

function explorerCoversChat(): boolean {
  return Dimensions.get("window").width < COMPACT_WIDTH;
}

// 새 워크스페이스는 Explorer 가 접힌 채 만들어지고, Paseo 에는 이 기본값을 바꾸는 설정이 없다. 그래서 워크스페이스마다
// 한 번 참조 탭(panelId)을 열어 둔다. 그 뒤로 닫거나 바꾸는 것은 건드리지 않고, 다시 여는 길로 헤더 버튼을 남긴다.
export function contributeRefsAutoOpen(client: PluginClientContext, { panelId }: { panelId: string }): () => void {
  let stopped = false;
  let release: (() => unknown) | null = null;
  let opened: Set<string> | null = null;
  const buttons = new Map<string, PluginButtonRegistration>();
  const waiting = new Map<string, () => void>();

  const open = (workspaceId: string, intent: "reveal" | "background") =>
    client.workspaceLayout(workspaceId).open({ panelId }, { placement: { type: "explorer" }, intent });

  const stopWaiting = (workspaceId: string) => {
    waiting.get(workspaceId)?.();
    waiting.delete(workspaceId);
  };

  const openOnce = async (workspaceId: string) => {
    const claimed = await client.rpc(claimAutoOpen, { workspaceId });
    if (!claimed.open || stopped) return;
    // 다른 플러그인이 먼저 Explorer 를 열었으면 그 탭을 가리지 않는다.
    const { explorer } = client.workspaceLayout(workspaceId).get();
    open(workspaceId, explorer.visible ? "background" : "reveal");
  };

  const openWhenReady = (workspaceId: string) => {
    if (Platform.OS !== "web" || !opened || opened.has(workspaceId) || waiting.has(workspaceId)) return;
    const layout = client.workspaceLayout(workspaceId);
    const attempt = () => {
      // 앱이 이 워크스페이스의 배치를 아직 모르면 pane 이 없고, 그때 열면 오류가 난다.
      if (layout.get().panes.length === 0 || explorerCoversChat()) return;
      stopWaiting(workspaceId);
      opened?.add(workspaceId);
      openOnce(workspaceId).catch((error: unknown) => console.error("refs auto-open failed", error));
    };
    waiting.set(workspaceId, layout.subscribe(attempt));
    attempt();
  };

  const follow = (workspace: { id: string; archivingAt: string | null }) => {
    if (stopped || workspace.archivingAt) return;
    if (!buttons.has(workspace.id)) {
      buttons.set(
        workspace.id,
        client.addHeaderButton({
          id: "refs-auto-open",
          workspaceId: workspace.id,
          button: {
            title: "참조 열기",
            label: "참조",
            icon: "Ticket",
            behavior: { kind: "action", onPress: () => void open(workspace.id, "reveal") },
          },
        }),
      );
    }
    openWhenReady(workspace.id);
  };

  const unfollow = (workspaceId: string) => {
    stopWaiting(workspaceId);
    buttons.get(workspaceId)?.remove();
    buttons.delete(workspaceId);
  };

  void (async () => {
    const { entries, pageInfo, subscription } = await client.paseo.workspaces.list({ subscribe: {} });
    release = () => subscription.release();
    if (stopped) return void release();
    subscription.subscribe({
      snapshot: (snapshot) => snapshot.entries.forEach(follow),
      update: (message) => {
        if (message.type !== "workspace_update") return;
        if (message.payload.kind === "remove") unfollow(message.payload.id);
        else follow(message.payload.workspace);
      },
    });
    entries.forEach(follow);
    // 빠뜨린 기존 워크스페이스는 새것으로 여겨 열게 되므로 끝까지 읽는다.
    const workspaceIds = entries.map(({ id }) => id);
    for (let cursor = pageInfo.nextCursor; cursor; ) {
      const page = await client.paseo.workspaces.list({ page: { limit: 200, cursor } });
      page.entries.forEach(follow);
      workspaceIds.push(...page.entries.map(({ id }) => id));
      cursor = page.pageInfo.nextCursor;
    }
    const seeded = await client.rpc(seedAutoOpen, { workspaceIds });
    opened = new Set(seeded.opened);
    if (!stopped) for (const workspaceId of buttons.keys()) openWhenReady(workspaceId);
  })().catch((error: unknown) => {
    if (!stopped) console.error("refs auto-open observation failed", error);
  });

  return () => {
    stopped = true;
    void release?.();
    for (const workspaceId of [...buttons.keys()]) unfollow(workspaceId);
  };
}
