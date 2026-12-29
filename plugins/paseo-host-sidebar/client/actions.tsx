import {
  useAgent,
  usePaseo,
  type AgentRef,
  type PluginSidebarViewProps,
  type WorkspaceRef
} from '@getpaseo/plugin/client'
import type { PluginWorkspaceSnapshot } from '@getpaseo/plugin'
import { copyText, Icon, TextInput, useToast } from '@getpaseo/plugin/client/ui'
import { useRef, useState, type ReactNode } from 'react'
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions
} from 'react-native'
import { metaText } from './status'

type RowProps = Pick<PluginSidebarViewProps, 'theme' | 'layout'>
export type Anchor = { x: number; y: number; width: number; height: number }

const MENU_WIDTH = 220
const SCREEN_EDGE = 8

export type Panel =
  | { kind: 'menu' }
  | { kind: 'rename' }
  | { kind: 'confirm'; reasons: string[] }
  | { kind: 'warn'; reasons: string[] }
  | { kind: 'working' }
  | { kind: 'error'; message: string }

const reason = (error: unknown) => (error instanceof Error ? error.message : String(error))

const busy = new Set(['running', 'waiting', 'needs_input'])

// 보관하면 워크트리 폴더가 지워지고 실행 중인 에이전트가 멈추므로, 이 두 경우는 한 번 더 묻는다.
function archiveRisks(workspace: PluginWorkspaceSnapshot) {
  return [
    workspace.kind === 'worktree' && '워크트리 폴더가 삭제됩니다.',
    busy.has(workspace.indicator) && '에이전트가 아직 일하는 중입니다.'
  ].filter((reason): reason is string => !!reason)
}

export function useArchive(reference: WorkspaceRef, setPanel: (panel: Panel | null) => void) {
  const paseo = usePaseo()
  // 패널은 바깥을 누르면 닫혀서, 보관 중인지는 패널과 따로 기억한다.
  const pending = useRef(false)
  async function run(force: boolean) {
    if (pending.current) return
    pending.current = true
    setPanel({ kind: 'working' })
    try {
      const result = await paseo.workspaces.ref(reference).archive(force ? { force } : undefined)
      if (result.warnings?.length) {
        setPanel({ kind: 'warn', reasons: result.warnings.map((warning) => warning.message) })
      } else if (result.error || !result.archivedAt) {
        setPanel({
          kind: 'error',
          message: '보관하지 못했습니다: ' + (result.error ?? '이유 없음')
        })
      }
    } catch (error) {
      setPanel({ kind: 'error', message: '보관하지 못했습니다: ' + reason(error) })
    } finally {
      pending.current = false
    }
  }
  return {
    request(workspace: PluginWorkspaceSnapshot) {
      if (pending.current) return
      const reasons = archiveRisks(workspace)
      if (reasons.length) setPanel({ kind: 'confirm', reasons })
      else void run(false)
    },
    run
  }
}

export function RowButton({
  theme,
  layout,
  icon,
  label,
  visible,
  onFocusChange,
  onPress
}: RowProps & {
  icon: string
  label: string
  visible: boolean
  onFocusChange: (focused: boolean) => void
  onPress: () => void
}) {
  const [focused, setFocused] = useState(false)
  const shown = visible || focused
  const size = layout.compact ? 44 : 24
  // 숨길 때 너비를 0으로 줄여야 보이지 않는 버튼이 눌리지 않고, 제목 자리도 줄지 않는다.
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onFocus={() => {
        setFocused(true)
        onFocusChange(true)
      }}
      onBlur={() => {
        setFocused(false)
        onFocusChange(false)
      }}
      onPress={onPress}
      style={[
        styles.rowButton,
        {
          width: shown ? size : 0,
          minHeight: layout.compact ? 44 : 32,
          overflow: 'hidden'
        }
      ]}
    >
      <Icon name={icon} size={14} color={theme.colors.foregroundMuted} />
    </Pressable>
  )
}

