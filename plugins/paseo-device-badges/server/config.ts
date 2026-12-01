import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";

// 플러그인 서버는 cwd 가 "/" 이고 import.meta.url 도 없어서 플러그인 폴더 기준 경로를 쓸 수 없다.
export const CONFIG_PATH = join(homedir(), ".config", "paseo-device-badges", "config.json");
// Claude Code 훅이 에이전트가 adb 를 실행할 때마다 기록한다. 형식: { "<serial 또는 *>": { "cwd", "at" } }
export const ADB_USAGE_PATH = join(homedir(), ".cache", "paseo-device-badges", "adb-usage.json");

const SimulatorConfigSchema = z.object({
  namePrefix: z.string().min(1),
  bundleId: z.string().min(1),
  portPrefKey: z.string().min(1),
  localDevPrefKey: z.string().min(1).optional(),
});

const ConfigSchema = z.object({ simulator: SimulatorConfigSchema.optional() });

export type SimulatorConfig = z.infer<typeof SimulatorConfigSchema>;

export async function loadSimulatorConfig(): Promise<SimulatorConfig | null> {
  let raw: unknown;
  try {
    raw = JSON.parse(await readFile(CONFIG_PATH, "utf8"));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      console.error(`[device-badges] ${CONFIG_PATH} 읽기 실패: ${String(error)}`);
    }
    return null;
  }
  const parsed = ConfigSchema.safeParse(raw);
  if (!parsed.success) {
    console.error(`[device-badges] ${CONFIG_PATH} 형식 오류: ${parsed.error.message}`);
    return null;
  }
  return parsed.data.simulator ?? null;
}
