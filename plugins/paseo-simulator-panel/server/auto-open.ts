import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { resolveSimulator, type SimulatorWorkspace } from "paseo-sim-mapping/shared";
import { listSimulators, loadSimMappingConfig, loadSimulatorMap } from "paseo-sim-mapping/server";
import { CACHE_DIR } from "./config";
import { sleep } from "./sleep";

const POLL_MS = 5_000;
// 사용자가 닫은 탭을 다시 열지 않으려고, 한 번 자동으로 연 워크스페이스를 기록한다.
const OPENED_FILE = join(CACHE_DIR, "auto-opened.json");

interface WorkspaceEntry {
  id: string;
  workspaceDirectory: string;
  workspaceKind: SimulatorWorkspace["kind"];
}

interface WorkspaceLister {
  workspaces: {
    list(options?: { page?: { limit: number; cursor?: string } }): Promise<{
      entries: readonly WorkspaceEntry[];
      pageInfo: { nextCursor: string | null; hasMore: boolean };
    }>;
  };
}

let opened: Promise<Set<string>> | null = null;
let writing = Promise.resolve();

// 파일이 없거나 깨졌으면 빈 기록으로 시작한다. 깨진 채로 두면 자동 열기가 매번 실패한다.
function readOpened(): Promise<Set<string>> {
  opened ??= readFile(OPENED_FILE, "utf8")
    .then((text) => {
      const value: unknown = JSON.parse(text);
      return new Set(Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : []);
    })
    .catch(() => new Set<string>());
  return opened;
}

// 패널이 여러 워크스페이스를 한꺼번에 기록하면 쓰기가 겹쳐 파일이 잘릴 수 있어 차례로 쓴다.
export function markOpened(workspaceId: string): Promise<void> {
  writing = writing
    .then(async () => {
      const ids = await readOpened();
      if (ids.has(workspaceId)) return;
      ids.add(workspaceId);
      await mkdir(CACHE_DIR, { recursive: true });
      await writeFile(OPENED_FILE, JSON.stringify([...ids]));
    })
    .catch((error) => console.error(`[simulator-panel] 자동 열기 기록 실패: ${String(error)}`));
  return writing;
}

async function listWorkspaces(paseo: WorkspaceLister) {
  const entries: WorkspaceEntry[] = [];
  let cursor: string | undefined;
  do {
    const result = await paseo.workspaces.list({ page: { limit: 200, cursor } });
    entries.push(...result.entries);
    cursor = result.pageInfo.hasMore ? (result.pageInfo.nextCursor ?? undefined) : undefined;
  } while (cursor);
  return entries;
}

async function findTargets(paseo: WorkspaceLister): Promise<string[]> {
  const config = await loadSimMappingConfig("simulator-panel");
  if (!config) return [];
  const devices = await listSimulators();
  if (!devices.some((device) => device.state === "Booted")) return [];
  const map = await loadSimulatorMap(config, "simulator-panel");
  // 패널과 같은 기기를 골라야, 열어 둔 탭이 「꺼져 있음」을 보여 주는 일이 없다.
  const hasBootedSimulator = (entry: WorkspaceEntry) =>
    resolveSimulator(
      { id: entry.id, kind: entry.workspaceKind, directory: entry.workspaceDirectory },
      devices,
      map,
      config.namePrefix,
    )?.state === "Booted";
  const ids = await readOpened();
  return (await listWorkspaces(paseo))
    .filter((workspace) => !ids.has(workspace.id) && hasBootedSimulator(workspace))
    .map((workspace) => workspace.id);
}

// 앱이 아직 그 워크스페이스를 모르면 탭을 열지 못하므로, 기록되기 전까지 같은 목록을 매번 다시 보낸다.
export async function watchAutoOpen(
  paseo: WorkspaceLister,
  push: (event: { workspaceIds: string[] }) => Promise<void>,
  signal: AbortSignal,
): Promise<void> {
  while (!signal.aborted) {
    try {
      const workspaceIds = await findTargets(paseo);
      if (workspaceIds.length > 0 && !signal.aborted) await push({ workspaceIds });
    } catch (error) {
      // 플러그인을 멈출 때는 구독이 끝나기 전에 daemon 연결이 먼저 끊긴다. 그 밖의 연결 끊김도 다음 주기에 다시 시도한다.
      if ((error as Error).name !== "DaemonConnectionError") {
        console.error(`[simulator-panel] 자동 열기 대상 확인 실패: ${String(error)}`);
      }
    }
    await sleep(POLL_MS, signal);
  }
}
