import { homedir } from "node:os";
import path from "node:path";

const SERVER_ARGS: Record<string, string[]> = {
  aside: ["mcp"],
  "aside-memory": ["mcp", "--memory"],
};

export function asideServers() {
  // The daemon PATH does not include ~/.local/bin, where the Aside installer puts the CLI.
  const command = path.join(homedir(), ".local", "bin", "aside");
  return Object.fromEntries(
    Object.entries(SERVER_ARGS).map(([name, args]) => [name, { type: "stdio" as const, command, args }]),
  );
}
