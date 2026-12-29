import type { WorkspaceIndicator } from '@getpaseo/plugin'
import type { PluginSidebarViewProps } from '@getpaseo/plugin/client'
import { View, type ViewStyle } from 'react-native'

const dot: ViewStyle = { width: 6, height: 6, borderRadius: 3, marginRight: 8 }

// 점 너비와 오른쪽 간격. 제목 아래 줄들을 제목 글자와 맞추는 데 쓴다.
export const DOT_SPACE = 14

export const metaText = (
  theme: PluginSidebarViewProps['theme'],
  layout: PluginSidebarViewProps['layout']
) => ({
  color: theme.colors.foregroundMuted,
  fontSize: layout.compact ? 12 : 11
})

export const indicatorLabels: Record<WorkspaceIndicator, string> = {
  needs_input: '입력 필요',
  failed: '실패',
  running: '실행 중',
  waiting: '대기 중',
  attention: '확인 필요',
  done: '완료'
}

// 사용자가 손대야 하는 상태일수록 앞에 둔다. done은 볼 일이 없어서 접힌 줄에 점을 그리지 않는다.
export const urgency: readonly WorkspaceIndicator[] = [
  'needs_input',
  'failed',
  'running',
  'waiting',
  'attention'
]

export function StatusDot({
  theme,
  layout,
  indicator,
  style
}: Pick<PluginSidebarViewProps, 'theme' | 'layout'> & {
  indicator: WorkspaceIndicator
  style?: ViewStyle
}) {
  const { colors } = theme
  const color = {
    failed: colors.statusDanger,
    needs_input: colors.statusWarning,
    attention: colors.statusSuccess,
    running: colors.statusSuccess,
    waiting: colors.accent,
    done: colors.foregroundMuted
  }[indicator]
  // attention(끝났지만 아직 안 본 것)은 실행 중과 같은 색이라 속을 비운 고리로 구분한다.
  const ring = indicator === 'attention'
  return (
    <View
      style={[
        dot,
        ring ? { borderWidth: 1.5, borderColor: color } : { backgroundColor: color },
        { opacity: !layout.compact && indicator === 'done' ? 0.65 : 1 },
        style
      ]}
    />
  )
}
