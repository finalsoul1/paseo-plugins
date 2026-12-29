import type { usePaseo } from "@getpaseo/plugin/client";

type Paseo = ReturnType<typeof usePaseo>;

const WRAP_UP_PROMPT = "닫으면 곤란한 일이 남았는지 확인하고, 없으면 이 워크스페이스를 아카이빙해줘. 있으면 보관하기 전에 물어봐줘.";
const ARCHIVE_AS_IS_PROMPT = "남은 일은 두고 이 워크스페이스를 그대로 아카이빙해줘.";

export function requestWrapUp(paseo: Paseo, agentId: string): Promise<void> {
  return sendQueued(paseo, agentId, WRAP_UP_PROMPT);
}

export function requestArchiveAsIs(paseo: Paseo, agentId: string): Promise<void> {
  return sendQueued(paseo, agentId, ARCHIVE_AS_IS_PROMPT);
}

// queue 를 빼면 진행 중인 turn 이 중단된다.
function sendQueued(paseo: Paseo, agentId: string, prompt: string): Promise<void> {
  return paseo.agents.ref(agentId).send(prompt, { activeTurnBehavior: "queue" });
}
