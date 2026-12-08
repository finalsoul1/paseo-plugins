import { readFile } from "node:fs/promises";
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

// 파일이 없거나 깨졌으면 빈 매핑을 돌려줘 이름 규칙으로 찾게 한다.
export async function loadSimulatorMap(config: SimMappingConfig, label: string): Promise<SimulatorMap> {
  const path = simulatorMapPath(config);
  if (!path) return {};
  const raw = await readJson(path, label);
  if (raw === undefined) return {};
  const parsed = MapSchema.safeParse(raw);
  if (!parsed.success) {
    console.error(`[${label}] ${path} 형식 오류: ${parsed.error.message}`);
    return {};
  }
  return parsed.data;
}

export async function listSimulators(options: { bootedOnly?: boolean } = {}): Promise<Simulator[]> {
  const args = ["simctl", "list", "devices", ...(options.bootedOnly ? ["booted"] : []), "-j"];
  const { stdout } = await execCommand("xcrun", args, { timeout: 10_000 });
  return Object.values((JSON.parse(stdout) as { devices: Record<string, Simulator[]> }).devices).flat();
}
