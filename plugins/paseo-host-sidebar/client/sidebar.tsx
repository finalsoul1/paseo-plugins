import {
  useHosts,
  useProject,
  useProjects,
  useWorkspace,
  useWorkspaces,
  type PluginHostSummary,
  type PluginSidebarViewProps,
  type ProjectRef,
  type WorkspaceRef
} from '@getpaseo/plugin/client'
import type { WorkspaceIndicator } from '@getpaseo/plugin'
import { Icon } from '@getpaseo/plugin/client/ui'
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type RefObject
} from 'react'
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type AccessibilityActionEvent,
  type ViewStyle
} from 'react-native'
import {
  applyOrder,
  collapseKey,
  unassignedGroup,
  useArrangement,
  type ArrangementState,
  type ProjectSort,
  type WorkspaceSort
} from './arrangement'
import { ActionPanel, RowButton, useArchive, type Panel } from './actions'
import { AgentLines, AgentSummary, useWorkspaceAgents } from './agents'
import { DragList, type DragHandle } from './drag'
import { DOT_SPACE, indicatorLabels, metaText, StatusDot, urgency } from './status'
import { useWebContextMenu, useWebOutsidePress } from './web'

type Sidebar = PluginSidebarViewProps
type RowProps = Pick<Sidebar, 'theme' | 'layout'>
type Reorder = {
  handle: DragHandle
  dragging: boolean
  index: number
  count: number
  move: (from: number, to: number) => void
}

const moveActions = (reorder: Reorder) =>
  [
    reorder.index > 0 && { name: 'moveUp', label: '위로 옮기기' },
    reorder.index < reorder.count - 1 && { name: 'moveDown', label: '아래로 옮기기' }
  ].filter((action) => !!action)

function onMoveAction(reorder: Reorder | undefined) {
  if (!reorder) return undefined
  return (event: AccessibilityActionEvent) => {
    const step = event.nativeEvent.actionName === 'moveUp' ? -1 : 1
    reorder.move(reorder.index, reorder.index + step)
  }
}

function KeyboardMove({
  theme,
  reorder,
  size,
  shown,
  onFocusChange
}: Pick<Sidebar, 'theme'> & {
  reorder: Reorder
  size: number
  shown: boolean
  onFocusChange: (focused: boolean) => void
}) {
  const buttons = [
    { name: 'ArrowUp', label: '위로 옮기기', to: reorder.index - 1 },
    { name: 'ArrowDown', label: '아래로 옮기기', to: reorder.index + 1 }
  ].filter(({ to }) => to >= 0 && to < reorder.count)
  // 웹은 accessibilityActions를 키보드로 실행할 방법이 없어서, 포커스가 들어왔을 때만 너비를 주는 버튼으로 대신한다.
  return buttons.map(({ name, label, to }) => (
    <Pressable
      key={name}
      accessibilityRole="button"
      accessibilityLabel={label}
      onFocus={() => onFocusChange(true)}
      onBlur={() => onFocusChange(false)}
      onPress={() => reorder.move(reorder.index, to)}
      style={{
        width: shown ? 24 : 0,
        minHeight: size,
        overflow: 'hidden',
        justifyContent: 'center',
        alignItems: 'center'
      }}
    >
      <Icon name={name} size={14} color={theme.colors.foreground} />
    </Pressable>
  ))
}

// RN 타입은 cursor로 auto·pointer만 허용하지만 react-native-web은 CSS 값을 그대로 넘긴다.
const grabCursor = (dragging: boolean) =>
  Platform.OS === 'web' ? ({ cursor: dragging ? 'grabbing' : 'grab' } as unknown as ViewStyle) : null

function Grip({
  theme,
  handle,
  visible,
  dragging,
  size
}: Pick<Sidebar, 'theme'> & {
  handle: DragHandle
  visible: boolean
  dragging: boolean
  size: number
}) {
  if (!handle) return null
  return (
    <View
      {...handle}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        {
          width: 20,
          minHeight: size,
          justifyContent: 'center',
          alignItems: 'center',
          opacity: visible ? 1 : 0
        },
        grabCursor(dragging)
      ]}
    >
      <Icon name="GripVertical" size={14} color={theme.colors.foregroundMuted} />
    </View>
  )
}

type Folded = { indicator: WorkspaceIndicator | null; count: number; active: boolean }

