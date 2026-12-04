import { isShown } from "paseo-ui-kit";
import { createElement, useEffect, useRef, useState, type ReactElement } from "react";
import { Platform } from "react-native";
import { hidUsage } from "./keyboard";
import type { TouchPhase } from "./protocol";

// 이 플러그인은 DOM lib 없이 타입체크한다. 이 모듈에서 쓰는 것만 선언한다.
interface ImageElement {
  naturalWidth: number;
  naturalHeight: number;
  getBoundingClientRect(): { left: number; top: number; width: number; height: number };
  setPointerCapture(pointerId: number): void;
  focus(): void;
  blur(): void;
}

interface KeyboardEventLike {
  code: string;
  key: string;
  metaKey: boolean;
  repeat: boolean;
  currentTarget: ImageElement;
  preventDefault(): void;
  stopPropagation(): void;
}

interface ClipboardEventLike {
  clipboardData: { getData(type: string): string } | null;
  preventDefault(): void;
}

interface PointerEventLike {
  pointerId: number;
  button: number;
  clientX: number;
  clientY: number;
  currentTarget: ImageElement;
  preventDefault(): void;
}

// object-fit: contain 으로 그리면 요소 안에 여백이 생긴다. 여백을 뺀 실제 화면 기준 0..1 좌표를 돌려준다.
function screenPoint(event: PointerEventLike): { x: number; y: number } | null {
  const image = event.currentTarget;
  const rect = image.getBoundingClientRect();
  if (!image.naturalWidth || !image.naturalHeight || !rect.width || !rect.height) return null;
  const scale = Math.min(rect.width / image.naturalWidth, rect.height / image.naturalHeight);
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;
  return {
    x: (event.clientX - rect.left - (rect.width - width) / 2) / width,
    y: (event.clientY - rect.top - (rect.height - height) / 2) / height,
  };
}

function clamp(value: number) {
  return Math.min(1, Math.max(0, value));
}

// MJPEG 는 <img> 에 주소만 주면 브라우저가 프레임마다 다시 그린다. React Native 의 Image 는 웹에서
// 배경 이미지로 그려서 쓰지 않는다. 패널 크기를 재지 않고 부모를 꽉 채운 뒤 비율은 object-fit 으로 맞춘다.
// 화면을 누르면 키보드 입력을 받고 Esc 로 놓는다. ⌘ 조합은 Paseo 단축키가 쓰도록 보내지 않고, ⌘V 만 붙여넣기로 받는다.
export function StreamImage({
  src,
  onTouch,
  onKey,
  onPaste,
  onKeyboardChange,
}: {
  src: string;
  onTouch: (phase: TouchPhase, x: number, y: number) => void;
  onKey: (type: "down" | "up", usage: number) => void;
  onPaste: (text: string) => void;
  onKeyboardChange: (active: boolean) => void;
}): ReactElement | null {
  const pressed = useRef<number | null>(null);
  const held = useRef(new Set<number>());
  if (Platform.OS !== "web") return null;

  const finish = (event: PointerEventLike) => {
    if (pressed.current !== event.pointerId) return;
    pressed.current = null;
    const point = screenPoint(event);
    if (point) onTouch("end", clamp(point.x), clamp(point.y));
  };

  return createElement("img", {
    src,
    alt: "",
    draggable: false,
    tabIndex: 0,
    style: {
      outline: "none",
      position: "absolute",
      inset: 0,
      width: "100%",
      height: "100%",
      objectFit: "contain",
      userSelect: "none",
      touchAction: "none",
      cursor: "pointer",
    },
    onPointerDown: (event: PointerEventLike) => {
      if (event.button !== 0 || pressed.current !== null) return;
      const point = screenPoint(event);
      if (!point || point.x < 0 || point.x > 1 || point.y < 0 || point.y > 1) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      // pointerdown 의 preventDefault 는 mousedown 을 막아서 포커스가 저절로 오지 않는다.
      event.currentTarget.focus();
      pressed.current = event.pointerId;
      onTouch("begin", point.x, point.y);
    },
    onPointerMove: (event: PointerEventLike) => {
      if (pressed.current !== event.pointerId) return;
      const point = screenPoint(event);
      if (point) onTouch("move", clamp(point.x), clamp(point.y));
    },
    onPointerUp: finish,
    onPointerCancel: finish,
    onLostPointerCapture: finish,
    onFocus: () => onKeyboardChange(true),
    onBlur: () => {
      // 누른 채로 포커스를 잃으면 시뮬레이터에서 키가 계속 눌린 상태로 남는다.
      for (const usage of held.current) onKey("up", usage);
      held.current.clear();
      onKeyboardChange(false);
    },
    onKeyDown: (event: KeyboardEventLike) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.currentTarget.blur();
        return;
      }
      if (event.metaKey) return;
      const usage = hidUsage(event.code);
      if (usage === null) return;
      event.preventDefault();
      event.stopPropagation();
      // 길게 누를 때의 반복 입력은 시뮬레이터가 직접 만든다.
      if (event.repeat || held.current.has(usage)) return;
      held.current.add(usage);
      onKey("down", usage);
    },
    onKeyUp: (event: KeyboardEventLike) => {
      const usage = hidUsage(event.code);
      if (usage === null || !held.current.delete(usage)) return;
      event.preventDefault();
      event.stopPropagation();
      onKey("up", usage);
    },
    onPaste: (event: ClipboardEventLike) => {
      const text = event.clipboardData?.getData("text/plain");
      if (!text) return;
      event.preventDefault();
      onPaste(text);
    },
  });
}

declare const document: { visibilityState: string };

const SHOWN_CHECK_MS = 1_000;

// Paseo 는 화면에서 벗어난 워크스페이스와 뒤에 있는 탭의 패널을 언마운트하지 않는다. serve-sim 을 보이는 동안만
// 띄우려고, 패널이 실제로 그려져 있고 창이 숨겨지지 않았는지 주기적으로 확인한다.
export function useShown(node: { current: unknown }): boolean {
  const [shown, setShown] = useState(Platform.OS !== "web");
  useEffect(() => {
    if (Platform.OS !== "web") return;
    const check = () => setShown(isShown(node.current) && document.visibilityState !== "hidden");
    check();
    const timer = setInterval(check, SHOWN_CHECK_MS);
    return () => clearInterval(timer);
  }, [node]);
  return shown;
}
