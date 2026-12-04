// KeyboardEvent.code(물리 키)를 USB HID Keyboard 페이지(0x07) usage 로 바꾼다. 물리 키를 보내므로
// 글자는 시뮬레이터의 키보드 언어 설정을 따른다. ⌘ 키는 Paseo 단축키로 남기려고 넣지 않았다.
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

const USAGES: Record<string, number> = {
  ...Object.fromEntries([...LETTERS].map((letter, index) => [`Key${letter}`, 0x04 + index])),
  ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8, 9].map((digit, index) => [`Digit${digit}`, 0x1e + index])),
  Digit0: 0x27,
  Enter: 0x28,
  Backspace: 0x2a,
  Tab: 0x2b,
  Space: 0x2c,
  Minus: 0x2d,
  Equal: 0x2e,
  BracketLeft: 0x2f,
  BracketRight: 0x30,
  Backslash: 0x31,
  Semicolon: 0x33,
  Quote: 0x34,
  Backquote: 0x35,
  Comma: 0x36,
  Period: 0x37,
  Slash: 0x38,
  CapsLock: 0x39,
  Home: 0x4a,
  PageUp: 0x4b,
  Delete: 0x4c,
  End: 0x4d,
  PageDown: 0x4e,
  ArrowRight: 0x4f,
  ArrowLeft: 0x50,
  ArrowDown: 0x51,
  ArrowUp: 0x52,
  Lang1: 0x90,
  Lang2: 0x91,
  ControlLeft: 0xe0,
  ShiftLeft: 0xe1,
  AltLeft: 0xe2,
  ControlRight: 0xe4,
  ShiftRight: 0xe5,
  AltRight: 0xe6,
};

export const USAGE_LEFT_GUI = 0xe3;
export const USAGE_V = 0x19;

export function hidUsage(code: string): number | null {
  return USAGES[code] ?? null;
}
