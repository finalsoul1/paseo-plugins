import type { usePaseo } from "@getpaseo/plugin/client";

type Paseo = ReturnType<typeof usePaseo>;

const PROMPT = "놓친 일이나 확인하지 못한 것이 있는지 확인하고, 없으면 이 워크스페이스를 아카이빙해줘. 있으면 보관하지 말고 알려줘.";

// queue 를 빼면 진행 중인 turn 이 중단된다.
export function requestWrapUp(paseo: Paseo, agentId: string): Promise<void> {
  return paseo.agents.ref(agentId).send(PROMPT, { activeTurnBehavior: "queue" });
}
