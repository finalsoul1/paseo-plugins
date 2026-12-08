import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";

// 플러그인 서버는 cwd 가 "/" 이고 import.meta.url 도 없어서 플러그인 폴더 기준 경로를 쓸 수 없다.
export const CONFIG_PATH = join(homedir(), ".config", "paseo-simulator-panel", "config.json");
export const CACHE_DIR = join(homedir(), ".cache", "paseo-simulator-panel");

const ConfigSchema = z.object({
  hideSimulatorApp: z.boolean().optional(),
});

export type PanelConfig = z.infer<typeof ConfigSchema>;

// 고친 뒤 다시 로드하지 않아도 되게 확인할 때마다 다시 읽는다.
export async function loadPanelConfig(): Promise<PanelConfig> {
  let raw: unknown;
  try {
    raw = JSON.parse(await readFile(CONFIG_PATH, "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      console.error(`[simulator-panel] ${CONFIG_PATH} 읽기 실패: ${String(error)}`);
    }
    return {};
  }
  const parsed = ConfigSchema.safeParse(raw);
  if (!parsed.success) {
    console.error(`[simulator-panel] ${CONFIG_PATH} 형식 오류: ${parsed.error.message}`);
    return {};
  }
  return parsed.data;
}
