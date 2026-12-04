import type { PluginServerContext } from "@getpaseo/plugin/server";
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

  server.handle(watchSimulator, async ({ directory }, { push, signal }) => {
    await cleaned;
    await watch(sessions, directory, push, signal);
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
  return () => sessions.stopAll();
}
