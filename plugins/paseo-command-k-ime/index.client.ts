import type { PluginClientContext } from "@getpaseo/plugin/client";
import { Platform } from "react-native";
import { addHangulSearch } from "./client/search";

const COMMAND_CENTER_INPUT = "[data-testid='command-center-input']";

interface CompositionStartEvent {
  target: { matches?(selector: string): boolean } | null;
  stopPropagation(): void;
}

// 이 플러그인은 DOM lib 없이 타입체크한다. 이 모듈에서 쓰는 것만 선언한다.
declare const document: {
  addEventListener(type: "compositionstart", listener: (event: CompositionStartEvent) => void, capture: boolean): void;
  removeEventListener(type: "compositionstart", listener: (event: CompositionStartEvent) => void, capture: boolean): void;
};

// Paseo 입력칸은 compositionstart 를 받으면 compositionend 까지 onChangeText 를 부르지 않는다.
// 입력칸에 도달하기 전에 막아야 조합 중인 글자도 검색어로 전달된다.
function keepSearchingWhileComposing(event: CompositionStartEvent): void {
  if (event.target?.matches?.(COMMAND_CENTER_INPUT)) event.stopPropagation();
}

export default function contribute(_client: PluginClientContext) {
  if (Platform.OS !== "web") return () => {};
  document.addEventListener("compositionstart", keepSearchingWhileComposing, true);
  const removeHangulSearch = addHangulSearch();
  return () => {
    document.removeEventListener("compositionstart", keepSearchingWhileComposing, true);
    removeHangulSearch();
  };
}
