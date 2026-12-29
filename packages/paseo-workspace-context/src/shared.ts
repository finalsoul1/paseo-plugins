import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

// 링크는 원본을 조회하지 않고, 패널에서 티켓과 다른 구역에 따로 모은다.
export const LINK_KIND = "link";

export const refSchema = z.object({
  key: z.string(),
  kind: z.string(),
  label: z.string(),
  title: z.string().nullable(),
  state: z.string().nullable(),
  url: z.string().nullable(),
  preview: z.string().nullable(),
  // 번호만 보고 출처를 짐작한 참조다.
  guessed: z.boolean(),
  failed: z.boolean(),
  // 다시 받지 못해서 전에 받은 제목과 상태를 보여 준다.
  stale: z.boolean(),
  badges: z.array(z.object({ label: z.string(), tone: z.enum(["danger", "warning", "success"]) })),
  mentions: z.number(),
  lastMentionedAt: z.number().nullable(),
});

export type Ref = z.infer<typeof refSchema>;

export const checklistItemSchema = z.object({
  id: z.string(),
  title: z.string(),
  done: z.boolean(),
  lastMentionedAt: z.number().nullable(),
});

export type ChecklistItem = z.infer<typeof checklistItemSchema>;

export const documentSchema = z.object({
  // 워크스페이스 안이면 상대 경로, 밖이면 절대 경로다. Paseo 의 파일 탭이 받는 형식과 같다.
  path: z.string(),
  title: z.string().nullable(),
  writtenAt: z.number(),
});

export type Document = z.infer<typeof documentSchema>;

export const workspaceRefsSchema = z.object({
  pinned: z.array(refSchema),
  checklist: z.object({ path: z.string(), items: z.array(checklistItemSchema) }).nullable(),
  documents: z.array(documentSchema),
  mentioned: z.array(refSchema),
  // 대화 일부를 읽지 못해 빠진 참조가 있을 수 있다.
  incomplete: z.boolean(),
  // 마지막 사용자 메시지 시각이다. 이보다 나중에 언급된 참조에 「방금」을 붙인다.
  turnStartedAt: z.number().nullable(),
  fetchedAt: z.number(),
});

export type WorkspaceRefs = z.infer<typeof workspaceRefsSchema>;

// 처음 부를 때 받은 워크스페이스는 모두 이미 연 것으로 기록한다. 그래야 전부터 있던 워크스페이스가 한꺼번에 열리지 않는다.
export const seedAutoOpen = defineRpc({
  name: "refs.seed-auto-open",
  input: z.object({ workspaceIds: z.array(z.string()) }),
  output: z.object({ opened: z.array(z.string()) }),
});

export const claimAutoOpen = defineRpc({
  name: "refs.claim-auto-open",
  input: z.object({ workspaceId: z.string() }),
  output: z.object({ open: z.boolean() }),
});

export const getWorkspaceRefs = defineRpc({
  name: "refs.workspace",
  input: z.object({
    workspaceId: z.string(),
    title: z.string(),
    directory: z.string().nullable(),
    // 턴이 시작하거나 끝나면 바뀌는 값이다. 다르면 캐시한 결과를 쓰지 않는다.
    turnKey: z.string().nullable(),
    refresh: z.boolean(),
  }),
  output: workspaceRefsSchema,
});

// 패널 검색이다. 이미 받은 항목의 번호와 제목에서만 찾아서, 검색 때문에 원본 조회가 늘지 않는다.
export function matchesSearch(search: string, ...fields: (string | null)[]): boolean {
  const needle = search.trim().toLowerCase();
  if (!needle) return true;
  return fields.some((field) => field?.toLowerCase().includes(needle));
}
