import type { usePaseo } from "@getpaseo/plugin/client";

type Paseo = ReturnType<typeof usePaseo>;

const WRAP_UP_PROMPT = "하던 일이 있으면 묻지 말고 끝까지 마치고, 열린 MR이 있으면 머지까지 한 뒤 이 워크스페이스를 아카이빙해줘. 내가 답해야만 진행할 수 있는 일이 있을 때만 보관하기 전에 물어봐줘.";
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
