import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";

// 플러그인 서버는 cwd 가 "/" 이고 import.meta.url 도 없어서 플러그인 폴더 기준 경로를 쓸 수 없다.
export const CONFIG_PATH = join(homedir(), ".config", "paseo-simulator-panel", "config.json");
export const CACHE_DIR = join(homedir(), ".cache", "paseo-simulator-panel");

const ConfigSchema = z.object({
  namePrefix: z.string().min(1),
  hideSimulatorApp: z.boolean().optional(),
  workspaceMapFile: z.string().min(1).optional(),
});

const WorkspaceMapSchema = z.record(z.string(), z.string());

export type PanelConfig = z.infer<typeof ConfigSchema>;

// 파일을 고친 뒤 플러그인을 다시 로드하지 않아도 되게, 확인할 때마다 다시 읽는다.
export async function loadConfig(): Promise<PanelConfig | null> {
  let raw: unknown;
  try {
    raw = JSON.parse(await readFile(CONFIG_PATH, "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      console.error(`[simulator-panel] ${CONFIG_PATH} 읽기 실패: ${String(error)}`);
    }
    return null;
  }
  const parsed = ConfigSchema.safeParse(raw);
  if (!parsed.success) {
    console.error(`[simulator-panel] ${CONFIG_PATH} 형식 오류: ${parsed.error.message}`);
    return null;
  }
  return parsed.data;
}

function expandHome(path: string): string {
  return path === "~" || path.startsWith("~/") ? join(homedir(), path.slice(1)) : path;
}

export function normalizeDirectory(directory: string): string {
  return directory.replace(/\/+$/, "");
}

// 파일이 없거나 깨졌으면 빈 매핑을 돌려줘 이름 규칙으로 찾게 한다.
export async function loadWorkspaceMap(config: PanelConfig): Promise<Map<string, string>> {
  if (!config.workspaceMapFile) return new Map();
  const path = expandHome(config.workspaceMapFile);
  let raw: unknown;
  try {
    raw = JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      console.error(`[simulator-panel] ${path} 읽기 실패: ${String(error)}`);
    }
    return new Map();
  }
  const parsed = WorkspaceMapSchema.safeParse(raw);
  if (!parsed.success) {
    console.error(`[simulator-panel] ${path} 형식 오류: ${parsed.error.message}`);
    return new Map();
  }
  return new Map(Object.entries(parsed.data).map(([directory, udid]) => [normalizeDirectory(directory), udid]));
}
