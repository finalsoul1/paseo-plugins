import { readFile } from "node:fs/promises";
import { execCommand } from "@getpaseo/plugin/server";
import { listSimulators, loadSimMappingConfig, loadSimulatorMap } from "paseo-sim-mapping/server";
import type { Simulator } from "paseo-sim-mapping/shared";
import { z } from "zod";
import type { AdbDevice, DeviceStatus } from "../shared/status";
import { ADB_USAGE_PATH, type SimulatorConfig } from "./config";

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

async function readSimulators(config: SimulatorConfig): Promise<DeviceStatus["simulators"]> {
  let devices: Simulator[];
  try {
    devices = await listSimulators();
  } catch {
    return [];
  }
  return Promise.all(
    devices.map(async ({ udid, name, state }) => {
      if (state !== "Booted") return { udid, name, state, port: null, localDev: null, listening: false };
      const prefs = await readSimulatorPrefs(udid, config);
      return { udid, name, state, ...prefs, listening: prefs.port !== null && (await listenerPids(prefs.port)).length > 0 };
    }),
  );
}

async function readSimulatorPrefs(udid: string, config: SimulatorConfig) {
  const container = await run("xcrun", ["simctl", "get_app_container", udid, config.bundleId, "data"]);
  if (!container) return { port: null, localDev: null };
  const plist = `${container.trim()}/Library/Preferences/${config.bundleId}.plist`;
  const read = async (key: string) =>
    (await run("/usr/libexec/PlistBuddy", ["-c", `Print :${key}`, plist]))?.trim() ?? null;

  const port = Number.parseInt((await read(config.portPrefKey)) ?? "", 10);
  const localDev = config.localDevPrefKey ? await read(config.localDevPrefKey) : null;
  return {
    port: Number.isInteger(port) ? port : null,
    localDev: localDev === "true" ? true : localDev === "false" ? false : null,
  };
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

const UsageSchema = z.record(z.string(), z.object({ cwd: z.string(), at: z.number(), workspaceId: z.string().optional() }));

async function readAdbUsage(): Promise<z.infer<typeof UsageSchema>> {
  try {
    return UsageSchema.parse(JSON.parse(await readFile(ADB_USAGE_PATH, "utf8")));
  } catch {
    return {};
  }
}

const models = new Map<string, string | null>();

async function readModel(adb: string, serial: string): Promise<string | null> {
  if (!models.has(serial)) {
    const model = (await run(adb, ["-s", serial, "shell", "getprop", "ro.product.model"]))?.trim();
    if (model === undefined) return null;
    models.set(serial, model || null);
  }
  return models.get(serial) ?? null;
}

async function readAdbDevices(): Promise<AdbDevice[]> {
  const adb = await findAdb();
  if (!adb) return [];
  const devices = await run(adb, ["devices"]);
  const serials = (devices ?? "")
    .split("\n")
    .map((line) => line.split("\t"))
    .filter(([, state]) => state?.trim() === "device")
    .map(([serial]) => serial);
  const usage = await readAdbUsage();

  return Promise.all(
    serials.map(async (serial) => {
      const list = await run(adb, ["-s", serial, "reverse", "--list"]);
      const reverses = (list ?? "").split("\n").flatMap((line) => {
        // 형식: "<connection> tcp:<기기 포트> tcp:<Mac 포트>"
        const match = line.trim().match(/tcp:(\d+)\s+tcp:(\d+)$/);
        return match ? [{ devicePort: Number(match[1]), macPort: Number(match[2]) }] : [];
      });
      // -s 없이 실행한 기록은 "*" 로 남으므로, 그 기록과 이 기기 기록 중 최근 것을 쓴다.
      const candidates = [usage[serial], usage["*"]].filter((value) => value !== undefined);
      const lastUse = candidates.sort((a, b) => b.at - a.at)[0] ?? null;
      return { serial, model: await readModel(adb, serial), reverses, lastUse };
    }),
  );
}

async function readListeners(macPorts: number[]): Promise<DeviceStatus["listeners"]> {
  const listeners = await Promise.all(
    macPorts.map(async (macPort) => {
      const cwds = await Promise.all((await listenerPids(macPort)).map(processCwd));
      return cwds.filter((cwd): cwd is string => cwd !== null).map((cwd) => ({ macPort, cwd }));
    }),
  );
  return listeners.flat();
}

async function readSimulatorMapping(): Promise<DeviceStatus["simulatorMapping"]> {
  const config = await loadSimMappingConfig("device-badges");
  if (!config) return null;
  return { namePrefix: config.namePrefix, map: await loadSimulatorMap(config, "device-badges") };
}

export async function readDeviceStatus(simulator: SimulatorConfig | null): Promise<DeviceStatus> {
  const simulatorMapping = simulator ? await readSimulatorMapping() : null;
  const [simulators, adbDevices] = await Promise.all([
    simulator && simulatorMapping ? readSimulators(simulator) : [],
    readAdbDevices(),
  ]);
  const macPorts = new Set(adbDevices.flatMap((device) => device.reverses.map(({ macPort }) => macPort)));
  return { simulators, simulatorMapping, adbDevices, listeners: await readListeners([...macPorts]) };
}
