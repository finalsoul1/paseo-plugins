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
  register,
  children
}: {
  itemKey: string
  controller: { current: Controller }
  enabled: boolean
  offset: number
  dragging: boolean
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
        offset !== 0 || dragging
          ? {
              transform: [{ translateY: offset }],
              zIndex: dragging ? 1 : 0,
              opacity: dragging ? 0.85 : 1
            }
          : undefined
      }
    >
      {children(enabled ? responder.panHandlers : null)}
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
  onMove,
  children
}: {
  items: readonly T[]
  keyOf: (item: T) => string
  enabled: boolean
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

  function offset(index: number) {
    if (!drag) return 0
    if (index === drag.from) return drag.dy
    const height = frames.current[drag.from]?.height ?? 0
    if (drag.from < drag.to && index > drag.from && index <= drag.to) return -height
    if (drag.to < drag.from && index >= drag.to && index < drag.from) return height
    return 0
  }

  return (
    <>
      {items.map((item, index) => (
        <DragItem
          key={keys[index]}
          itemKey={keys[index]}
          controller={controller}
          enabled={enabled}
          offset={offset(index)}
          dragging={drag?.key === keys[index]}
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
