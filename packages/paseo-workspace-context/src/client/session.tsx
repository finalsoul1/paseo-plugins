import type { PluginAgentSnapshot, PluginTheme } from "@getpaseo/plugin";
import { useAgent, useAgents, usePaseo, useWorkspace, useWorkspaceLayout, type PluginWorkspaceLayoutState } from "@getpaseo/plugin/client";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { PRESSED_OPACITY, SPACE, useHover } from "paseo-ui-kit";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { shortTime } from "./time";

function focusedAgentId({ tabs, focusedTabId }: PluginWorkspaceLayoutState): string | null {
  const tab = tabs.find(({ id }) => id === focusedTabId);
  const id = tab?.panelId === "paseo/agent" ? tab.params.agentId : tab?.panelId === "paseo/subagent" ? tab.params.parentAgentId : null;
  return typeof id === "string" ? id : null;
}

function isWaiting(agent: PluginAgentSnapshot): boolean {
  return agent.attentionReason === "permission" || (agent.pendingPermissions?.length ?? 0) > 0;
}

function statusOf(agent: PluginAgentSnapshot): { label: string; color: keyof Pick<PluginTheme["colors"], "statusWarning" | "accent" | "statusDanger" | "foregroundMuted"> } {
  if (isWaiting(agent)) return { label: "답변 필요", color: "statusWarning" };
  if (agent.status === "running" || agent.status === "initializing") return { label: "진행 중", color: "accent" };
  if (agent.status === "error") return { label: "오류", color: "statusDanger" };
  return { label: "대기", color: "foregroundMuted" };
}

// 참조는 워크스페이스의 모든 세션에서 모으지만, 이 영역은 가운데에서 보고 있는 세션 하나만 다룬다.
// 파일이나 터미널 탭으로 옮겨도 마지막으로 본 세션을 그대로 둔다.
export function SessionSection({ workspaceId, theme, shown }: { workspaceId: string; theme: PluginTheme; shown: boolean }) {
  const focused = useWorkspaceLayout(workspaceId, focusedAgentId);
  const [last, setLast] = useState(focused);
  if (focused && focused !== last) setLast(focused);
  const agentId = focused ?? last;
  const others = useAgents({
    where: (agent) => agent.workspaceId === workspaceId && agent.id !== agentId && !agent.background && isWaiting(agent),
  });
  if (!agentId && others.length === 0) return null;
  return (
    <View style={{ gap: SPACE.xs }}>
      {agentId ? <CurrentSession key={agentId} agentId={agentId} workspaceId={workspaceId} theme={theme} shown={shown} /> : null}
      {others.map((ref) => (
        <WaitingSession key={ref.id} agentId={ref.id} workspaceId={workspaceId} theme={theme} />
      ))}
    </View>
  );
}

function CurrentSession({ agentId, workspaceId, theme, shown }: { agentId: string; workspaceId: string; theme: PluginTheme; shown: boolean }) {
  const paseo = usePaseo();
  const agent = useAgent(agentId, (current) => ({ title: current.title, status: current.status, ...statusOf(current) }));
  const lastPromptAt = useWorkspace(workspaceId, (workspace) => workspace.lastPromptAt);
  const prompts = useQuery({
    queryKey: ["refs-session-prompt", agentId, lastPromptAt, agent?.status],
    queryFn: async () => (await paseo.agents.ref(agentId).timeline.listPrompts()).prompts.at(-1) ?? null,
    enabled: shown && !!agent,
    placeholderData: keepPreviousData,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  if (!agent) return null;
  const muted = { color: theme.colors.foregroundMuted, fontSize: 12 };
  const prompt = prompts.data;
  return (
    <>
      <View style={{ flexDirection: "row", alignItems: "center", gap: SPACE.sm }}>
        <Text style={{ ...muted, fontWeight: "600" }}>지금 보는 세션</Text>
        <Text style={{ color: theme.colors[agent.color], fontSize: 12, fontWeight: "600" }}>{agent.label}</Text>
      </View>
      <Text numberOfLines={2} style={{ color: theme.colors.foreground, fontSize: 13, fontWeight: "600" }}>
        {agent.title ?? "제목 없는 세션"}
      </Text>
      {prompt ? (
        <Text numberOfLines={3} style={{ ...muted, lineHeight: 18 }}>
          {shortTime(Date.parse(prompt.timestamp), Date.now())} 요청: {prompt.preview}
        </Text>
      ) : null}
    </>
  );
}

function WaitingSession({ agentId, workspaceId, theme }: { agentId: string; workspaceId: string; theme: PluginTheme }) {
  const [hovered, hoverProps] = useHover();
  const layout = useWorkspaceLayout(workspaceId);
  const title = useAgent(agentId, (agent) => agent.title) ?? "제목 없는 세션";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`답변이 필요한 다른 세션 ${title} 열기`}
      onPress={() => layout.open({ panelId: "paseo/agent", params: { agentId } })}
      {...hoverProps}
      style={({ pressed }) => ({
        marginHorizontal: -SPACE.sm,
        paddingHorizontal: SPACE.sm,
        paddingVertical: SPACE.xs,
        borderRadius: 6,
        backgroundColor: hovered ? theme.colors.surface1 : "transparent",
        opacity: pressed ? PRESSED_OPACITY : 1,
      })}
    >
      <Text numberOfLines={1} style={{ color: theme.colors.statusWarning, fontSize: 12 }}>
        다른 세션 답변 필요: {title}
      </Text>
    </Pressable>
  );
}
