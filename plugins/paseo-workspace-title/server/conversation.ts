import type { PluginHookContext } from "@getpaseo/plugin/server";

export type PaseoApi = PluginHookContext["paseo"];

export interface Turn {
  questions: string[];
  answer: string | null;
}

export interface Conversation {
  firstQuestion: string | null;
  recentTurns: Turn[];
}

// wholeTurns 가 이 개수에서 가장 오래된 turn 의 시작까지 늘려 주므로, 도구 호출이 많은 turn 도 잘리지 않는다.
const TAIL_ITEMS = 200;

// fallbackQuestion: CLI·MCP 로 첫 프롬프트를 넣어 만든 에이전트는 그 프롬프트가 timeline 에 user_message 로 남지 않아서
// 첫 프롬프트로 만든 에이전트 제목을 대신 쓴다.
export async function readConversation(
  paseo: PaseoApi,
  agentId: string,
  maxTurns: number,
  fallbackQuestion: string | null,
): Promise<Conversation> {
  const timeline = paseo.agents.ref(agentId).timeline;
  const [head, tail] = await Promise.all([
    timeline.refetch({ direction: "after", limit: 20 }),
    timeline.refetch({ direction: "tail", limit: TAIL_ITEMS, wholeTurns: true }),
  ]);

  const firstQuestion = head.entries.map((entry) => entry.item).find((item) => item.type === "user_message")?.text ?? fallbackQuestion;

  const turns = new Map<string, Turn>();
  // turnId 는 provider 가 주지 않을 수 있어서, 그때는 직전 user_message 부터를 한 turn 으로 묶는다.
  let fallbackKey = "start";
  for (const entry of tail.entries) {
    const { item } = entry;
    if (item.type !== "user_message" && item.type !== "assistant_message") continue;
    if (item.type === "user_message") fallbackKey = `seq-${entry.seqStart}`;
    const key = entry.turnId ?? fallbackKey;
    const turn = turns.get(key) ?? { questions: [], answer: null };
    // 한 turn 에는 도구 호출 사이의 짧은 메시지와 Stop hook 뒤의 「점검 완료」 같은 메시지가 섞여서 가장 긴 것을 응답으로 본다.
    if (item.type === "user_message") turn.questions.push(item.text);
    else if (item.text.length > (turn.answer?.length ?? 0)) turn.answer = item.text;
    turns.set(key, turn);
  }

  return { firstQuestion, recentTurns: [...turns.values()].slice(-maxTurns) };
}