function Action({
  theme,
  layout,
  icon,
  label,
  danger,
  onPress
}: RowProps & { icon?: string; label: string; danger?: boolean; onPress: () => void }) {
  const [active, setActive] = useState(false)
  const { colors } = theme
  const color = danger ? colors.statusDanger : colors.foreground
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      onHoverIn={() => setActive(true)}
      onHoverOut={() => setActive(false)}
      onFocus={() => setActive(true)}
      onBlur={() => setActive(false)}
      style={[
        styles.action,
        {
          minHeight: layout.compact ? 44 : 26,
          backgroundColor: active ? colors.surface2 : 'transparent'
        }
      ]}
    >
      {icon && <Icon name={icon} size={13} color={color} />}
      <Text style={{ color, fontSize: layout.compact ? 14 : 12 }}>{label}</Text>
    </Pressable>
  )
}

// 사이드바 보기에는 openPopover가 없다. Modal은 창 맨 위 레이어에 그려져서 사이드바 밖으로 나갈 수 있다.
function Popover({
  theme,
  layout,
  anchor,
  onClose,
  children
}: RowProps & { anchor: Anchor; onClose: () => void; children: ReactNode }) {
  const screen = useWindowDimensions()
  const card = [
    styles.popover,
    { backgroundColor: theme.colors.surface1, borderColor: theme.colors.border }
  ]
  const backdrop = (
    <Pressable accessible={false} onPress={onClose} style={StyleSheet.absoluteFill} />
  )
  if (layout.compact) {
    // Modal은 앱의 키보드 처리를 받지 않아서, 이름 입력칸이 키보드에 가리지 않게 직접 올린다.
    return (
      <Modal transparent visible animationType="none" onRequestClose={onClose}>
        {backdrop}
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          pointerEvents="box-none"
          style={styles.sheetArea}
        >
          <View style={[card, { maxHeight: screen.height * 0.7 }]}>
            <ScrollView bounces={false}>{children}</ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    )
  }
  const beside = anchor.x + anchor.width + 4
  const left =
    beside + MENU_WIDTH <= screen.width - SCREEN_EDGE
      ? beside
      : Math.max(SCREEN_EDGE, anchor.x + anchor.width - MENU_WIDTH)
  // 화면 아래쪽 줄에서 위쪽으로 펼쳐야 메뉴가 화면 밖으로 잘리지 않는다.
  const placement =
    anchor.y < screen.height / 2
      ? { top: anchor.y, maxHeight: screen.height - anchor.y - SCREEN_EDGE }
      : {
          bottom: screen.height - anchor.y - anchor.height,
          maxHeight: anchor.y + anchor.height - SCREEN_EDGE
        }
  return (
    <Modal transparent visible animationType="none" onRequestClose={onClose}>
      {backdrop}
      <View style={[card, styles.floating, { left, width: MENU_WIDTH }, placement]}>
        <ScrollView bounces={false}>{children}</ScrollView>
      </View>
    </Modal>
  )
}

function SessionAction({
  agent,
  named,
  onPress,
  ...row
}: RowProps & { agent: AgentRef; named: boolean; onPress: () => void }) {
  const name = useAgent(agent, (snapshot) => snapshot.title || snapshot.provider)
  return (
    <Action
      {...row}
      icon="Copy"
      label={named && name ? `세션 ID 복사 · ${name}` : '세션 ID 복사'}
      onPress={onPress}
    />
  )
}

