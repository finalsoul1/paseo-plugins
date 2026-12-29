import type { RpcInput } from "@getpaseo/plugin";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { LINK_KIND, type getWorkspaceRefs, type Ref, type WorkspaceRefs } from "../shared";
import { readConversation, type Conversation } from "./conversation";
import { listDocuments } from "./documents";

export type Paseo = Parameters<Parameters<PluginServerContext["handle"]>[1]>[1]["paseo"];

export interface Meta {
  title: string | null;
  state: string | null;
  url: string | null;
  preview: string | null;
  // 조회는 됐지만 없는 번호다. 추정한 참조면 목록에서 뺀다.
  missing: boolean;
  failed: boolean;
  // 머지·닫힘·해결된 항목이다. 다시 바뀔 일이 드물어서 오래 캐시한다.
  final: boolean;
  badges: Ref["badges"];
}

export const EMPTY_META: Meta = { title: null, state: null, url: null, preview: null, missing: false, failed: false, final: false, badges: [] };

export interface RepoContext {
  remote: string | null;
}

export interface WorkspaceContext extends RepoContext {
  workspaceId: string;
  title: string;
  directory: string | null;
  branch: string | null;
  // 사용자가 새로고침을 눌렀다. 어댑터가 따로 두는 캐시도 건너뛴다.
  refresh: boolean;
}

export interface Checklist {
  path: string;
  items: { id: string; title: string; done: boolean }[];
}

export interface RefsAdapter<T extends { kind: string }> {
  key(target: T): string;
  label(target: T): string;
  guessed(target: T): boolean;
  // 대화에서 알아낸 제목이다. 있으면 조회한 제목보다 먼저 쓴다.
  title?(target: T): string | null;
  // 문서 목록에서 뺄 경로다.
  ignoreDocument?(path: string): boolean;
  // 체크리스트 항목을 가리키는 참조면 그 항목 id 다. 이런 참조는 목록에 넣지 않고 「최근 언급」에만 쓴다.
  checklistItem(target: T): string | null;
  extract(text: string, repo: RepoContext): T[];
  pinned(workspace: WorkspaceContext): Promise<{ targets: T[]; checklist: Checklist | null }>;
  // 캐시에 없는 대상만 받는다. 결과는 key(target) 로 찾는다.
  resolve(targets: T[], options: { refresh: boolean }): Promise<Map<string, Meta>>;
}

const RESULT_TTL_MS = 15_000;
const OPEN_TTL_MS = 5 * 60_000;
const FINAL_TTL_MS = 60 * 60_000;
// 권한 없는 프로젝트처럼 계속 실패하는 참조를 매번 다시 묻지 않도록 실패도 잠깐 캐시한다.
const FAILED_TTL_MS = 60_000;
const SCAN_CONCURRENCY = 4;

export function ttlFor(meta: Meta): number {
  if (meta.failed) return FAILED_TTL_MS;
  return meta.final || meta.missing ? FINAL_TTL_MS : OPEN_TTL_MS;
}

const run = promisify(execFile);

async function git(directory: string, args: string[]): Promise<string | null> {
  try {
    const { stdout } = await run("git", ["-C", directory, ...args], { timeout: 5_000 });
    return stdout.trim() || null;
  } catch {
    return null;
  }
}

interface Tally<T> {
  target: T;
  mentions: number;
  lastMentionedAt: number;
  title: string | null;
}

interface CachedMeta {
  meta: Meta;
  stale: boolean;
  expiresAt: number;
}

interface Build {
  turnKey: string | null;
  refresh: boolean;
  promise: Promise<WorkspaceRefs>;
}

export interface RefsServiceOptions {
  // 오래된 참조까지 다 조회하면 원본 요청이 너무 많아진다. 최근 언급 순으로 이만큼만 보여 준다.
  maxTickets?: number;
  maxLinks?: number;
  maxDocuments?: number;
}

