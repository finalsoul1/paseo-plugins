import type { Paseo, RepoContext } from "./service";

const PAGE_LIMIT = 200;
const MAX_RESTARTS = 2;
const DOCUMENT_PATTERN = /\.(md|mdx|html?)$/i;
const DIFF_HEADER = /^diff --git a\/.+ b\/(.+)$/gm;

interface Row<T> {
  seq: number;
  at: number;
  user: boolean;
  targets: T[];
  documents: string[];
}

export interface Conversation<T> {
  epoch: string;
  // 번호만 적힌 참조의 프로젝트는 remote 로 정해져서, remote 가 바뀌면 처음부터 다시 읽는다.
  remote: string | null;
  // 마지막 턴이 시작한 자리다. 그 뒤의 행은 진행 중에 내용이 바뀔 수 있어서 다음에 다시 읽는다.
  settledSeq: number;
  rows: Row<T>[];
}

type Extract<T> = (text: string, repo: RepoContext) => T[];
type Page = Awaited<ReturnType<ReturnType<Paseo["agents"]["ref"]>["timeline"]["refetch"]>>;

// 도구 결과에는 파일 내용과 명령 출력의 번호가 섞여 있어서, 도구 호출에서는 쓰거나 고친 문서의 경로만 본다.
function toRow<T>(entry: Page["entries"][number], extract: Extract<T>, repo: RepoContext): Row<T> | null {
  const { item } = entry;
  const base = { seq: entry.seqStart, at: Date.parse(entry.timestamp) || 0, user: false, targets: [], documents: [] };
  if (item.type === "user_message" || item.type === "assistant_message") {
    return { ...base, user: item.type === "user_message", targets: extract(item.text, repo) };
  }
  if (item.type !== "tool_call" || item.status !== "completed") return null;
  const { detail } = item;
  if (detail.type !== "write" && detail.type !== "edit") return null;
  // Codex 는 여러 파일을 한 번에 고치면 filePath 에 첫 파일만 넣고 나머지는 diff 머리글에만 적는다.
  const inDiff = detail.type === "edit" ? [...(detail.unifiedDiff ?? "").matchAll(DIFF_HEADER)].map((match) => match[1] ?? "") : [];
  const documents = [...new Set([detail.filePath, ...inDiff])].filter((path) => DOCUMENT_PATTERN.test(path));
  return documents.length > 0 ? { ...base, documents } : null;
}

// 한 번에 최근 200행까지만 받을 수 있어서, 처음에는 끝까지 거슬러 읽고 다음부터는 전에 읽은 자리까지만 읽는다.
export async function readConversation<T>(
  agentId: string,
  previous: Conversation<T> | undefined,
  extract: Extract<T>,
  repo: RepoContext,
  paseo: Paseo,
): Promise<Conversation<T>> {
  const { timeline } = paseo.agents.ref(agentId);
  for (let restarts = 0; ; restarts += 1) {
    let page = await timeline.refetch({ direction: "tail", limit: PAGE_LIMIT });
    const { epoch } = page;
    const known = previous?.epoch === epoch && previous.remote === repo.remote ? previous : undefined;
    let rows: Row<T>[] = [];
    let replaced = false;
    for (;;) {
      rows = [...page.entries.flatMap((entry) => toRow(entry, extract, repo) ?? []), ...rows];
      const start = page.entries[0]?.seqStart;
      if (known && start !== undefined && start <= known.settledSeq) {
        rows = [...known.rows.filter((row) => row.seq < start), ...rows];
        break;
      }
      if (!page.hasOlder || !page.startCursor) break;
      page = await timeline.refetch({ direction: "before", cursor: page.startCursor, limit: PAGE_LIMIT });
      // 읽는 사이에 대화가 통째로 바뀌었다. 앞에서 읽은 행과 이어 붙일 수 없다.
      if (page.epoch !== epoch || page.staleCursor || page.reset) {
        replaced = true;
        break;
      }
    }
    if (!replaced) return { epoch, remote: repo.remote, settledSeq: rows.findLast((row) => row.user)?.seq ?? 0, rows };
    if (restarts >= MAX_RESTARTS) throw new Error("대화가 계속 바뀌어 끝까지 읽지 못했습니다");
  }
}