export function ActionPanel({
  theme,
  layout,
  reference,
  workspace,
  agents,
  panel,
  anchor,
  setPanel,
  onArchive,
  onConfirm
}: RowProps & {
  reference: WorkspaceRef
  workspace: PluginWorkspaceSnapshot
  agents: readonly AgentRef[]
  panel: Panel
  anchor: Anchor
  setPanel: (panel: Panel | null) => void
  onArchive: () => void
  onConfirm: (force: boolean) => void
}) {
  const paseo = usePaseo()
  const toast = useToast()
  const meta = metaText(theme, layout)
  const row = { theme, layout }
  const close = () => setPanel(null)
  const fail = (message: string) => (error: unknown) =>
    setPanel({ kind: 'error', message: message + reason(error) })
  const copy = (text: string, done: string) => {
    close()
    copyText(text)
      .then(() => toast.show(done, { variant: 'success' }))
      .catch(fail('복사하지 못했습니다: '))
  }
  // 플러그인 스냅샷에는 provider 세션 id가 없어서 에이전트 정보를 한 번 더 받는다.
  const copySession = (agent: AgentRef) => {
    close()
    const handle = paseo.agents.ref(agent)
    const known = handle.current()?.persistence?.sessionId
    const read = known
      ? Promise.resolve(known)
      : handle.refresh().then((result) => result?.agent.persistence?.sessionId)
    read
      .then((id) => {
        if (!id) throw new Error('세션이 아직 시작되지 않았습니다.')
        return copyText(id)
      })
      .then(() => toast.show('세션 ID를 복사했습니다.', { variant: 'success' }))
      .catch(fail('세션 ID를 복사하지 못했습니다: '))
  }
  const current = workspace.title || workspace.name
  // 입력값을 state로 묶으면 한글 조합 중에 다시 그려져 글자가 끊긴다.
  const draft = useRef(current)
  const rename = () => {
    close()
    const title = draft.current.trim()
    if (title !== current) {
      paseo.workspaces
        .ref(reference)
        .setTitle(title || null)
        .catch(fail('이름을 바꾸지 못했습니다: '))
    }
  }

  const body = (() => {
    switch (panel.kind) {
      case 'menu':
        return (
          <>
            <Action
              {...row}
              icon="Pencil"
              label="이름 바꾸기"
              onPress={() => {
                draft.current = current
                setPanel({ kind: 'rename' })
              }}
            />
            {!!workspace.branch && (
              <Action
                {...row}
                icon="Copy"
                label="브랜치 이름 복사"
                onPress={() => copy(workspace.branch!, '브랜치 이름을 복사했습니다.')}
              />
            )}
            <Action
              {...row}
              icon="Copy"
              label="경로 복사"
              onPress={() => copy(workspace.directory, '경로를 복사했습니다.')}
            />
            <Action
              {...row}
              icon="Copy"
              label="워크스페이스 ID 복사"
              onPress={() => copy(workspace.id, '워크스페이스 ID를 복사했습니다.')}
            />
            {agents.map((agent) => (
              <SessionAction
                key={agent.key}
                {...row}
                agent={agent}
                named={agents.length > 1}
                onPress={() => copySession(agent)}
              />
            ))}
            <Action {...row} icon="Archive" label="보관" danger onPress={onArchive} />
          </>
        )
      case 'rename':
        return (
          <TextInput
            autoFocus
            defaultValue={current}
            selectTextOnFocus
            accessibilityLabel="워크스페이스 이름"
            onChangeText={(text) => {
              draft.current = text
            }}
            onSubmitEditing={rename}
            onBlur={close}
            onKeyPress={(event) => {
              if (event.nativeEvent.key === 'Escape') close()
            }}
            style={[
              styles.input,
              {
                color: theme.colors.foreground,
                borderColor: theme.colors.border,
                fontSize: layout.compact ? 14 : 13
              }
            ]}
          />
        )
      case 'confirm':
      case 'warn':
        return (
          <>
            {panel.reasons.map((reason) => (
              <Text key={reason} style={[meta, styles.reason]}>
                {reason}
              </Text>
            ))}
            <View style={styles.choices}>
              <Action
                {...row}
                label={panel.kind === 'warn' ? '그래도 보관' : '보관'}
                danger
                onPress={() => onConfirm(panel.kind === 'warn')}
              />
              <Action {...row} label="취소" onPress={close} />
            </View>
          </>
        )
      case 'working':
        return <Text style={[meta, styles.reason]}>보관하는 중...</Text>
      case 'error':
        return (
          <>
            <Text style={[meta, styles.reason, { color: theme.colors.statusDanger }]}>
              {panel.message}
            </Text>
            <Action {...row} label="닫기" onPress={close} />
          </>
        )
    }
  })()

  return (
    <Popover theme={theme} layout={layout} anchor={anchor} onClose={close}>
      {body}
    </Popover>
  )
}

const styles = StyleSheet.create({
  rowButton: { justifyContent: 'center', alignItems: 'center' },
  floating: { position: 'absolute' },
  // 아래 여백은 iPhone 홈 인디케이터 영역을 피하는 값이다.
  sheetArea: { flex: 1, justifyContent: 'flex-end', paddingHorizontal: 8, paddingBottom: 34 },
  popover: {
    padding: 4,
    borderRadius: 8,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 6,
    borderRadius: 4
  },
  choices: { flexDirection: 'row', gap: 8 },
  reason: { paddingHorizontal: 6, paddingVertical: 3 },
  input: { borderWidth: 1, borderRadius: 4, paddingHorizontal: 6, paddingVertical: 4 }
})
