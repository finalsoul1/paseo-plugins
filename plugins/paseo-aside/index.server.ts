import type { PluginServerContext } from "@getpaseo/plugin/server";
import { asideServers } from "./server/aside";

export default function contribute(server: PluginServerContext) {
  server.addHook("agent.open.before", async ({ request }) => {
    if (!request.capabilities.mcpServers) return;
    return { ...request, mcpServers: { ...request.mcpServers, ...asideServers() } };
  });
  return () => {};
}
