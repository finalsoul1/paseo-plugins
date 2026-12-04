import { isShown } from "paseo-ui-kit";
import { createElement, useEffect, useRef, useState, type ReactElement } from "react";
import { Platform } from "react-native";
import { hidUsage } from "./keyboard";
import type { TouchPhase } from "./protocol";

// 이 플러그인은 DOM lib 없이 타입체크한다. 이 모듈에서 쓰는 것만 선언한다.
interface ScreenElement {
  // <img> 는 naturalWidth 가 원본 크기이고, <canvas> 는 width 가 그린 프레임 크기다.
  naturalWidth?: number;
  naturalHeight?: number;
  width: number;
  height: number;
  getBoundingClientRect(): { left: number; top: number; width: number; height: number };
  setPointerCapture(pointerId: number): void;
  focus(): void;
  blur(): void;
}

interface CanvasElement {
  width: number;
  height: number;
  getContext(type: "2d"): { drawImage(source: unknown, x: number, y: number): void } | null;
}

interface KeyboardEventLike {
  code: string;
  key: string;
  metaKey: boolean;
  repeat: boolean;
  currentTarget: ScreenElement;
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
  currentTarget: ScreenElement;
  preventDefault(): void;
}

interface VideoFrameLike {
  displayWidth: number;
  displayHeight: number;
  close(): void;
}

interface VideoDecoderLike {
  configure(config: { codec: string; description: Uint8Array; optimizeForLatency: boolean }): void;
  decode(chunk: unknown): void;
  close(): void;
  readonly state: string;
}

declare const VideoDecoder: new (init: { output: (frame: VideoFrameLike) => void; error: (error: Error) => void }) => VideoDecoderLike;
declare const EncodedVideoChunk: new (init: { type: "key" | "delta"; timestamp: number; data: Uint8Array }) => unknown;
declare function createImageBitmap(source: unknown): Promise<{ width: number; height: number; close(): void }>;
declare const Blob: new (parts: unknown[], options: { type: string }) => unknown;

// object-fit: contain 으로 그리면 요소 안에 여백이 생긴다. 여백을 뺀 실제 화면 기준 0..1 좌표를 돌려준다.
function screenPoint(event: PointerEventLike): { x: number; y: number } | null {
  const element = event.currentTarget;
  const sourceWidth = element.naturalWidth ?? element.width;
  const sourceHeight = element.naturalHeight ?? element.height;
  const rect = element.getBoundingClientRect();
  if (!sourceWidth || !sourceHeight || !rect.width || !rect.height) return null;
  const scale = Math.min(rect.width / sourceWidth, rect.height / sourceHeight);
  const width = sourceWidth * scale;
  const height = sourceHeight * scale;
  return {
    x: (event.clientX - rect.left - (rect.width - width) / 2) / width,
    y: (event.clientY - rect.top - (rect.height - height) / 2) / height,
  };
}

function clamp(value: number) {
  return Math.min(1, Math.max(0, value));
}

// serve-sim /stream.avcc 봉투: 4바이트 길이(태그 포함) + 태그 1바이트 + 내용
const AVCC_DESCRIPTION = 0x01;
const AVCC_KEYFRAME = 0x02;
const AVCC_DELTA = 0x03;
const AVCC_SEED_JPEG = 0x04;

// avcC 의 profile·compat·level 바이트로 WebCodecs 코덱 문자열(avc1.PPCCLL)을 만든다.
function avcCodec(description: Uint8Array): string {
  return `avc1.${[1, 2, 3].map((index) => description[index].toString(16).padStart(2, "0")).join("")}`;
}

