import { useEffect, useRef } from 'react'
import { Platform } from 'react-native'

// 이 플러그인은 DOM lib 없이 타입체크한다. 이 모듈에서 쓰는 것만 선언한다.
type PointerListener = (event: { target: unknown }) => void
declare const window: {
  addEventListener(type: 'pointerdown', listener: PointerListener, capture: boolean): void
  removeEventListener(type: 'pointerdown', listener: PointerListener, capture: boolean): void
}

// 사이드바 보기 안에 깐 배경은 보기 밖(채팅 화면 등)을 덮지 못해서, 웹에서는 창 전체의 누름을 받는다.
// inside에는 메뉴를 여는 버튼도 넣는다. 빠지면 버튼을 눌렀을 때 여기서 닫히고 버튼이 다시 연다.
export function useWebOutsidePress(inside: readonly { current: unknown }[], onPress: () => void) {
  const latest = useRef(onPress)
  latest.current = onPress
  const refs = useRef(inside)
  refs.current = inside
  useEffect(() => {
    if (Platform.OS !== 'web') return
    const listener: PointerListener = (event) => {
      const hit = refs.current.some((ref) =>
        (ref.current as { contains(node: unknown): boolean } | null)?.contains(event.target)
      )
      if (!hit) latest.current()
    }
    window.addEventListener('pointerdown', listener, true)
    return () => window.removeEventListener('pointerdown', listener, true)
  }, [])
}
