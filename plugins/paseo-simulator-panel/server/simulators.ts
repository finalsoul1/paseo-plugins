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

export async function allSimulators(): Promise<Simulator[]> {
  return listSimulators(false);
}

// 이름은 사람이 바꿀 수 있어서, 기록된 UDID 가 아직 있으면 그것을 우선한다.
export function pickSimulator(devices: Simulator[], udid: string | undefined, name: string): Simulator | null {
  const mapped = udid ? devices.find((device) => device.udid === udid) : undefined;
  if (mapped) return mapped;
  const matches = devices.filter((device) => device.name === name);
  // 같은 이름이 런타임마다 있을 수 있다. 켜진 것을 고른다.
  return matches.find((device) => device.state === "Booted") ?? matches[0] ?? null;
}

export async function isBooted(udid: string): Promise<boolean> {
  return (await listSimulators(true)).some((device) => device.udid === udid && device.state === "Booted");
}

export function worktreeName(directory: string): string {
  return directory.replace(/\/+$/, "").split("/").pop() ?? "";
}

const PBCOPY_TIMEOUT_MS = 10_000;

export function copyToPasteboard(udid: string, text: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawnProcess("xcrun", ["simctl", "pbcopy", udid], { stdio: ["pipe", "ignore", "pipe"] });
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error("simctl pbcopy 가 응답하지 않는다"));
    }, PBCOPY_TIMEOUT_MS);
    child.stderr?.on("data", (chunk: Buffer) => (stderr += chunk.toString()));
    // simctl 이 stdin 을 다 읽기 전에 끝나면 EPIPE 가 난다. 리스너가 없으면 플러그인 서버가 죽는다.
    child.stdin?.on("error", () => undefined);
    child.once("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.once("exit", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(stderr.trim() || `simctl pbcopy 종료 코드 ${code}`));
    });
    child.stdin?.end(text);
  });
}
