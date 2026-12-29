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
import { Icon } from '@getpaseo/plugin/client/ui'
import { Children, useState, type ReactNode } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { applyOrder, collapseKey, useArrangement, type ArrangementState, type Step } from './arrangement'

type Sidebar = PluginSidebarViewProps
type RowProps = Pick<Sidebar, 'theme' | 'layout'>
type Order = { editing: boolean; move: (step: Step) => void; first: boolean; last: boolean }

function MoveButton({
  theme,
  size,
  name,
  label,
  onPress
}: Pick<Sidebar, 'theme'> & {
  size: number
  name: string
  label: string
  onPress?: () => void
}) {
  const [active, setActive] = useState(false)
  const { colors } = theme
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !onPress }}
      disabled={!onPress}
      onPress={onPress}
      onHoverIn={() => setActive(true)}
      onHoverOut={() => setActive(false)}
      onFocus={() => setActive(true)}
      onBlur={() => setActive(false)}
      style={{
        width: size,
        minHeight: size,
        justifyContent: 'center',
        alignItems: 'center',
        opacity: onPress ? 1 : 0.35
      }}
    >
      <Icon
        name={name}
        size={16}
        color={onPress && active ? colors.foreground : colors.foregroundMuted}
      />
    </Pressable>
  )
}

