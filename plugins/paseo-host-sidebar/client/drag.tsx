import { useRef, useState, type ReactNode } from 'react'
import { PanResponder, View, type GestureResponderHandlers } from 'react-native'

export type DragHandle = GestureResponderHandlers | null

type Frame = { y: number; height: number }
type Drag = { key: string; from: number; to: number; dy: number }

type Controller = {
  start(key: string): void
  move(dy: number): void
  end(): void
  cancel(): void
}

function DragItem({
  itemKey,
  controller,
  enabled,
  offset,
  dragging,
  indicator,
  indicatorColor,
  register,
  children
}: {
  itemKey: string
  controller: { current: Controller }
  enabled: boolean
  offset: number
  dragging: boolean
  indicator: 'top' | 'bottom' | null
  indicatorColor: string
  register: (key: string, view: View | null) => void
  children: (handle: DragHandle) => ReactNode
}) {
  const keyRef = useRef(itemKey)
  keyRef.current = itemKey
  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (event) => {
        // 웹에서 mousedown 기본 동작을 막지 않으면 끄는 동안 지나간 줄의 글자가 선택된다.
        event.preventDefault()
        controller.current.start(keyRef.current)
      },
      onPanResponderMove: (_, gesture) => controller.current.move(gesture.dy),
      onPanResponderRelease: () => controller.current.end(),
      onPanResponderTerminate: () => controller.current.cancel()
    })
  ).current
  return (
    <View
      ref={(view) => register(itemKey, view)}
      style={
        dragging ? { transform: [{ translateY: offset }], zIndex: 1, opacity: 0.6 } : undefined
      }
    >
      {children(enabled ? responder.panHandlers : null)}
      {indicator && (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: 8,
            right: 8,
            height: 2,
            borderRadius: 1,
            backgroundColor: indicatorColor,
            zIndex: 2,
            ...(indicator === 'top' ? { top: -1 } : { bottom: -1 })
          }}
        />
      )}
    </View>
  )
}

function target(from: number, dy: number, frames: readonly (Frame | undefined)[]) {
  const dragged = frames[from]
  if (!dragged) return from
  const center = dragged.y + dragged.height / 2 + dy
  return frames.filter(
    (frame, index) => index !== from && frame && frame.y + frame.height / 2 < center
  ).length
}

export function DragList<T>({
  items,
  keyOf,
  enabled,
  indicatorColor,
  onMove,
  children
}: {
  items: readonly T[]
  keyOf: (item: T) => string
  enabled: boolean
  indicatorColor: string
  onMove: (from: number, to: number) => void
  children: (item: T, index: number, handle: DragHandle, dragging: boolean) => ReactNode
}) {
  const [drag, setDrag] = useState<Drag | null>(null)
  const views = useRef(new Map<string, View>())
  const frames = useRef<(Frame | undefined)[]>([])
  const latest = useRef<Drag | null>(null)
  const keys = items.map(keyOf)
  const keysRef = useRef(keys)
  keysRef.current = keys
  const set = (next: Drag | null) => {
    latest.current = next
    setDrag(next)
  }
  const controller = useRef<Controller>(null!)
  controller.current = {
    start: (key) => {
      const from = keysRef.current.indexOf(key)
      if (from < 0) return
      // 웹의 onLayout은 크기가 바뀔 때만 오므로, 접기나 순서 변경으로 위치만 바뀐 줄의 좌표가 낡는다.
      // 드래그를 시작할 때마다 모든 줄을 다시 잰다.
      frames.current = []
      keysRef.current.forEach((itemKey, index) => {
        views.current.get(itemKey)?.measure((_x, _y, _width, height, _pageX, pageY) => {
          frames.current[index] = { y: pageY, height }
        })
      })
      set({ key, from, to: from, dy: 0 })
    },
    move: (dy) => {
      const current = latest.current
      if (current) set({ ...current, dy, to: target(current.from, dy, frames.current) })
    },
    end: () => {
      const current = latest.current
      set(null)
      if (!current) return
      // 끄는 동안 새 워크스페이스가 생기는 등 목록이 바뀌었으면 시작 index가 다른 줄을 가리킨다.
      const from = keysRef.current.indexOf(current.key)
      if (from === current.from && current.to !== from) onMove(from, current.to)
    },
    cancel: () => set(null)
  }

  // 다른 줄은 움직이지 않고, 놓을 자리의 줄 위나 아래에 선을 그린다.
  function indicator(index: number) {
    if (!drag || drag.to === drag.from || index !== drag.to) return null
    return drag.to < drag.from ? 'top' : 'bottom'
  }

  return (
    <>
      {items.map((item, index) => (
        <DragItem
          key={keys[index]}
          itemKey={keys[index]}
          controller={controller}
          enabled={enabled}
          offset={drag?.key === keys[index] ? drag.dy : 0}
          dragging={drag?.key === keys[index]}
          indicator={indicator(index)}
          indicatorColor={indicatorColor}
          register={(key, view) => {
            if (view) views.current.set(key, view)
            else views.current.delete(key)
          }}
        >
          {(handle) => children(item, index, handle, drag?.key === keys[index])}
        </DragItem>
      ))}
    </>
  )
}
