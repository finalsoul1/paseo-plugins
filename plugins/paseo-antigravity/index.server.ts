import type { PluginServerContext } from "@getpaseo/plugin/server";
import { createAntigravityUsageSource } from "./server/usage.js";

export default function contribute(server: PluginServerContext) {
  server.registerUsageSource(createAntigravityUsageSource());
  return () => {};
}