function Section({
  theme,
  layout,
  title,
  host,
  expanded,
  onToggle,
  onCreate,
  order,
  children
}: RowProps & {
  title: string
  host?: boolean
  expanded: boolean
  onToggle: () => void
  onCreate?: () => void
  order?: Order
  children: ReactNode
}) {
  const editing = order?.editing ?? false
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState<'title' | 'create' | null>(null)
  const { colors } = theme
  const { compact } = layout
  const empty = !compact && !!onCreate && Children.count(children) === 0
  const paddingLeft = compact ? (host ? 12 : 24) : host ? 8 : 12
  const size = compact ? 44 : host ? 36 : 32
  const color = empty && !hovered && !focused ? colors.foregroundMuted : colors.foreground
  const hoverProps = {
    onHoverIn: () => setHovered(true),
    onHoverOut: () => setHovered(false)
  }
  return (
    <View style={!compact && { marginTop: host ? 8 : 4 }}>
      <View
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
          {...hoverProps}
          onFocus={() => setFocused('title')}
          onBlur={() => setFocused(null)}
          accessibilityRole="button"
          accessibilityLabel={empty && !editing ? title + '에 워크스페이스 만들기' : title}
          accessibilityState={empty ? (editing ? { disabled: true } : undefined) : { expanded }}
          onPress={empty ? (editing ? undefined : onCreate) : onToggle}
          style={[styles.line, { flex: 1, minHeight: size, paddingLeft }]}
        >
          <View style={{ width: 16, alignItems: 'center' }}>
            {!empty && (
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
                color={empty ? colors.foregroundMuted : colors.accent}
              />
            </View>
          )}
          <Text
            numberOfLines={1}
            style={{
              color,
              marginLeft: compact ? 4 : 8,
              flex: 1,
              fontWeight: empty ? '500' : '600',
              fontSize: compact || host ? 14 : 13
            }}
          >
            {title}
          </Text>
        </Pressable>
        {editing && order && (
          <>
            <MoveButton
              theme={theme}
              size={size}
              name="ArrowUp"
              label={title + ' 위로 옮기기'}
              onPress={order.first ? undefined : () => order.move(-1)}
            />
            <MoveButton
              theme={theme}
              size={size}
              name="ArrowDown"
              label={title + ' 아래로 옮기기'}
              onPress={order.last ? undefined : () => order.move(1)}
            />
          </>
        )}
        {onCreate && !empty && !editing && (
          <Pressable
            {...hoverProps}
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

function WorkspaceRow({
  reference,
  active,
  navigation,
  theme,
  layout
}: Sidebar & { reference: WorkspaceRef }) {
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const workspace = useWorkspace(reference)
  if (!workspace) return null

  const { colors } = theme
  const selected = active.workspace?.key === reference.key
  const highlight = selected && !layout.compact
  const title = workspace.title || workspace.name
  const indicator = {
    failed: colors.statusDanger,
    needs_input: colors.statusWarning,
    attention: colors.statusWarning,
    running: colors.statusSuccess,
    waiting: colors.accent,
    done: colors.foregroundMuted
  }[workspace.indicator]

  return (
    <Pressable
      accessibilityRole="button"
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      accessibilityState={{ selected }}
      accessibilityLabel={[title, workspace.indicatorLabel].filter(Boolean).join(', ')}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      onPress={() => navigation.openWorkspace(reference)}
      style={({ pressed }) => [
        styles.line,
        {
          paddingLeft: layout.compact ? 40 : 12,
          marginRight: layout.compact ? 0 : 8,
          borderRadius: layout.compact ? 0 : 6,
          paddingRight: 12,
          minHeight: layout.compact ? 44 : 32,
          backgroundColor:
            selected || pressed || hovered || focused ? colors.surface2 : 'transparent'
        }
      ]}
    >
      {highlight && <View style={[styles.selection, { backgroundColor: colors.accent }]} />}
      <View
        style={[
          styles.dot,
          {
            backgroundColor: indicator,
            opacity: !layout.compact && workspace.indicator === 'done' ? 0.65 : 1
          }
        ]}
      />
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
    </Pressable>
  )
}

function ProjectSection({
  project,
  arrangement,
  order,
  children,
  ...sidebar
}: Sidebar & {
  project: ProjectRef
  arrangement: ArrangementState
  order: Order
  children: ReactNode
}) {
  const snapshot = useProject(project)
  if (!snapshot) return null
  const key = collapseKey.project(project.key)
  return (
    <Section
      {...sidebar}
      title={snapshot.displayName || snapshot.rootPath}
      expanded={!arrangement.isCollapsed(key)}
      onToggle={() => arrangement.toggle(key)}
      onCreate={() => sidebar.navigation.openProject(project)}
      order={order}
    >
      {children}
    </Section>
  )
}

const connectionLabels = {
  idle: '연결 대기',
  connecting: '연결 중',
  offline: '오프라인',
  error: '연결 오류'
}

function HostSection({
  host,
  arrangement,
  order,
  ...sidebar
}: Sidebar & { host: PluginHostSummary; arrangement: ArrangementState; order: Order }) {
  const hosts = [host.serverId]
  const projects = applyOrder(
    useProjects({ hosts, orderBy: 'displayName' }),
    (project) => project.key,
    arrangement.projectOrder(host.serverId)
  )
  const projectKeys = projects.map((project) => project.key)
  const groups = useWorkspaces({
    hosts,
    groupBy: (workspace) => workspace.project?.key ?? '',
    orderBy: ['lastPromptAt', 'desc']
  })
  const byProject = new Map(groups.map((group) => [group.key, group.items]))
  const unassigned = byProject.get('') ?? []
  const note = {
    color: sidebar.theme.colors.foregroundMuted,
    paddingLeft: 40,
    paddingVertical: 6,
    fontSize: 12
  }

  function rows(items: readonly WorkspaceRef[]) {
    return items.map((item) => <WorkspaceRow key={item.key} reference={item} {...sidebar} />)
  }

  return (
    <Section
      {...sidebar}
      host
      title={host.label || host.serverId}
      expanded={!arrangement.isCollapsed(collapseKey.host(host.serverId))}
      onToggle={() => arrangement.toggle(collapseKey.host(host.serverId))}
      order={order}
    >
      {host.status !== 'online' ? (
        <Text style={note}>{connectionLabels[host.status]}</Text>
      ) : (
        <>
          {projects.map((project, index) => (
            <ProjectSection
              key={project.key}
              project={project}
              arrangement={arrangement}
              order={{
                editing: order.editing,
                move: (step) => arrangement.moveProject(host.serverId, projectKeys, index, step),
                first: index === 0,
                last: index === projects.length - 1
              }}
              {...sidebar}
            >
              {rows(byProject.get(project.key) ?? [])}
            </ProjectSection>
          ))}
          {unassigned.length > 0 && (
            <Section
              {...sidebar}
              title="프로젝트 없음"
              expanded={!arrangement.isCollapsed(collapseKey.unassigned(host.serverId))}
              onToggle={() => arrangement.toggle(collapseKey.unassigned(host.serverId))}
            >
              {rows(unassigned)}
            </Section>
          )}
          {!projects.length && !groups.length && (
            <Text style={note}>프로젝트와 워크스페이스가 없습니다.</Text>
          )}
        </>
      )}
    </Section>
  )
}

function ToolbarButton({
  theme,
  layout,
  label,
  onPress
}: RowProps & { label: string; onPress: () => void }) {
  const [active, setActive] = useState(false)
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      onHoverIn={() => setActive(true)}
      onHoverOut={() => setActive(false)}
      onFocus={() => setActive(true)}
      onBlur={() => setActive(false)}
      style={{
        minHeight: layout.compact ? 44 : 28,
        paddingHorizontal: 8,
        justifyContent: 'center'
      }}
    >
      <Text
        style={{
          color: active ? theme.colors.foreground : theme.colors.foregroundMuted,
          fontSize: layout.compact ? 14 : 12
        }}
      >
        {label}
      </Text>
    </Pressable>
  )
}

export function HostSidebar(props: Sidebar) {
  const arrangement = useArrangement()
  const [editing, setEditing] = useState(false)
  const hosts = applyOrder(useHosts(), (host) => host.serverId, arrangement.hostOrder)
  const hostKeys = hosts.map((host) => host.serverId)
  const toolbar = { theme: props.theme, layout: props.layout }
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 12 }}>
      <View style={[styles.line, styles.toolbar, { paddingHorizontal: props.layout.compact ? 4 : 8 }]}>
        {editing && (
          <ToolbarButton {...toolbar} label="기본 순서로" onPress={arrangement.resetOrder} />
        )}
        <ToolbarButton
          {...toolbar}
          label={editing ? '완료' : '순서 편집'}
          onPress={() => setEditing(!editing)}
        />
      </View>
      {arrangement.failure && (
        <View style={[styles.line, { paddingHorizontal: 12, gap: 4 }]}>
          <Text style={{ flex: 1, color: props.theme.colors.statusDanger, fontSize: 12 }}>
            {arrangement.failure}
          </Text>
          <ToolbarButton {...toolbar} label="다시 시도" onPress={() => void arrangement.retry()} />
        </View>
      )}
      {hosts.map((host, index) => (
        <HostSection
          key={host.serverId}
          host={host}
          arrangement={arrangement}
          order={{
            editing,
            move: (step) => arrangement.moveHost(hostKeys, index, step),
            first: index === 0,
            last: index === hosts.length - 1
          }}
          {...props}
        />
      ))}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center' },
  toolbar: { justifyContent: 'flex-end' },
  branch: { marginLeft: 47, borderLeftWidth: 1, paddingLeft: 4, marginBottom: 4 },
  selection: { position: 'absolute', left: 0, width: 3, height: 20, borderRadius: 2 },
  dot: { width: 6, height: 6, borderRadius: 3, marginRight: 8 }
})