function Section({
  theme,
  layout,
  title,
  host,
  empty = false,
  expanded,
  onToggle,
  onCreate,
  reorder,
  folded,
  children
}: RowProps & {
  title: string
  folded?: Folded
  host?: boolean
  empty?: boolean
  expanded: boolean
  onToggle: () => void
  onCreate?: () => void
  reorder?: Reorder
  children: ReactNode
}) {
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState<'title' | 'create' | 'move' | null>(null)
  const { colors } = theme
  const { compact } = layout
  const showCreate = !compact && !!onCreate && empty
  const paddingLeft = compact ? (host ? 12 : 24) : host ? 8 : 12
  const size = compact ? 44 : host ? 36 : 32
  const color = showCreate && !hovered && !focused ? colors.foregroundMuted : colors.foreground
  const summary = !expanded && !showCreate ? folded : undefined
  const label = [
    showCreate ? title + '에 워크스페이스 만들기' : title,
    summary && `워크스페이스 ${summary.count}개`,
    summary?.indicator && indicatorLabels[summary.indicator] + ' 워크스페이스 있음',
    summary?.active && '지금 열린 워크스페이스 포함'
  ]
    .filter(Boolean)
    .join(', ')
  return (
    <View style={!compact && { marginTop: host ? 8 : 4 }}>
      <View
        onPointerEnter={() => setHovered(true)}
        onPointerLeave={() => setHovered(false)}
        style={[
          styles.line,
          compact && host && { borderTopWidth: 1, borderColor: colors.border },
          !compact && {
            marginHorizontal: 8,
            borderRadius: 6,
            backgroundColor: host || hovered || focused ? colors.surface2 : 'transparent'
          }
        ]}
      >
        <Pressable
          onFocus={() => setFocused('title')}
          onBlur={() => setFocused(null)}
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityState={showCreate ? undefined : { expanded }}
          accessibilityActions={reorder ? moveActions(reorder) : undefined}
          onAccessibilityAction={onMoveAction(reorder)}
          onPress={showCreate ? onCreate : onToggle}
          style={[styles.line, { flex: 1, minHeight: size, paddingLeft }]}
        >
          {summary?.active && !compact && (
            <View style={[styles.selection, { backgroundColor: colors.accent }]} />
          )}
          <View style={{ width: 16, alignItems: 'center' }}>
            {!showCreate && (
              <Icon
                name={expanded ? 'ChevronDown' : 'ChevronRight'}
                size={compact ? 16 : 14}
                color={hovered || focused === 'title' ? colors.foreground : colors.foregroundMuted}
              />
            )}
          </View>
          {!compact && (
            <View style={{ marginLeft: 4 }} accessibilityElementsHidden>
              <Icon
                name={host ? 'Monitor' : 'Folder'}
                size={host ? 16 : 15}
                color={showCreate ? colors.foregroundMuted : colors.accent}
              />
              {summary?.indicator && (
                <StatusDot
                  theme={theme}
                  layout={layout}
                  indicator={summary.indicator}
                  style={styles.badge}
                />
              )}
            </View>
          )}
          {compact && summary?.indicator && (
            <StatusDot
              theme={theme}
              layout={layout}
              indicator={summary.indicator}
              style={{ marginLeft: 4, marginRight: 0 }}
            />
          )}
          <Text
            numberOfLines={1}
            style={{
              color,
              marginLeft: compact ? 4 : 8,
              flex: 1,
              fontWeight: showCreate ? '500' : '600',
              fontSize: compact || host ? 14 : 13
            }}
          >
            {title}
          </Text>
          {summary && (
            <Text
              accessibilityElementsHidden
              style={{
                marginLeft: 8,
                marginRight: 4,
                color: colors.foregroundMuted,
                fontSize: compact ? 12 : 11,
                fontVariant: ['tabular-nums']
              }}
            >
              {summary.count}
            </Text>
          )}
        </Pressable>
        {reorder?.handle && (
          <KeyboardMove
            theme={theme}
            reorder={reorder}
            size={size}
            shown={focused === 'title' || focused === 'move'}
            onFocusChange={(next) => setFocused(next ? 'move' : null)}
          />
        )}
        <Grip
          theme={theme}
          handle={reorder?.handle ?? null}
          visible={hovered || !!reorder?.dragging}
          dragging={!!reorder?.dragging}
          size={size}
        />
        {onCreate && !showCreate && (
          <Pressable
            onFocus={() => setFocused('create')}
            onBlur={() => setFocused(null)}
            accessibilityRole="button"
            accessibilityLabel={title + '에 워크스페이스 만들기'}
            onPress={onCreate}
            style={{ width: size, minHeight: size, justifyContent: 'center', alignItems: 'center' }}
          >
            {compact ? (
              <Text style={{ color, fontSize: 18 }}>+</Text>
            ) : (
              (hovered || focused === 'create') && (
                <Icon name="Plus" size={16} color={colors.accent} />
              )
            )}
          </Pressable>
        )}
      </View>
      {expanded && (
        <View style={!compact && !host && [styles.branch, { borderColor: colors.border }]}>
          {children}
        </View>
      )}
    </View>
  )
}

