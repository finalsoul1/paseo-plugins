import { hasHangul } from "./hangul";

const COMMAND_CENTER_INPUT = "[data-testid='command-center-input']";

interface CompositionTarget {
  matches?(selector: string): boolean;
  dispatchEvent(event: object): boolean;
}

interface CompositionEvent {
  target: CompositionTarget | null;
  data: string;
  isTrusted: boolean;
  stopPropagation(): void;
}

type CompositionListener = (event: CompositionEvent) => void;

// 이 플러그인은 DOM lib 없이 타입체크한다. 이 모듈에서 쓰는 것만 선언한다.
declare const CompositionEvent: new (type: string, init: { bubbles: boolean }) => object;
declare const document: {
  addEventListener(type: string, listener: CompositionListener, capture: boolean): void;
  removeEventListener(type: string, listener: CompositionListener, capture: boolean): void;
};

// Paseo 입력칸은 compositionstart 를 받으면 compositionend 까지 onChangeText 를 부르지 않는다.
// 입력칸에 도달하기 전에 막아야 조합 중인 글자도 검색어로 전달된다.
function holdCompositionStart(event: CompositionEvent): void {
  if (event.isTrusted && event.target?.matches?.(COMMAND_CENTER_INPUT)) event.stopPropagation();
}

// compositionstart 시점에는 어떤 언어를 입력하는지 알 수 없다. 병음처럼 변환 전 글자가 검색어로 쓸모없는
// 입력기에서는 막아 둔 compositionstart 를 다시 보내 Paseo 의 원래 동작으로 돌린다.
function releaseUnlessHangul(event: CompositionEvent): void {
  if (!event.data || hasHangul(event.data) || !event.target?.matches?.(COMMAND_CENTER_INPUT)) return;
  event.target.dispatchEvent(new CompositionEvent("compositionstart", { bubbles: true }));
}

export function searchWhileComposingHangul(): () => void {
  document.addEventListener("compositionstart", holdCompositionStart, true);
  document.addEventListener("compositionupdate", releaseUnlessHangul, true);
  return () => {
    document.removeEventListener("compositionstart", holdCompositionStart, true);
    document.removeEventListener("compositionupdate", releaseUnlessHangul, true);
  };
}
