import type { PluginServerContext } from "@getpaseo/plugin/server";
import { findSkillPath } from "./server/skill-path";

export default function contribute(server: PluginServerContext) {
  server.addHook("agent.open.before", async ({ request }) => {
    if (request.background || !request.capabilities.appendSystemPrompt) return;
    const instruction = archiveInstruction();
    if (!instruction) return;
    return { ...request, appendSystemPrompt: [...(request.appendSystemPrompt ?? []), instruction] };
  });
  return () => {};
}

// 이 훅에서 예외가 나면 에이전트가 열리지 않는다.
function archiveInstruction(): string | undefined {
  try {
    const path = findSkillPath();
    if (path) {
      return `사용자가 Paseo 워크스페이스를 아카이빙(보관, 마무리)하거나 정리해 달라고 하면, 보관하기 전에 workspace-archive 스킬을 따른다. 사용할 수 있는 스킬 목록에 없으면 ${path} 파일을 읽고 그대로 따른다.`;
    }
    console.error("workspace-archive 스킬 파일을 찾지 못했습니다.");
  } catch (error) {
    console.error("workspace-archive 스킬 위치를 읽지 못했습니다.", error);
  }
}
