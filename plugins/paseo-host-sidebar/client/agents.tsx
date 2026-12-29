import type { PluginAgentSnapshot, WorkspaceIndicator } from '@getpaseo/plugin'
import {
  getPaseoClient,
  useAgent,
  useAgents,
  type AgentRef,
  type PluginSidebarViewProps,
  type WorkspaceRef
} from '@getpaseo/plugin/client'
import { Icon } from '@getpaseo/plugin/client/ui'
import type { PaseoAgentProviderSubagentsHandle, PaseoProviderSubagent } from '@getpaseo/client'
import { useCallback, useEffect, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { indicatorLabels, metaText, StatusDot } from './status'

type RowProps = Pick<PluginSidebarViewProps, 'theme' | 'layout'>

type Subagent = { id: string; title: string | null; subtitle: string | null }

export type Activity = {
  subagents: number
  pending: number
  background: number
}

const idle: Activity = { subagents: 0, pending: 0, background: 0 }

export function useWorkspaceAgents(reference: WorkspaceRef) {
  const agents = useAgents({
    hosts: [reference.hostId],
    where: (agent) =>
      agent.workspace.key === reference.key && !agent.background && agent.status !== 'closed',
    orderBy: ['createdAt', 'asc']
  })
  const [activity, setActivity] = useState<Record<string, Activity>>({})
  const report = useCallback((key: string, next: Activity | null) => {
    setActivity((current) => {
      const { [key]: previous, ...rest } = current
      if (!next) return previous ? rest : current
      if (
        previous?.subagents === next.subagents &&
        previous.pending === next.pending &&
        previous.background === next.background
      )
        return current
      return { ...rest, [key]: next }
    })
  }, [])
  const total = agents.reduce((sum, agent) => {
    const item = activity[agent.key] ?? idle
    return {
      subagents: sum.subagents + item.subagents,
      pending: sum.pending + item.pending,
      background: sum.background + item.background
    }
  }, idle)
  // 에이전트 하나가 조용히 일하는 워크스페이스가 대부분이라, 펼쳐 볼 것이 있을 때만 요약을 붙인다.
  const notable = agents.length > 1 || total.subagents + total.pending + total.background > 0
  return { agents, total, notable, report }
}

function indicatorOf(agent: PluginAgentSnapshot): WorkspaceIndicator {
  if ((agent.pendingPermissions?.length ?? 0) > 0 || agent.attentionReason === 'permission')
    return 'needs_input'
  if (agent.status === 'error') return 'failed'
  if (agent.status === 'running' || agent.status === 'initializing') return 'running'
  if (agent.backgroundWork.count > 0) return 'waiting'
  if (agent.requiresAttention) return 'attention'
  return 'done'
}

// 하위 에이전트는 앱 연결(Paseo 0.23 이상)로 읽는다. 일하는 동안만 구독하고, 끝나면 목록을 비운다.
function useRunningSubagents(reference: AgentRef, live: boolean): Subagent[] {
  const [items, setItems] = useState<ReadonlyMap<string, Subagent>>(new Map())
  useEffect(() => {
    setItems(new Map())
    if (!live) return
    let stopped = false
    const mine = (subagent: PaseoProviderSubagent) =>
      subagent.status === 'running' && subagent.parentAgentId === reference.id
    const toItem = (subagent: PaseoProviderSubagent): Subagent => ({
      id: subagent.id,
      title: subagent.title,
      subtitle: subagent.subtitle ?? null
    })
    let handle: PaseoAgentProviderSubagentsHandle | undefined
    let subscription: (() => void) & { ready: Promise<void> }
    try {
      handle = getPaseoClient(reference.hostId).agents.ref(reference.id).providerSubagents
      // 0.23 미만 앱에는 handle이 없다.
      if (!handle) return
      // 기능을 지원하지 않는 호스트이거나 연결이 정리된 뒤면 subscribe가 바로 throw한다.
      subscription = handle.subscribe((event) => {
        if (event.type === 'upsert') {
          const { subagent } = event
          setItems((current) => {
            const next = new Map(current)
            if (mine(subagent)) next.set(subagent.id, toItem(subagent))
            else next.delete(subagent.id)
            return next
          })
        } else if (event.type === 'remove') {
          setItems((current) => {
            if (!current.has(event.subagentId)) return current
            const next = new Map(current)
            next.delete(event.subagentId)
            return next
          })
        } else if (event.type === 'subscription_restored') {
          void reload()
        } else if (event.type === 'error') {
          // 실패한 구독은 스스로 해제돼 더 이상 바뀌지 않으므로, 틀린 수를 남기지 않는다.
          setItems(new Map())
        }
      })
    } catch {
      return
    }
    const source = handle
    async function reload() {
      try {
        await subscription.ready
        const { subagents } = await source.list()
        if (!stopped)
          setItems(new Map(subagents.filter(mine).map((item) => [item.id, toItem(item)])))
      } catch {
        // 하위 에이전트를 못 읽어도 에이전트 줄은 그대로 보여 준다.
      }
    }
    void reload()
    return () => {
      stopped = true
      subscription()
    }
  }, [reference.hostId, reference.id, live])
  return [...items.values()]
}

type ChipItem = { icon: string; count: number; label: string; warn?: boolean }

export function AgentSummary({
  theme,
  layout,
  count,
  total,
  expanded,
  onToggle
}: RowProps & { count: number; total: Activity; expanded: boolean; onToggle: () => void }) {
  const { colors } = theme
  const items: ChipItem[] = [
    { icon: 'Bot', count: count > 1 ? count : 0, label: `에이전트 ${count}개` },
    {
      icon: 'GitFork',
      count: total.subagents,
      label: `하위 에이전트 ${total.subagents}개 실행 중`
    },
    {
      icon: 'Hourglass',
      count: total.background,
      label: `백그라운드 작업 ${total.background}개`
    },
    { icon: 'ShieldAlert', count: total.pending, label: `승인 대기 ${total.pending}건`, warn: true }
  ].filter((item) => item.count > 0)
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={items.map((item) => item.label).join(', ')}
      accessibilityState={{ expanded }}
      onPress={onToggle}
      style={({ pressed }) => [
        styles.line,
        styles.chips,
        { minHeight: layout.compact ? 36 : 22, opacity: pressed ? 0.7 : 1 }
      ]}
    >
      <Icon
        name={expanded ? 'ChevronDown' : 'ChevronRight'}
        size={11}
        color={colors.foregroundMuted}
      />
      {items.map((item) => (
        <Chip
          key={item.icon}
          theme={theme}
          layout={layout}
          icon={item.icon}
          count={item.count}
          color={item.warn ? colors.statusWarning : colors.foregroundMuted}
        />
      ))}
    </Pressable>
  )
}

