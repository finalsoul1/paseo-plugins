import type { PluginServerContext } from "@getpaseo/plugin/server";
import { deleteMappedSimulator, loadSimMappingConfig } from "paseo-sim-mapping/server";
import { markOpened, watchAutoOpen } from "./server/auto-open";
import { killOrphans } from "./server/serve-sim";
import { SessionManager } from "./server/sessions";
import { copyToPasteboard } from "./server/simulators";
import { watchSimulator as watch } from "./server/watch";
import { autoOpenTargets, markAutoOpened } from "./shared/auto-open";
import { copyToSimulator, watchSimulator } from "./shared/panel";

export default function contribute(server: PluginServerContext) {
  const sessions = new SessionManager();
  const cleaned = killOrphans();

  server.handle(watchSimulator, async (workspace, { push, signal }) => {
    await cleaned;
    await watch(sessions, workspace, push, signal);
  });
  server.handle(autoOpenTargets, async (_input, { paseo, push, signal }) => {
    await watchAutoOpen(paseo, push, signal);
  });
  server.handle(markAutoOpened, async ({ workspaceId }) => {
    await markOpened(workspaceId);
    return {};
  });
  server.handle(copyToSimulator, async ({ udid, text }) => {
    await copyToPasteboard(udid, text);
    return {};
  });
  // worktree teardown 에는 워크스페이스 id 가 넘어오지 않아, id 로 매핑한 시뮬레이터는 여기서 지운다.
  // 정리는 이 플러그인 한 곳에서만 한다.
  server.addHook("workspace.archive.after", async ({ workspace }) => {
    const config = await loadSimMappingConfig("simulator-panel");
    if (!config) return;
    await deleteMappedSimulator(config, workspace.id, "simulator-panel").catch((error) =>
      console.error(`[simulator-panel] 보관된 워크스페이스 ${workspace.id}의 시뮬레이터 정리 실패: ${String(error)}`),
    );
  });
  return () => sessions.stopAll();
}
