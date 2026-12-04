import type { PluginServerContext } from "@getpaseo/plugin/server";
import { killOrphans } from "./server/serve-sim";
import { SessionManager } from "./server/sessions";
import { watchSimulator as watch } from "./server/watch";
import { watchSimulator } from "./shared/panel";

export default function contribute(server: PluginServerContext) {
  const sessions = new SessionManager();
  const cleaned = killOrphans();

  server.handle(watchSimulator, async ({ directory }, { push, signal }) => {
    await cleaned;
    await watch(sessions, directory, push, signal);
  });
  return () => sessions.stopAll();
}