async function playAvcc(url: string, canvas: CanvasElement, signal: AbortSignal, onFail: (error: unknown) => void) {
  const context = canvas.getContext("2d");
  if (!context) return onFail(new Error("canvas 2d context 를 얻지 못했다"));
  const draw = (source: unknown, width: number, height: number) => {
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    context.drawImage(source, 0, 0);
  };
  // seed JPEG 는 비동기로 풀려서 H.264 프레임보다 늦게 그려질 수 있다. 그러면 정지 화면에서 옛 화면이 남는다.
  let decodedFrame = false;
  const decoder = new VideoDecoder({
    output: (frame) => {
      decodedFrame = true;
      if (!signal.aborted) draw(frame, frame.displayWidth, frame.displayHeight);
      frame.close();
    },
    error: onFail,
  });
  let configured = false;
  // 디코더 설정 뒤 첫 키프레임이 오기 전의 델타는 풀 수 없어서 버린다.
  let waitingForKey = true;
  let pending = new Uint8Array(0);
  try {
    const response = await fetch(url, { signal });
    if (!response.ok || !response.body) throw new Error(`스트림 응답 ${response.status}`);
    const reader = response.body.getReader();
    while (!signal.aborted) {
      const { done, value } = await reader.read();
      if (done) throw new Error("H.264 스트림이 끝났다");
      const merged = new Uint8Array(pending.length + value.length);
      merged.set(pending, 0);
      merged.set(value, pending.length);
      pending = merged;
      while (pending.length >= 5) {
        const length = new DataView(pending.buffer, pending.byteOffset, 4).getUint32(0);
        if (pending.length < 4 + length) break;
        const tag = pending[4];
        const payload = pending.slice(5, 4 + length);
        pending = pending.subarray(4 + length);
        if (tag === AVCC_DESCRIPTION) {
          decoder.configure({ codec: avcCodec(payload), description: payload, optimizeForLatency: true });
          configured = true;
          waitingForKey = true;
        } else if (tag === AVCC_KEYFRAME && configured) {
          decoder.decode(new EncodedVideoChunk({ type: "key", timestamp: Date.now() * 1000, data: payload }));
          waitingForKey = false;
        } else if (tag === AVCC_DELTA && configured && !waitingForKey) {
          decoder.decode(new EncodedVideoChunk({ type: "delta", timestamp: Date.now() * 1000, data: payload }));
        } else if (tag === AVCC_SEED_JPEG) {
          createImageBitmap(new Blob([payload], { type: "image/jpeg" })).then(
            (bitmap) => {
              if (!signal.aborted && !decodedFrame) draw(bitmap, bitmap.width, bitmap.height);
              bitmap.close();
            },
            () => undefined,
          );
        }
      }
    }
  } catch (error) {
    if (!signal.aborted) onFail(error);
  } finally {
    if (decoder.state !== "closed") decoder.close();
  }
}

const SCREEN_STYLE = {
  outline: "none",
  position: "absolute",
  inset: 0,
  width: "100%",
  height: "100%",
  objectFit: "contain",
  userSelect: "none",
  touchAction: "none",
  cursor: "pointer",
};

// 화면은 H.264(WebCodecs)로 받아 canvas 에 그린다. MJPEG 는 프레임마다 원본 크기 JPEG 를 디코딩해서 조작 반응이
// 늦었다. WebCodecs 가 없거나 디코딩이 실패하면 <img> 로 MJPEG 를 받는다(React Native Image 는 웹에서 배경 이미지로
// 그려져서 쓰지 않는다). 부모를 꽉 채운 뒤 비율은 object-fit 으로 맞춘다.
// 화면을 누르면 키보드 입력을 받고 Esc 로 놓는다. ⌘ 조합은 Paseo 단축키가 쓰도록 보내지 않고, ⌘V 만 붙여넣기로 받는다.
export function StreamView({
  mjpegUrl,
  avccUrl,
  onTouch,
  onKey,
  onPaste,
  onKeyboardChange,
}: {
  mjpegUrl: string;
  avccUrl: string;
  onTouch: (phase: TouchPhase, x: number, y: number) => void;
  onKey: (type: "down" | "up", usage: number) => void;
  onPaste: (text: string) => void;
  onKeyboardChange: (active: boolean) => void;
}): ReactElement | null {
  const pressed = useRef<number | null>(null);
  const held = useRef(new Set<number>());
  const canvas = useRef<CanvasElement | null>(null);
  const [useMjpeg, setUseMjpeg] = useState(typeof VideoDecoder === "undefined");
  const latest = useRef({ onKey, onKeyboardChange });
  latest.current = { onKey, onKeyboardChange };

  // 포커스된 요소가 언마운트되거나 canvas 가 img 로 바뀌면 blur 가 오지 않는다. 눌린 키를 여기서 놓는다.
  useEffect(
    () => () => {
      for (const usage of held.current) latest.current.onKey("up", usage);
      held.current.clear();
      latest.current.onKeyboardChange(false);
    },
    [useMjpeg],
  );

  useEffect(() => {
    if (Platform.OS !== "web" || useMjpeg || !canvas.current) return;
    const controller = new AbortController();
    void playAvcc(avccUrl, canvas.current, controller.signal, (error) => {
      console.warn("[simulator-panel] H.264 스트림 실패, MJPEG 로 바꾼다", error);
      setUseMjpeg(true);
    });
    return () => controller.abort();
  }, [avccUrl, useMjpeg]);

  if (Platform.OS !== "web") return null;

  const finish = (event: PointerEventLike) => {
    if (pressed.current !== event.pointerId) return;
    pressed.current = null;
    const point = screenPoint(event);
    if (point) onTouch("end", clamp(point.x), clamp(point.y));
  };

  const inputProps = {
    tabIndex: 0,
    style: SCREEN_STYLE,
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
  };

  return useMjpeg
    ? createElement("img", { ...inputProps, src: mjpegUrl, alt: "", draggable: false })
    : createElement("canvas", { ...inputProps, ref: canvas });
}

declare const document: { visibilityState: string };

const SHOWN_CHECK_MS = 1_000;

// Paseo 는 화면에서 벗어난 워크스페이스와 뒤에 있는 탭의 패널을 언마운트하지 않는다. 화면 스트림을 보이는 동안만
// 받으려고, 패널이 실제로 그려져 있고 창이 숨겨지지 않았는지 주기적으로 확인한다.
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
