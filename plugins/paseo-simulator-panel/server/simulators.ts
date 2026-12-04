import { execCommand, spawnProcess } from "@getpaseo/plugin/server";

export interface Simulator {
  udid: string;
  name: string;
  state: string;
}

async function listSimulators(bootedOnly: boolean): Promise<Simulator[]> {
  const args = ["simctl", "list", "devices", ...(bootedOnly ? ["booted"] : []), "-j"];
  const { stdout } = await execCommand("xcrun", args, { timeout: 10_000 });
  return Object.values((JSON.parse(stdout) as { devices: Record<string, Simulator[]> }).devices).flat();
}

export async function findSimulator(name: string): Promise<Simulator | null> {
  const matches = (await listSimulators(false)).filter((device) => device.name === name);
  // 같은 이름이 런타임마다 있을 수 있다. 켜진 것을 고른다.
  return matches.find((device) => device.state === "Booted") ?? matches[0] ?? null;
}

export async function bootedNames(): Promise<Set<string>> {
  const devices = await listSimulators(true);
  return new Set(devices.filter((device) => device.state === "Booted").map((device) => device.name));
}

export async function isBooted(udid: string): Promise<boolean> {
  return (await listSimulators(true)).some((device) => device.udid === udid && device.state === "Booted");
}

export function worktreeName(directory: string): string {
  return directory.replace(/\/+$/, "").split("/").pop() ?? "";
}

export function copyToPasteboard(udid: string, text: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawnProcess("xcrun", ["simctl", "pbcopy", udid], { stdio: ["pipe", "ignore", "pipe"] });
    let stderr = "";
    child.stderr?.on("data", (chunk: Buffer) => (stderr += chunk.toString()));
    child.once("error", reject);
    child.once("exit", (code) => (code === 0 ? resolve() : reject(new Error(stderr.trim() || `simctl pbcopy 종료 코드 ${code}`))));
    child.stdin?.end(text);
  });
}
