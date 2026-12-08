import { readFile, rename, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { execCommand } from "@getpaseo/plugin/server";
import { z } from "zod";
import type { Simulator, SimulatorMap } from "../shared";

// 플러그인 서버는 cwd 가 "/" 이고 import.meta.url 도 없어서 홈 디렉터리 기준 경로를 쓴다.
export const SIM_MAPPING_CONFIG_PATH = join(homedir(), ".config", "paseo-sim-mapping", "config.json");

const ConfigSchema = z.object({
  namePrefix: z.string().min(1),
  workspaceMapFile: z.string().min(1).optional(),
});

const MapSchema = z.record(z.string(), z.string());

export type SimMappingConfig = z.infer<typeof ConfigSchema>;

async function readJson(path: string, label: string): Promise<unknown> {
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      console.error(`[${label}] ${path} 읽기 실패: ${String(error)}`);
    }
    return undefined;
  }
}

// 파일을 고친 뒤 플러그인을 다시 로드하지 않아도 되게, 부를 때마다 다시 읽는다.
export async function loadSimMappingConfig(label: string): Promise<SimMappingConfig | null> {
  const raw = await readJson(SIM_MAPPING_CONFIG_PATH, label);
  if (raw === undefined) return null;
  const parsed = ConfigSchema.safeParse(raw);
  if (!parsed.success) {
    console.error(`[${label}] ${SIM_MAPPING_CONFIG_PATH} 형식 오류: ${parsed.error.message}`);
    return null;
  }
  return parsed.data;
}

function expandHome(path: string): string {
  return path === "~" || path.startsWith("~/") ? join(homedir(), path.slice(1)) : path;
}

export function simulatorMapPath(config: SimMappingConfig): string | null {
  return config.workspaceMapFile ? expandHome(config.workspaceMapFile) : null;
}

async function readMap(path: string, label: string): Promise<SimulatorMap | null> {
  const raw = await readJson(path, label);
  if (raw === undefined) return null;
  const parsed = MapSchema.safeParse(raw);
  if (!parsed.success) {
    console.error(`[${label}] ${path} 형식 오류: ${parsed.error.message}`);
    return null;
  }
  return parsed.data;
}

// 파일이 없거나 깨졌으면 빈 매핑을 돌려줘 이름 규칙으로 찾게 한다.
export async function loadSimulatorMap(config: SimMappingConfig, label: string): Promise<SimulatorMap> {
  const path = simulatorMapPath(config);
  return (path ? await readMap(path, label) : null) ?? {};
}

export async function listSimulators(options: { bootedOnly?: boolean } = {}): Promise<Simulator[]> {
  const args = ["simctl", "list", "devices", ...(options.bootedOnly ? ["booted"] : []), "-j"];
  const { stdout } = await execCommand("xcrun", args, { timeout: 10_000 });
  return Object.values((JSON.parse(stdout) as { devices: Record<string, Simulator[]> }).devices).flat();
}

// 이름 규칙으로만 찾은 기기는 지우지 않는다. directory 워크스페이스에서는 다른 워크스페이스가 쓰는 기기일 수 있다.
export async function deleteMappedSimulator(config: SimMappingConfig, workspaceId: string, label: string): Promise<void> {
  const path = simulatorMapPath(config);
  const map = path ? await readMap(path, label) : null;
  const udid = map?.[workspaceId];
  if (!path || !map || !udid) return;
  // 스크립트에 이름을 직접 넘기면 두 워크스페이스가 한 기기를 매핑할 수 있다. 그때는 매핑만 지운다.
  const shared = Object.entries(map).some(([id, value]) => id !== workspaceId && value === udid);
  if (!shared && !(await deleteSimulator(udid, workspaceId, label))) return;
  // 삭제하는 동안 스크립트가 다른 워크스페이스를 기록했을 수 있어 다시 읽고 이 키만 지운다. 읽지 못하면 덮어쓰지 않는다.
  const latest = await readMap(path, label);
  if (!latest) return;
  const { [workspaceId]: _removed, ...rest } = latest;
  const tmp = `${path}.${process.pid}.tmp`;
  await writeFile(tmp, `${JSON.stringify(rest, null, 2)}\n`);
  await rename(tmp, path);
}

async function deleteSimulator(udid: string, workspaceId: string, label: string): Promise<boolean> {
  // 이미 꺼져 있으면 shutdown 이 실패하므로 결과를 보지 않는다. 꺼지면 serve-sim 도 스스로 끝난다.
  await execCommand("xcrun", ["simctl", "shutdown", udid], { timeout: 30_000 }).catch(() => undefined);
  try {
    await execCommand("xcrun", ["simctl", "delete", udid], { timeout: 30_000 });
    console.log(`[${label}] 보관된 워크스페이스 ${workspaceId}의 시뮬레이터 삭제: ${udid}`);
    return true;
  } catch (error) {
    // teardown 이나 사용자가 먼저 지웠으면 매핑만 지우면 된다.
    if (!(await listSimulators()).some((device) => device.udid === udid)) return true;
    console.error(`[${label}] 시뮬레이터 삭제 실패: ${udid}: ${String(error)}`);
    return false;
  }
}
