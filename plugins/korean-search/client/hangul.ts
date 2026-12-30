const INITIALS = [..."ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ"];
// 겹모음과 겹받침은 두벌식 입력 순서대로 풀어 둔다. 「각시」를 입력하는 도중에는 「갃」이 된다.
const VOWELS = "ㅏ ㅐ ㅑ ㅒ ㅓ ㅔ ㅕ ㅖ ㅗ ㅗㅏ ㅗㅐ ㅗㅣ ㅛ ㅜ ㅜㅓ ㅜㅔ ㅜㅣ ㅠ ㅡ ㅡㅣ ㅣ".split(" ");
const FINALS = ["", ..."ㄱ ㄲ ㄱㅅ ㄴ ㄴㅈ ㄴㅎ ㄷ ㄹ ㄹㄱ ㄹㅁ ㄹㅂ ㄹㅅ ㄹㅌ ㄹㅍ ㄹㅎ ㅁ ㅂ ㅂㅅ ㅅ ㅆ ㅇ ㅈ ㅊ ㅋ ㅌ ㅍ ㅎ".split(" ")];
const COMPOUND_JAMO: Record<string, string> = {
  ㄳ: "ㄱㅅ", ㄵ: "ㄴㅈ", ㄶ: "ㄴㅎ", ㄺ: "ㄹㄱ", ㄻ: "ㄹㅁ", ㄼ: "ㄹㅂ", ㄽ: "ㄹㅅ", ㄾ: "ㄹㅌ", ㄿ: "ㄹㅍ", ㅀ: "ㄹㅎ", ㅄ: "ㅂㅅ",
  ㅘ: "ㅗㅏ", ㅙ: "ㅗㅐ", ㅚ: "ㅗㅣ", ㅝ: "ㅜㅓ", ㅞ: "ㅜㅔ", ㅟ: "ㅜㅣ", ㅢ: "ㅡㅣ",
};

const HANGUL = /[\u3131-\u3163\uac00-\ud7a3]/;
const VOWEL_OR_SYLLABLE = /[\u314f-\u3163\uac00-\ud7a3]/;

export function hasHangul(text: string): boolean {
  return HANGUL.test(text);
}

function syllableIndex(char: string): number | null {
  const index = char.charCodeAt(0) - 0xac00;
  return index >= 0 && index < 11172 ? index : null;
}

function initialOf(char: string): string {
  const index = syllableIndex(char);
  return index === null ? char : INITIALS[Math.floor(index / 588)]!;
}

function jamoOf(char: string): string {
  const index = syllableIndex(char);
  if (index === null) return COMPOUND_JAMO[char] ?? char;
  return INITIALS[Math.floor(index / 588)]! + VOWELS[Math.floor((index % 588) / 28)]! + FINALS[index % 28]!;
}

// 맞는 부분이 시작하는 글자의 위치를 돌려준다. text 의 공백은 건너뛰고 비교한다.
export function findHangul(query: string, text: string): number | null {
  if (!hasHangul(query) || !hasHangul(text)) return null;
  const wanted = Array.from(query.toLowerCase(), jamoOf).join("");
  const unitOf = VOWEL_OR_SYLLABLE.test(query) ? jamoOf : initialOf;

  let units = "";
  const starts: { unit: number; offset: number }[] = [];
  const lowered = text.toLowerCase();
  for (let offset = 0; offset < lowered.length; offset += 1) {
    const char = lowered[offset]!;
    if (/\s/.test(char)) continue;
    starts.push({ unit: units.length, offset });
    units += unitOf(char);
  }
  return starts.find(({ unit }) => units.startsWith(wanted, unit))?.offset ?? null;
}
