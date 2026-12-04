// serve-sim 0.1.49 의 /ws 메시지 형식. 첫 바이트가 종류이고 나머지는 UTF-8 JSON 이다.
export const WS_TOUCH = 0x03;
export const WS_BUTTON = 0x04;
export const WS_KEY = 0x06;

// iOS 가 아래쪽 가장자리에서 시작한 끌기를 홈 제스처로 처리하게 하는 값과, 그 영역(아래 7%)
export const EDGE_BOTTOM = 3;
export const HOME_INDICATOR_TOP = 0.93;

export type TouchPhase = "begin" | "move" | "end";

export function encodeMessage(tag: number, body: unknown): Uint8Array {
  const json = new TextEncoder().encode(JSON.stringify(body));
  const bytes = new Uint8Array(1 + json.byteLength);
  bytes[0] = tag;
  bytes.set(json, 1);
  return bytes;
}