export function createRefsService<T extends { kind: string }>(adapter: RefsAdapter<T>, options: RefsServiceOptions = {}) {
  const maxTickets = options.maxTickets ?? 40;
  const maxLinks = options.maxLinks ?? 30;
  const maxDocuments = options.maxDocuments ?? 30;
  const results = new Map<string, { value: WorkspaceRefs; turnKey: string | null; at: number }>();
  const inFlight = new Map<string, Build>();
  const metaCache = new Map<string, CachedMeta>();
  const conversations = new Map<string, Map<string, Conversation<T>>>();

  async function resolveCached(targets: T[], refresh: boolean): Promise<Map<string, CachedMeta>> {
    const now = Date.now();
    const pending = targets.filter((target) => {
      const cached = metaCache.get(adapter.key(target));
      return !cached || now >= cached.expiresAt || (refresh && !cached.meta.final);
    });
    if (pending.length > 0) {
      for (const [key, meta] of await adapter.resolve(pending, { refresh })) {
        const known = metaCache.get(key)?.meta;
        const stale = meta.failed && !!known && !known.failed && !known.missing;
        metaCache.set(key, { meta: stale ? known : meta, stale, expiresAt: Date.now() + ttlFor(meta) });
      }
    }
    return new Map(
      targets.flatMap((target) => {
        const key = adapter.key(target);
        const cached = metaCache.get(key);
        return cached ? [[key, cached] as const] : [];
      }),
    );
  }

  function dedupe(targets: T[]): T[] {
    const seen = new Set<string>();
    return targets.filter((target) => {
      const key = adapter.key(target);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  function toRef(target: T, metas: Map<string, CachedMeta>, tally: Tally<T> | undefined): Ref[] {
    const key = adapter.key(target);
    const guessed = adapter.guessed(target);
    const { meta, stale = false } = metas.get(key) ?? {};
    if (meta?.missing && guessed) return [];
    return [
      {
        key,
        kind: target.kind,
        label: adapter.label(target),
        title: tally?.title ?? meta?.title ?? null,
        state: meta?.state ?? null,
        url: meta?.url ?? null,
        preview: meta?.preview ?? null,
        guessed,
        failed: !meta || meta.failed || meta.missing,
        stale,
        badges: meta?.badges ?? [],
        mentions: tally?.mentions ?? 0,
        lastMentionedAt: tally?.lastMentionedAt ?? null,
      },
    ];
  }

  async function tallyConversation(workspaceId: string, repo: RepoContext, paseo: Paseo) {
    const tallies = new Map<string, Tally<T>>();
    const written = new Map<string, number>();
    let turnStartedAt: number | null = null;
    let incomplete = false;
    const agents = await workspaceAgents(workspaceId, paseo);
    const known = conversations.get(workspaceId);
    const current = new Map<string, Conversation<T>>();
    for (let start = 0; start < agents.length; start += SCAN_CONCURRENCY) {
      await Promise.all(
        agents.slice(start, start + SCAN_CONCURRENCY).map(async ({ id }) => {
          try {
            current.set(id, await readConversation(id, known?.get(id), adapter.extract, repo, paseo));
          } catch (error) {
            const before = known?.get(id);
            if (before) current.set(id, before);
            incomplete = true;
            console.error(`refs: timeline ${id} failed: ${error instanceof Error ? error.message : String(error)}`);
          }
        }),
      );
    }
    conversations.set(workspaceId, current);
    for (const { id } of agents) {
      for (const row of current.get(id)?.rows ?? []) {
        if (row.user) turnStartedAt = Math.max(turnStartedAt ?? 0, row.at);
        for (const path of row.documents) {
          if (!adapter.ignoreDocument?.(path)) written.set(path, Math.max(written.get(path) ?? 0, row.at));
        }
        for (const target of row.targets) {
          const key = adapter.key(target);
          const tally = tallies.get(key) ?? { target, mentions: 0, lastMentionedAt: row.at, title: null };
          tally.mentions += 1;
          tally.lastMentionedAt = Math.max(tally.lastMentionedAt, row.at);
          tally.title = adapter.title?.(target) ?? tally.title;
          tallies.set(key, tally);
        }
      }
    }
    return { tallies, written, turnStartedAt, incomplete };
  }

  async function build(input: RpcInput<typeof getWorkspaceRefs>, paseo: Paseo): Promise<WorkspaceRefs> {
    const { directory, refresh } = input;
    const [remote, branch] = directory
      ? await Promise.all([git(directory, ["remote", "get-url", "origin"]), git(directory, ["branch", "--show-current"])])
      : [null, null];
    const repo = { remote };
    const [pinned, { tallies, written, turnStartedAt, incomplete }] = await Promise.all([
      adapter.pinned({ workspaceId: input.workspaceId, title: input.title, directory, remote, branch, refresh }),
      tallyConversation(input.workspaceId, repo, paseo),
    ]);

    const pinnedTargets = dedupe(pinned.targets);
    const pinnedKeys = new Set(pinnedTargets.map((target) => adapter.key(target)));
    const recent = [...tallies.values()]
      .filter(({ target }) => adapter.checklistItem(target) === null && !pinnedKeys.has(adapter.key(target)))
      .sort((a, b) => b.lastMentionedAt - a.lastMentionedAt);
    const mentioned = [
      ...recent.filter(({ target }) => target.kind !== LINK_KIND).slice(0, maxTickets),
      ...recent.filter(({ target }) => target.kind === LINK_KIND).slice(0, maxLinks),
    ];

    const checklistMentions = new Map<string, number>();
    for (const { target, lastMentionedAt } of tallies.values()) {
      const id = adapter.checklistItem(target);
      if (id !== null) checklistMentions.set(id, Math.max(checklistMentions.get(id) ?? 0, lastMentionedAt));
    }

    const [metas, documents] = await Promise.all([
      resolveCached([...pinnedTargets, ...mentioned.map(({ target }) => target)], refresh),
      listDocuments(written, directory, maxDocuments),
    ]);
    return {
      pinned: pinnedTargets.flatMap((target) => toRef(target, metas, tallies.get(adapter.key(target)))),
      checklist: pinned.checklist
        ? {
            path: pinned.checklist.path,
            items: pinned.checklist.items.map((item) => ({ ...item, lastMentionedAt: checklistMentions.get(item.id) ?? null })),
          }
        : null,
      documents,
      incomplete,
      mentioned: mentioned.flatMap((tally) => toRef(tally.target, metas, tally)),
      turnStartedAt,
      fetchedAt: Date.now(),
    };
  }

  return {
    workspaceRefs(input: RpcInput<typeof getWorkspaceRefs>, paseo: Paseo): Promise<WorkspaceRefs> {
      const { workspaceId, turnKey, refresh } = input;
      const cached = results.get(workspaceId);
      if (!refresh && cached && cached.turnKey === turnKey && Date.now() - cached.at < RESULT_TTL_MS) return Promise.resolve(cached.value);
      const running = inFlight.get(workspaceId);
      if (running && running.turnKey === turnKey && (running.refresh || !refresh)) return running.promise;
      // 앞선 조회는 이번 턴의 대화를 다 읽지 못했을 수 있어서, 끝나기를 기다렸다가 새로 만든다.
      const promise = Promise.resolve(running?.promise.catch(() => undefined))
        .then(() => build(input, paseo))
        .then((value) => {
          results.set(workspaceId, { value, turnKey, at: Date.now() });
          return value;
        })
        .finally(() => {
          if (inFlight.get(workspaceId)?.promise === promise) inFlight.delete(workspaceId);
        });
      inFlight.set(workspaceId, { turnKey, refresh, promise });
      return promise;
    },
  };
}

// 에이전트 목록은 워크스페이스로 거를 수 없고 한 번에 200개까지라서, 끝까지 넘기며 고른다.
async function workspaceAgents(workspaceId: string, paseo: Paseo): Promise<{ id: string }[]> {
  const agents: { id: string }[] = [];
  let cursor: string | undefined;
  do {
    const { entries, pageInfo } = await paseo.agents.list({ page: { limit: 200, cursor } });
    for (const { agent } of entries) if (agent.workspaceId === workspaceId) agents.push(agent);
    cursor = pageInfo.hasMore ? (pageInfo.nextCursor ?? undefined) : undefined;
  } while (cursor);
  return agents;
}