let minute = Date.now()
const minuteListeners = new Set<() => void>()
let minuteTimer: ReturnType<typeof setInterval> | undefined

function subscribeMinute(listener: () => void) {
  minuteListeners.add(listener)
  if (!minuteTimer) {
    minute = Date.now()
    minuteTimer = setInterval(() => {
      minute = Date.now()
      minuteListeners.forEach((notify) => notify())
    }, 60_000)
  }
  return () => {
    minuteListeners.delete(listener)
    if (minuteListeners.size > 0) return
    clearInterval(minuteTimer)
    minuteTimer = undefined
  }
}

const useNow = () => useSyncExternalStore(subscribeMinute, () => minute)

function timeAgo(iso: string, now: number) {
  const minutes = Math.max(0, Math.floor((now - Date.parse(iso)) / 60_000))
  if (Number.isNaN(minutes)) return null
  if (minutes < 1) return 'now'
  if (minutes < 60) return `${minutes}m`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d`
  return `${Math.floor(days / 7)}w`
}

// 부모가 보관됐으면 스냅샷이 없어서 아무것도 그리지 않는다.
function ParentName({
  reference,
  theme,
  layout
}: RowProps & { reference: WorkspaceRef }) {
  const parent = useWorkspace(reference)
  if (!parent) return null
  const meta = metaText(theme, layout)
  return (
    <View
      style={[styles.line, styles.branchName]}
      accessibilityLabel={'상위 워크스페이스 ' + (parent.title || parent.name)}
    >
      <Icon name="CornerLeftUp" size={11} color={theme.colors.foregroundMuted} />
      <Text numberOfLines={1} style={[meta, styles.shrink]}>
        {parent.title || parent.name}
      </Text>
    </View>
  )
}

function WorkspaceRow({
  reference,
  reorder,
  active,
  navigation,
  theme,
  layout
}: Sidebar & { reference: WorkspaceRef; reorder: Reorder }) {
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState<'row' | 'button' | null>(null)
  const workspace = useWorkspace(reference)
  const now = useNow()
  const agents = useWorkspaceAgents(reference)
  const [agentsOpen, setAgentsOpen] = useState(false)
  // 요약이 사라지면 펼침도 닫는다. 남겨 두면 다음에 요약이 생길 때 누르지 않아도 목록이 펼쳐진 채로 나온다.
  useEffect(() => {
    if (!agents.notable) setAgentsOpen(false)
  }, [agents.notable])
  const [panel, setPanel] = useState<Panel | null>(null)
  const archive = useArchive(reference, setPanel)
  const lineRef = useRef<View>(null)
  const menuButton = useRef<View>(null)
  const openMenu = () => setPanel({ kind: 'menu' })
  useWebContextMenu(lineRef, !!workspace, openMenu)
  if (!workspace) return null

  const { colors } = theme
  const selected = active.workspace?.key === reference.key
  const highlight = selected && !layout.compact
  const title = workspace.title || workspace.name
  const age = workspace.lastPromptAt && timeAgo(workspace.lastPromptAt, now)
  const diff =
    workspace.diffStat && workspace.diffStat.additions + workspace.diffStat.deletions > 0
      ? workspace.diffStat
      : null
  const parent = workspace.parentWorkspace
  const hasDetails = !!parent || !!workspace.branch || !!diff || workspace.labels.length > 0
  const meta = metaText(theme, layout)
  const rowPadding = layout.compact ? 40 : 12

  return (
    <View
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      style={[
        {
          marginRight: layout.compact ? 0 : 8,
          marginBottom: layout.compact ? 0 : 2,
          borderRadius: layout.compact ? 0 : 6,
          backgroundColor: selected || hovered || focused ? colors.surface2 : 'transparent'
        }
      ]}
    >
      <View ref={lineRef} style={styles.line}>
        <Pressable
          accessibilityRole="button"
          onFocus={() => setFocused('row')}
          onBlur={() => setFocused(null)}
          accessibilityState={{ selected }}
          accessibilityLabel={[title, workspace.indicatorLabel, workspace.branch]
            .filter(Boolean)
            .join(', ')}
          accessibilityActions={moveActions(reorder)}
          onAccessibilityAction={onMoveAction(reorder)}
          onPress={() => navigation.openWorkspace(reference)}
          onLongPress={openMenu}
          style={({ pressed }) => [
            styles.line,
            {
              flex: 1,
              paddingLeft: rowPadding,
              paddingRight: 0,
              minHeight: layout.compact ? 44 : 32,
              opacity: pressed ? 0.7 : 1
            }
          ]}
        >
          {highlight && <View style={[styles.selection, { backgroundColor: colors.accent }]} />}
          <View style={{ flex: 1, paddingVertical: 7 }}>
            <View style={styles.line}>
              <StatusDot theme={theme} layout={layout} indicator={workspace.indicator} />
              <Text
                numberOfLines={1}
                style={{
                  flex: 1,
                  color: colors.foreground,
                  fontSize: layout.compact ? 14 : 13,
                  fontWeight: highlight ? '600' : '400'
                }}
              >
                {title}
              </Text>
              {age ? <Text style={[meta, styles.age]}>{age}</Text> : null}
            </View>
            {hasDetails && (
              <View style={[styles.line, styles.details]}>
                {parent && <ParentName reference={parent} theme={theme} layout={layout} />}
                {!!workspace.branch && (
                  <View style={[styles.line, styles.branchName]}>
                    <Icon
                      name={workspace.kind === 'worktree' ? 'FolderGit2' : 'GitBranch'}
                      size={11}
                      color={colors.foregroundMuted}
                    />
                    <Text numberOfLines={1} style={[meta, styles.shrink]}>
                      {workspace.branch}
                    </Text>
                  </View>
                )}
                {diff && (
                  <Text style={meta}>
                    <Text style={{ color: colors.statusSuccess }}>+{diff.additions}</Text>{' '}
                    <Text style={{ color: colors.statusDanger }}>-{diff.deletions}</Text>
                  </Text>
                )}
                {workspace.labels.map((label) => (
                  <Text
                    key={label}
                    numberOfLines={1}
                    style={[meta, styles.label, { borderColor: colors.border }]}
                  >
                    {label}
                  </Text>
                ))}
              </View>
            )}
          </View>
        </Pressable>
        {!layout.compact && (
          <RowButton
            theme={theme}
            layout={layout}
            icon="Archive"
            label={title + ' 보관'}
            visible={hovered}
            onFocusChange={(next) => setFocused(next ? 'button' : null)}
            onPress={() => archive.request(workspace)}
          />
        )}
        <RowButton
          theme={theme}
          layout={layout}
          icon="Ellipsis"
          label={title + ' 메뉴'}
          visible={hovered || layout.compact || !!panel}
          buttonRef={menuButton}
          onFocusChange={(next) => setFocused(next ? 'button' : null)}
          onPress={() => setPanel(panel ? null : { kind: 'menu' })}
        />
        {reorder.handle && (
          <KeyboardMove
            theme={theme}
            reorder={reorder}
            size={32}
            shown={focused !== null}
            onFocusChange={(next) => setFocused(next ? 'button' : null)}
          />
        )}
        <Grip
          theme={theme}
          handle={reorder.handle}
          visible={hovered || reorder.dragging}
          dragging={reorder.dragging}
          size={32}
        />
      </View>
      {panel && (
        <ActionPanel
          theme={theme}
          layout={layout}
          reference={reference}
          workspace={workspace}
          panel={panel}
          indent={rowPadding + DOT_SPACE}
          setPanel={setPanel}
          onArchive={() => archive.request(workspace)}
          onConfirm={(force) => void archive.run(force)}
          menuButton={menuButton}
        />
      )}
      {agents.notable && (
        <View
          style={{
            paddingLeft: rowPadding + DOT_SPACE,
            paddingBottom: 6,
            alignItems: 'flex-start'
          }}
        >
          <AgentSummary
            theme={theme}
            layout={layout}
            count={agents.agents.length}
            total={agents.total}
            expanded={agentsOpen}
            onToggle={() => setAgentsOpen(!agentsOpen)}
          />
        </View>
      )}
      <AgentLines
        theme={theme}
        layout={layout}
        agents={agents.agents}
        expanded={agents.notable && agentsOpen}
        report={agents.report}
        indent={rowPadding + DOT_SPACE}
        onOpen={navigation.openAgent}
      />
    </View>
  )
}

function WorkspaceList({
  refs,
  group,
  arrangement,
  ...sidebar
}: Sidebar & { refs: readonly WorkspaceRef[]; group: string; arrangement: ArrangementState }) {
  const keys = refs.map((ref) => ref.key)
  const move = (from: number, to: number) => arrangement.moveWorkspace(group, keys, from, to)
  return (
    <DragList
      items={refs}
      keyOf={(ref) => ref.key}
      enabled={!sidebar.layout.compact}
      indicatorColor={sidebar.theme.colors.accent}
      onMove={move}
    >
      {(ref, index, handle, dragging) => (
        <WorkspaceRow
          reference={ref}
          reorder={{ handle, dragging, index, count: refs.length, move }}
          {...sidebar}
        />
      )}
    </DragList>
  )
}

function ProjectSection({
  project,
  arrangement,
  reorder,
  refs,
  folded,
  ...sidebar
}: Sidebar & {
  project: ProjectRef
  arrangement: ArrangementState
  reorder: Reorder
  refs: readonly WorkspaceRef[]
  folded: Folded
}) {
  const snapshot = useProject(project)
  if (!snapshot) return null
  const key = collapseKey.project(project.key)
  return (
    <Section
      {...sidebar}
      title={snapshot.displayName || snapshot.rootPath}
      empty={refs.length === 0}
      expanded={!arrangement.isCollapsed(key)}
      onToggle={() => arrangement.toggle(key)}
      onCreate={() => sidebar.navigation.openProject(project)}
      reorder={reorder}
      folded={folded}
    >
      <WorkspaceList refs={refs} group={project.key} arrangement={arrangement} {...sidebar} />
    </Section>
  )
}

const connectionLabels = {
  idle: '연결 대기',
  connecting: '연결 중',
  offline: '오프라인',
  error: '연결 오류'
}

const byProject = (workspace: { project: ProjectRef | null }) => workspace.project?.key ?? ''

function newerFirst(left: string | null, right: string | null) {
  if (left === right) return 0
  if (left === null) return 1
  if (right === null) return -1
  return right.localeCompare(left)
}

// 오래된 호스트는 createdAt을 주지 않으므로, 그때는 최근 프롬프트순으로 대신한다.
const byCreatedAt = (
  a: { createdAt: string | null; lastPromptAt: string | null },
  b: { createdAt: string | null; lastPromptAt: string | null }
) => newerFirst(a.createdAt, b.createdAt) || newerFirst(a.lastPromptAt, b.lastPromptAt)

function HostSection({
  host,
  arrangement,
  reorder,
  ...sidebar
}: Sidebar & { host: PluginHostSummary; arrangement: ArrangementState; reorder: Reorder }) {
  const hosts = [host.serverId]
  const byName = useProjects({ hosts, orderBy: 'displayName' })
  const byPrompt = useWorkspaces({ hosts, groupBy: byProject, orderBy: ['lastPromptAt', 'desc'] })
  const byCreated = useWorkspaces({ hosts, groupBy: byProject, orderBy: byCreatedAt })
  const prompted = new Map(byPrompt.map((group) => [group.key, group.items]))
  const created = new Map(byCreated.map((group) => [group.key, group.items]))
  const activeKey = sidebar.active.workspace?.key
  // 접힌 줄 요약은 「이 프로젝트에 이 상태가 있는가」만 알면 되므로, 워크스페이스마다 여러 그룹 키를 주는 쿼리 하나로 받는다.
  const flags = new Set(
    useWorkspaces({
      hosts,
      groupBy: (workspace) => {
        const project = byProject(workspace)
        const keys = [`i:${workspace.indicator}:${project}`]
        if (workspace.ref.key === activeKey) keys.push(`a:${project}`)
        return keys
      }
    }).map((group) => group.key)
  )
  const foldedProject = (projectKey: string, count: number): Folded => ({
    indicator: urgency.find((value) => flags.has(`i:${value}:${projectKey}`)) ?? null,
    count,
    active: flags.has(`a:${projectKey}`)
  })

  const projectOrder = {
    name: [],
    // 그룹은 정렬된 워크스페이스에서 처음 나온 순서로 만들어지므로, 최근 프롬프트순 그룹 순서가 곧 프로젝트의 최근 활동순이다.
    activity: byPrompt.map((group) => group.key),
    manual: arrangement.projectOrder(host.serverId)
  }[arrangement.projectSort]
  const projects = applyOrder(byName, (project) => project.key, projectOrder)
  const projectKeys = projects.map((project) => project.key)
  const moveProject = (from: number, to: number) =>
    arrangement.moveProject(host.serverId, projectKeys, from, to)

  function workspaces(projectKey: string, group: string) {
    const byCreation = created.get(projectKey) ?? []
    if (arrangement.workspaceSort === 'created') return byCreation
    // 옮긴 적 없는 워크스페이스는 생성일순으로 맨 위에 둔다. 최근 프롬프트순이면 프롬프트를 보낼 때마다 수동 목록이 움직인다.
    if (arrangement.workspaceSort === 'manual') {
      const order = arrangement.workspaceOrder(group)
      const placed = new Set(order)
      return [
        ...byCreation.filter((ref) => !placed.has(ref.key)),
        ...applyOrder(
          byCreation.filter((ref) => placed.has(ref.key)),
          (ref) => ref.key,
          order
        )
      ]
    }
    return prompted.get(projectKey) ?? []
  }

  const unassigned = workspaces('', unassignedGroup(host.serverId))
  // 호스트 요약은 펼쳤을 때 실제로 그려지는 그룹만 센다.
  const shownGroups = [...projectKeys, '']
  const foldedHost: Folded = {
    indicator:
      urgency.find((value) => shownGroups.some((key) => flags.has(`i:${value}:${key}`))) ?? null,
    count:
      projects.reduce((sum, project) => sum + (created.get(project.key)?.length ?? 0), 0) +
      unassigned.length,
    active: shownGroups.some((key) => flags.has(`a:${key}`))
  }
  const note = {
    color: sidebar.theme.colors.foregroundMuted,
    paddingLeft: 40,
    paddingVertical: 6,
    fontSize: 12
  }

  return (
    <Section
      {...sidebar}
      host
      title={host.label || host.serverId}
      expanded={!arrangement.isCollapsed(collapseKey.host(host.serverId))}
      onToggle={() => arrangement.toggle(collapseKey.host(host.serverId))}
      reorder={reorder}
      folded={host.status === 'online' ? foldedHost : undefined}
    >
      {host.status !== 'online' ? (
        <Text style={note}>{connectionLabels[host.status]}</Text>
      ) : (
        <>
          <DragList
            items={projects}
            keyOf={(project) => project.key}
            enabled={!sidebar.layout.compact}
            indicatorColor={sidebar.theme.colors.accent}
            onMove={moveProject}
          >
            {(project, index, handle, dragging) => {
              const refs = workspaces(project.key, project.key)
              return (
                <ProjectSection
                  project={project}
                  arrangement={arrangement}
                  refs={refs}
                  folded={foldedProject(project.key, refs.length)}
                  reorder={{ handle, dragging, index, count: projects.length, move: moveProject }}
                  {...sidebar}
                />
              )
            }}
          </DragList>
          {unassigned.length > 0 && (
            <Section
              {...sidebar}
              title="프로젝트 없음"
              expanded={!arrangement.isCollapsed(collapseKey.unassigned(host.serverId))}
              onToggle={() => arrangement.toggle(collapseKey.unassigned(host.serverId))}
              folded={foldedProject('', unassigned.length)}
            >
              <WorkspaceList
                refs={unassigned}
                group={unassignedGroup(host.serverId)}
                arrangement={arrangement}
                {...sidebar}
              />
            </Section>
          )}
          {!projects.length && !byPrompt.length && (
            <Text style={note}>프로젝트와 워크스페이스가 없습니다.</Text>
          )}
        </>
      )}
    </Section>
  )
}

const projectSortLabels: Record<ProjectSort, string> = {
  name: '이름',
  activity: '최근 활동',
  manual: '수동'
}

const workspaceSortLabels: Record<WorkspaceSort, string> = {
  lastPrompt: '최근 프롬프트',
  created: '생성일',
  manual: '수동'
}

function TextButton({
  theme,
  layout,
  label,
  onPress
}: RowProps & { label: string; onPress: () => void }) {
  const [active, setActive] = useState(false)
  const { colors } = theme
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      onHoverIn={() => setActive(true)}
      onHoverOut={() => setActive(false)}
      onFocus={() => setActive(true)}
      onBlur={() => setActive(false)}
      style={{
        minHeight: layout.compact ? 44 : 26,
        paddingHorizontal: 8,
        borderRadius: 6,
        justifyContent: 'center'
      }}
    >
      <Text
        style={{
          color: active ? colors.foreground : colors.foregroundMuted,
          fontSize: layout.compact ? 14 : 12
        }}
      >
        {label}
      </Text>
    </Pressable>
  )
}

function SortItem({
  theme,
  layout,
  label,
  selected,
  onPress
}: RowProps & { label: string; selected: boolean; onPress: () => void }) {
  const [active, setActive] = useState(false)
  const { colors } = theme
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      onHoverIn={() => setActive(true)}
      onHoverOut={() => setActive(false)}
      onFocus={() => setActive(true)}
      onBlur={() => setActive(false)}
      style={[
        styles.line,
        {
          minHeight: layout.compact ? 44 : 28,
          paddingHorizontal: 8,
          borderRadius: 6,
          gap: 8,
          backgroundColor: active ? colors.surface2 : 'transparent'
        }
      ]}
    >
      <View style={{ width: 14 }}>
        {selected && <Icon name="Check" size={14} color={colors.accent} />}
      </View>
      <Text style={{ color: colors.foreground, fontSize: layout.compact ? 14 : 13 }}>{label}</Text>
    </Pressable>
  )
}

function SortGroup<Value extends string>({
  title,
  labels,
  value,
  onChange,
  ...row
}: RowProps & {
  title: string
  labels: Record<Value, string>
  value: Value
  onChange: (value: Value) => void
}) {
  const values = Object.keys(labels) as Value[]
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={title + ' 정렬'}>
      <Text
        style={{
          color: row.theme.colors.foregroundMuted,
          fontSize: 11,
          fontWeight: '600',
          paddingHorizontal: 8,
          paddingTop: 6,
          paddingBottom: 2
        }}
      >
        {title}
      </Text>
      {values.map((option) => (
        <SortItem
          key={option}
          {...row}
          label={labels[option]}
          selected={option === value}
          onPress={() => onChange(option)}
        />
      ))}
    </View>
  )
}

function SortButton({
  theme,
  layout,
  summary,
  open,
  buttonRef,
  onPress
}: RowProps & {
  summary: string
  open: boolean
  buttonRef: RefObject<View | null>
  onPress: () => void
}) {
  const [active, setActive] = useState(false)
  const { colors } = theme
  return (
    <View style={[styles.line, styles.toolbar, { paddingHorizontal: layout.compact ? 4 : 8 }]}>
      <Pressable
        ref={buttonRef}
        accessibilityRole="button"
        accessibilityLabel={'정렬, ' + summary}
        accessibilityState={{ expanded: open }}
        onPress={onPress}
        onHoverIn={() => setActive(true)}
        onHoverOut={() => setActive(false)}
        onFocus={() => setActive(true)}
        onBlur={() => setActive(false)}
        style={[
          styles.line,
          {
            minHeight: layout.compact ? 44 : 26,
            paddingHorizontal: 8,
            borderRadius: 6,
            gap: 4,
            backgroundColor: active || open ? colors.surface2 : 'transparent'
          }
        ]}
      >
        <Icon
          name="ArrowUpDown"
          size={13}
          color={active || open ? colors.foreground : colors.foregroundMuted}
        />
        <Text
          style={{
            color: active || open ? colors.foreground : colors.foregroundMuted,
            fontSize: layout.compact ? 14 : 12
          }}
        >
          {summary}
        </Text>
      </Pressable>
    </View>
  )
}

function SortMenu({
  arrangement,
  buttonRef,
  onClose,
  ...row
}: RowProps & {
  arrangement: ArrangementState
  buttonRef: RefObject<View | null>
  onClose: () => void
}) {
  const { colors } = row.theme
  const cardRef = useRef<View>(null)
  useWebOutsidePress([cardRef, buttonRef], onClose)
  // 사이드바 보기에는 openPopover가 없어서, 보기 전체를 덮는 투명한 배경을 깔아 바깥을 누르면 닫히게 한다.
  // 카드를 배경보다 먼저 두어 키보드로 열었을 때 다음 Tab이 메뉴 항목으로 가게 한다.
  return (
    <>
      <View
        ref={cardRef}
        style={{
          position: 'absolute',
          zIndex: 11,
          elevation: 8,
          top: row.layout.compact ? 48 : 32,
          right: 8,
          width: 200,
          padding: 4,
          borderRadius: 8,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.surface1,
          shadowColor: '#000',
          shadowOpacity: 0.12,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 4 }
        }}
      >
        <SortGroup
          {...row}
          title="프로젝트"
          labels={projectSortLabels}
          value={arrangement.projectSort}
          onChange={arrangement.setProjectSort}
        />
        <SortGroup
          {...row}
          title="워크스페이스"
          labels={workspaceSortLabels}
          value={arrangement.workspaceSort}
          onChange={arrangement.setWorkspaceSort}
        />
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="정렬 메뉴 닫기"
        onPress={onClose}
        style={[StyleSheet.absoluteFill, { zIndex: 10 }]}
      />
    </>
  )
}

export function HostSidebar(props: Sidebar) {
  const arrangement = useArrangement()
  const [sorting, setSorting] = useState(false)
  const sortButton = useRef<View>(null)
  const hosts = applyOrder(useHosts(), (host) => host.serverId, arrangement.hostOrder)
  const hostKeys = hosts.map((host) => host.serverId)
  const moveHost = (from: number, to: number) => arrangement.moveHost(hostKeys, from, to)
  const row = { theme: props.theme, layout: props.layout }
  const summary =
    projectSortLabels[arrangement.projectSort] + ' · ' + workspaceSortLabels[arrangement.workspaceSort]
  return (
    <View style={{ flex: 1 }}>
      <SortButton
        {...row}
        summary={summary}
        open={sorting}
        buttonRef={sortButton}
        onPress={() => setSorting(!sorting)}
      />
      {sorting && (
        <SortMenu
          {...row}
          arrangement={arrangement}
          buttonRef={sortButton}
          onClose={() => setSorting(false)}
        />
      )}
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 12 }}>
        {arrangement.failure && (
          <View style={[styles.line, { paddingHorizontal: 12, gap: 4 }]}>
            <Text style={{ flex: 1, color: props.theme.colors.statusDanger, fontSize: 12 }}>
              {arrangement.failure}
            </Text>
            <TextButton {...row} label="다시 시도" onPress={() => void arrangement.retry()} />
          </View>
        )}
        <DragList
          items={hosts}
          keyOf={(host) => host.serverId}
          enabled={!props.layout.compact}
          indicatorColor={props.theme.colors.accent}
          onMove={moveHost}
        >
          {(host, index, handle, dragging) => (
            <HostSection
              host={host}
              arrangement={arrangement}
              reorder={{ handle, dragging, index, count: hosts.length, move: moveHost }}
              {...props}
            />
          )}
        </DragList>
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center' },
  toolbar: { justifyContent: 'flex-end' },
  branch: { marginLeft: 47, borderLeftWidth: 1, paddingLeft: 4, marginBottom: 4 },
  selection: { position: 'absolute', left: 0, width: 3, height: 20, borderRadius: 2 },
  badge: { position: 'absolute', top: -1, right: -3, marginRight: 0 },
  age: { marginLeft: 8, fontVariant: ['tabular-nums'] },
  details: { flexWrap: 'wrap', columnGap: 8, rowGap: 2, marginTop: 3, marginLeft: DOT_SPACE },
  branchName: { gap: 3, flexShrink: 1, minWidth: 0 },
  shrink: { flexShrink: 1 },
  label: { borderWidth: 1, borderRadius: 4, paddingHorizontal: 4, maxWidth: 120 }
})
