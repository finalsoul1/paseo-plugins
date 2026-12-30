import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

interface PaseoConfig {
  plugins?: Record<string, { path?: string }>;
}

// 플러그인 서버에는 import.meta.url 이 없어서 설치 폴더를 Paseo 설정에서 찾는다.
// 설치할 때 --id 로 이름을 바꿀 수 있어 ID 대신 폴더 안의 스킬 파일로 구분한다.
export function findSkillPath(): string | undefined {
  const home = process.env.PASEO_HOME || join(homedir(), ".paseo");
  const { plugins = {} } = JSON.parse(readFileSync(join(home, "config.json"), "utf8")) as PaseoConfig;
  return Object.values(plugins)
    .map(({ path }) => path && join(path, "skills", "workspace-archive", "SKILL.md"))
    .find((path) => path && existsSync(path));
}
