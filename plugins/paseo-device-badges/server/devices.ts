import { execCommand } from "@getpaseo/plugin/server";
import type { DeviceStatus } from "../shared/status";
import type { SimulatorConfig } from "./config";

const COMMAND_TIMEOUT_MS = 5_000;
// daemon 은 로그인 셸의 PATH 를 받지 않을 수 있어 Homebrew 위치를 직접 시도한다.
const ADB_CANDIDATES = ["adb", "/opt/homebrew/bin/adb", "/usr/local/bin/adb"];

async function run(command: string, args: string[]): Promise<string | null> {
  try {
    const { stdout } = await execCommand(command, args, { timeout: COMMAND_TIMEOUT_MS });
    return stdout;
  } catch {
    return null;
  }
}

async function listenerPids(port: number): Promise<string[]> {
  const pids = await run("lsof", ["-nP", `-iTCP:${port}`, "-sTCP:LISTEN", "-t"]);
  return pids?.split("\n").filter(Boolean) ?? [];
}

async function processCwd(pid: string): Promise<string | null> {
  const fields = await run("lsof", ["-a", "-p", pid, "-d", "cwd", "-Fn"]);
  const line = fields?.split("\n").find((value) => value.startsWith("n"));
  return line ? line.slice(1) : null;
}

interface SimctlDevice {
  udid: string;
  name: string;
  state: string;
}

async function readSimulators(config: SimulatorConfig): Promise<DeviceStatus["simulators"]> {
  const json = await run("xcrun", ["simctl", "list", "devices", "booted", "-j"]);
  let runtimes: Record<string, SimctlDevice[]>;
  try {
    runtimes = (JSON.parse(json ?? "") as { devices: Record<string, SimctlDevice[]> }).devices;
  } catch {
    return [];
  }
  const devices = Object.values(runtimes)
    .flat()
    .filter((device) => device.state === "Booted" && device.name.startsWith(config.namePrefix));

  return Promise.all(
    devices.map(async (device) => {
      const port = await readSimulatorPort(device.udid, config);
      return {
        worktreeName: device.name.slice(config.namePrefix.length),
        port,
        listening: port !== null && (await listenerPids(port)).length > 0,
      };
    }),
  );
}

async function readSimulatorPort(udid: string, config: SimulatorConfig): Promise<number | null> {
  const container = await run("xcrun", ["simctl", "get_app_container", udid, config.bundleId, "data"]);
  if (!container) return null;
  const plist = `${container.trim()}/Library/Preferences/${config.bundleId}.plist`;
  const value = await run("/usr/libexec/PlistBuddy", ["-c", `Print :${config.portPrefKey}`, plist]);
  const port = Number.parseInt(value?.trim() ?? "", 10);
  return Number.isInteger(port) ? port : null;
}

let adbPath: string | null = null;

// 못 찾은 결과는 기억하지 않는다. 플러그인을 켠 뒤에 adb 를 설치해도 다음 조회에서 찾게 하려는 것이다.
async function findAdb(): Promise<string | null> {
  if (adbPath) return adbPath;
  for (const candidate of ADB_CANDIDATES) {
    if ((await run(candidate, ["version"])) !== null) return (adbPath = candidate);
  }
  return null;
}

async function readAdbReverses(): Promise<DeviceStatus["adbReverses"]> {
  const adb = await findAdb();
  if (!adb) return [];
  const devices = await run(adb, ["devices"]);
  const serials = (devices ?? "")
    .split("\n")
    .map((line) => line.split("\t"))
    .filter(([, state]) => state?.trim() === "device")
    .map(([serial]) => serial);

  const macPorts = new Set<number>();
  for (const serial of serials) {
    const list = await run(adb, ["-s", serial, "reverse", "--list"]);
    for (const line of (list ?? "").split("\n")) {
      // 형식: "<connection> tcp:<기기 포트> tcp:<Mac 포트>"
      const match = line.trim().match(/tcp:\d+\s+tcp:(\d+)$/);
      if (match) macPorts.add(Number(match[1]));
    }
  }

  const reverses = await Promise.all(
    [...macPorts].map(async (macPort) => {
      const cwds = await Promise.all((await listenerPids(macPort)).map(processCwd));
      return cwds
        .filter((cwd): cwd is string => cwd !== null)
        .map((listenerCwd) => ({ macPort, listenerCwd }));
    }),
  );
  return reverses.flat();
}

export async function readDeviceStatus(simulator: SimulatorConfig | null): Promise<DeviceStatus> {
  const [simulators, adbReverses] = await Promise.all([
    simulator ? readSimulators(simulator) : [],
    readAdbReverses(),
  ]);
  return { simulators, adbReverses };
}
