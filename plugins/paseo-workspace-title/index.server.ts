import type { PluginServerContext } from "@getpaseo/plugin/server";
import { readConversation, type PaseoApi } from "./server/conversation";
import { generateTitle } from "./server/generate";
import { refreshTitleRpc } from "./shared/rpc";

const PENDING_KEY = "paseo-workspace-title.pending";
const PARENT_LABEL = "paseo.parent-agent-id";
// 메시지당 1,500자로 자르면 최대 약 10,000 토큰(2026-12-11 측정)이라 haiku 호출이 몇 초 안에 끝난다.
const RECENT_TURNS = 3;

async function refreshTitle(
  paseo: PaseoApi,
  workspaceId: string,
  currentTitle: string | null,
  agent: { id: string; title: string | null },
) {
  const conversation = await readConversation(paseo, agent.id, RECENT_TURNS, agent.title);
  const title = await generateTitle(conversation, currentTitle);
  if (title) await paseo.workspaces.ref(workspaceId).setTitle(title);
  return title;
}

// 다른 워크스페이스의 에이전트가 위임해 만든 에이전트는 그 워크스페이스의 주 에이전트라 갱신 대상에 넣는다.
async function isSubAgent(paseo: PaseoApi, workspaceId: string, parentAgentId: string | null | undefined) {
  if (!parentAgentId) return false;
  const parent = paseo.agents.ref(parentAgentId);
  await parent.refresh();
  return parent.workspaceId === workspaceId;
}

export default function contribute(server: PluginServerContext) {
  // 같은 워크스페이스의 turn 이 거의 동시에 끝나면 둘 다 대기 표시를 지우기 전에 읽는다.
  const claimed = new Set<string>();

  const removeCreate = server.addHook("workspace.create.after", async ({ workspace }, { paseo }) => {
    await paseo.workspaces.ref(workspace.id).setMetadata({ [PENDING_KEY]: true });
  });

  const removeTurn = server.addHook("agent.turn.after", async ({ agent, outcome }, { paseo }) => {
    const { workspaceId } = agent;
    if (outcome.kind !== "completed" || !workspaceId || agent.background || claimed.has(workspaceId)) return;
    claimed.add(workspaceId);
    try {
      const workspace = paseo.workspaces.ref(workspaceId);
      const snapshot = await workspace.refresh();
      if (snapshot?.metadata?.[PENDING_KEY] !== true) return;
      if (await isSubAgent(paseo, workspaceId, agent.parentAgentId)) return;
      // 생성이 실패해도 다음 응답에서 다시 시도하지 않는다. 그 사이 사용자가 고친 제목을 덮어쓸 수 있다.
      await workspace.setMetadata({ [PENDING_KEY]: null });
      const title = await refreshTitle(paseo, workspaceId, snapshot.name ?? null, agent);
      if (!title) console.warn(`[workspace-title] ${workspaceId}: 제목을 만들지 못함`);
    } catch (error) {
      console.error(`[workspace-title] ${workspaceId}: 자동 갱신 실패`, error);
    } finally {
      claimed.delete(workspaceId);
    }
  });

  server.handle(refreshTitleRpc, async ({ workspaceId }, { paseo }) => {
    const { entries } = await paseo.agents.list({
      filter: { workspaceId },
      sort: [{ key: "updated_at", direction: "desc" }],
      page: { limit: 20 },
    });
    let agent = null;
    for (const { agent: candidate } of entries) {
      if (!(await isSubAgent(paseo, workspaceId, candidate.labels?.[PARENT_LABEL]))) {
        agent = candidate;
        break;
      }
    }
    if (!agent) return { title: null };
    try {
      const snapshot = await paseo.workspaces.ref(workspaceId).refresh();
      return { title: await refreshTitle(paseo, workspaceId, snapshot?.name ?? null, agent) };
    } catch (error) {
      console.error(`[workspace-title] ${workspaceId}: 메뉴 갱신 실패`, error);
      return { title: null };
    }
  });

  return () => {
    removeCreate();
    removeTurn();
  };
}