function Chip({
  theme,
  layout,
  icon,
  count,
  color
}: RowProps & { icon: string; count: number; color: string }) {
  return (
    <View style={[styles.line, styles.chip]}>
      <Icon name={icon} size={11} color={color} />
      <Text style={[metaText(theme, layout), styles.number, { color }]}>{count}</Text>
    </View>
  )
}

export function AgentLines({
  agents,
  expanded,
  report,
  indent,
  ...props
}: RowProps & {
  agents: readonly AgentRef[]
  expanded: boolean
  report: (key: string, activity: Activity | null) => void
  indent: number
  onOpen: (reference: AgentRef) => void
}) {
  return (
    <>
      {agents.map((reference) => (
        <AgentLine
          key={reference.key}
          reference={reference}
          expanded={expanded}
          report={report}
          indent={indent}
          {...props}
        />
      ))}
    </>
  )
}

// 접혀 있어도 마운트해 두고 활동만 보고한다. 워크스페이스 줄의 요약이 이 값을 모아 그린다.
function AgentLine({
  reference,
  expanded,
  report,
  indent,
  onOpen,
  theme,
  layout
}: RowProps & {
  reference: AgentRef
  expanded: boolean
  report: (key: string, activity: Activity | null) => void
  indent: number
  onOpen: (reference: AgentRef) => void
}) {
  const agent = useAgent(reference)
  const live = !!agent && (agent.status === 'running' || agent.backgroundWork.count > 0)
  const subagents = useRunningSubagents(reference, live)
  const pending = agent?.pendingPermissions?.length ?? 0
  const background = agent?.backgroundWork.count ?? 0

  useEffect(() => {
    report(reference.key, { subagents: subagents.length, pending, background })
  }, [report, reference.key, subagents.length, pending, background])
  useEffect(() => () => report(reference.key, null), [report, reference.key])

  if (!agent || !expanded) return null
  const { colors } = theme
  const meta = metaText(theme, layout)
  const title = agent.title || agent.provider
  const indicator = indicatorOf(agent)
  return (
    <View style={{ paddingLeft: indent, paddingRight: 12 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={[
          title,
          indicatorLabels[indicator],
          agent.model,
          pending > 0 && `승인 대기 ${pending}건`,
          background > 0 && `백그라운드 작업 ${background}개`
        ]
          .filter(Boolean)
          .join(', ')}
        onPress={() => onOpen(reference)}
        style={({ pressed }) => [
          styles.line,
          { minHeight: layout.compact ? 36 : 24, opacity: pressed ? 0.7 : 1 }
        ]}
      >
        <StatusDot theme={theme} layout={layout} indicator={indicator} />
        <Text
          numberOfLines={1}
          style={{ flexShrink: 1, color: colors.foreground, fontSize: layout.compact ? 13 : 12 }}
        >
          {title}
        </Text>
        {!!agent.model && (
          <Text numberOfLines={1} style={[meta, styles.model]}>
            {agent.model}
          </Text>
        )}
        {background > 0 && (
          <Chip
            theme={theme}
            layout={layout}
            icon="Hourglass"
            count={background}
            color={colors.foregroundMuted}
          />
        )}
        {pending > 0 && (
          <Chip
            theme={theme}
            layout={layout}
            icon="ShieldAlert"
            count={pending}
            color={colors.statusWarning}
          />
        )}
      </Pressable>
      {subagents.map((subagent) => (
        <View key={subagent.id} style={[styles.line, styles.subagent]}>
          <Icon name="CornerDownRight" size={11} color={colors.foregroundMuted} />
          <Text numberOfLines={1} style={[meta, styles.shrink]}>
            {subagent.title || subagent.subtitle || '하위 에이전트'}
          </Text>
        </View>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center' },
  chips: { flexShrink: 0, paddingRight: 8 },
  chip: { gap: 2, flexShrink: 0, marginLeft: 6 },
  number: { fontVariant: ['tabular-nums'] },
  model: { marginLeft: 6, flexShrink: 2 },
  subagent: { gap: 4, paddingLeft: 14, minHeight: 20 },
  shrink: { flexShrink: 1 }
})
