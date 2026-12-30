import { findHangul, hasHangul } from "./hangul";

type MatchClass = "word" | "inside-word" | "scattered";

interface MatchScore {
  tier: number;
  offset: number;
}

interface TextMatcher {
  scoreMatch(query: string, text: string, options?: object): MatchScore | null;
  textFieldsMatchClass(query: string, fields: string[], options?: object): MatchClass | null;
}

declare const window: { __r?: (moduleId: number) => Partial<TextMatcher> | undefined };
declare const document: { scripts: ArrayLike<{ src: string }> };
declare function fetch(url: string): Promise<{ ok: boolean; text(): Promise<string> }>;

// Paseo 의 scoreMatch 가 쓰는 tier 값이다. 작을수록 위에 온다.
const WORD_START_TIER = 3;
const INSIDE_WORD_TIER = 4;
const MATCH_CLASSES: MatchClass[] = ["word", "inside-word", "scattered"];

// 검색 방식을 바꾸는 플러그인 API 가 없어서 앱 번들의 검색 모듈을 찾아 쓴다.
// 모듈 번호는 앱 버전마다 바뀐다. 번호를 차례로 불러 보면 아직 실행되지 않은 모듈까지 실행되므로 번들 텍스트에서 찾는다.
async function findMatcher(): Promise<TextMatcher | null> {
  for (const { src } of Array.from(document.scripts)) {
    if (!src.includes("/index-")) continue;
    const response = await fetch(src);
    if (!response.ok) continue;
    const bundle = await response.text();
    const found = bundle.indexOf("e.scoreMatch=");
    if (found === -1) continue;
    const moduleId = /\},(\d+),\[[\d,]*\]\);\s*__d\(/.exec(bundle.slice(found, found + 20_000))?.[1];
    const matcher = moduleId && window.__r?.(Number(moduleId));
    if (matcher && typeof matcher.scoreMatch === "function" && typeof matcher.textFieldsMatchClass === "function") {
      return matcher as TextMatcher;
    }
  }
  return null;
}

function scoreHangul(query: string, text: string): MatchScore | null {
  const offset = findHangul(query, text);
  if (offset === null) return null;
  const startsWord = offset === 0 || /[^\p{L}\p{N}]/u.test(text[offset - 1]!);
  return { tier: startsWord ? WORD_START_TIER : INSIDE_WORD_TIER, offset };
}

function hangulMatchClass(query: string, fields: string[]): MatchClass | null {
  const tiers = fields.flatMap((field) => scoreHangul(query, field)?.tier ?? []);
  if (tiers.length === 0) return null;
  return tiers.includes(WORD_START_TIER) ? "word" : "inside-word";
}

function patchMatcher(matcher: TextMatcher): () => void {
  const { scoreMatch, textFieldsMatchClass } = matcher;
  let active = true;

  const patchedScoreMatch: TextMatcher["scoreMatch"] = (query, text, options) =>
    scoreMatch(query, text, options) ?? (active ? scoreHangul(query, text) : null);

  const patchedMatchClass: TextMatcher["textFieldsMatchClass"] = (query, fields, options) => {
    const matchClass = textFieldsMatchClass(query, fields, options);
    if (matchClass || !active || !hasHangul(query)) return matchClass;
    let worst = 0;
    for (const token of query.trim().split(/\s+/)) {
      const tokenClass = textFieldsMatchClass(token, fields, options) ?? hangulMatchClass(token, fields);
      if (!tokenClass) return null;
      worst = Math.max(worst, MATCH_CLASSES.indexOf(tokenClass));
    }
    return MATCH_CLASSES[worst]!;
  };

  matcher.scoreMatch = patchedScoreMatch;
  matcher.textFieldsMatchClass = patchedMatchClass;

  // 플러그인은 연결된 호스트마다 실행된다. 다른 인스턴스가 나중에 바꿔 끼웠으면 되돌리지 않고 이 인스턴스의 검색만 끈다.
  return () => {
    active = false;
    if (matcher.scoreMatch === patchedScoreMatch) matcher.scoreMatch = scoreMatch;
    if (matcher.textFieldsMatchClass === patchedMatchClass) matcher.textFieldsMatchClass = textFieldsMatchClass;
  };
}

export function addHangulSearch(): () => void {
  let disposed = false;
  let restore = () => {};
  findMatcher()
    .then((matcher) => {
      if (disposed) return;
      if (matcher) restore = patchMatcher(matcher);
      else console.warn("[paseo-command-k-ime] Could not find the app's search module. Initial-consonant and partial-syllable search is off.");
    })
    .catch((error: unknown) => console.warn("[paseo-command-k-ime] Could not turn on initial-consonant and partial-syllable search.", error));
  return () => {
    disposed = true;
    restore();
  };
}
