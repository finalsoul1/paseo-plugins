export const MESSAGE_SOURCE = "paseo-html-find";

export type FrameRequest =
  | { type: "search"; query: string; index?: number; reveal?: boolean }
  | { type: "step"; delta: 1 | -1 }
  | { type: "clear" }
  | { type: "restore-scroll"; requestId: number; x: number; y: number };

export type FrameEvent =
  | { type: "ready" }
  | { type: "result"; total: number; current: number }
  | { type: "open-find" }
  | { type: "escape" }
  | { type: "scroll"; x: number; y: number }
  | { type: "scroll-restored"; requestId: number; x: number; y: number };

// 내장 HTML 뷰어(FileHtmlPreview)와 같은 정책이다. 문서가 네트워크로 나가거나 다른 문서를 띄우지 못하게 막는다.
const CSP = [
  "default-src 'none'",
  "script-src 'unsafe-inline' 'unsafe-eval' blob:",
  "style-src 'unsafe-inline'",
  "img-src data: blob:",
  "font-src data:",
  "media-src data: blob:",
  "connect-src 'none'",
  "form-action 'none'",
  "base-uri 'none'",
  "frame-src 'none'",
  "object-src 'none'",
].join("; ");

const HIGHLIGHT_STYLE = [
  "::highlight(paseo-find){background-color:#fde047;color:#000}",
  "::highlight(paseo-find-current){background-color:#fb923c;color:#000}",
].join("");

// sandbox iframe 에서는 localStorage 를 읽기만 해도 예외가 나서 문서 스크립트가 통째로 멈춘다.
// 문서를 닫으면 사라지는 메모리 저장소로 바꿔 둔다.
const STORAGE_SCRIPT = `(function () {
  function memoryStorage() {
    var items = new Map();
    var methods = {
      getItem: function (key) { key = String(key); return items.has(key) ? items.get(key) : null; },
      setItem: function (key, value) { items.set(String(key), String(value)); },
      removeItem: function (key) { items.delete(String(key)); },
      clear: function () { items.clear(); },
      key: function (index) { var keys = Array.from(items.keys()); return index in keys ? keys[index] : null; }
    };
    function isItem(key) { return typeof key === "string" && key !== "length" && !(key in methods); }
    return new Proxy(methods, {
      get: function (target, key) { return key === "length" ? items.size : isItem(key) ? items.get(key) : target[key]; },
      set: function (target, key, value) { if (isItem(key)) items.set(key, String(value)); return true; },
      has: function (target, key) { return isItem(key) ? items.has(key) : key in target; },
      deleteProperty: function (target, key) { if (isItem(key)) items.delete(key); return true; },
      ownKeys: function () { return Array.from(items.keys()); },
      getOwnPropertyDescriptor: function (target, key) {
        if (isItem(key) && items.has(key)) return { value: items.get(key), writable: true, enumerable: true, configurable: true };
      }
    });
  }
  ["localStorage", "sessionStorage"].forEach(function (name) {
    try { if (window[name]) return; } catch (error) {}
    Object.defineProperty(window, name, { value: memoryStorage(), configurable: true });
  });
})();`;

// iframe 안에서 실행된다. 플러그인은 DOM lib 없이 타입체크하므로 문자열로 둔다.
// 일치 표시는 CSS Custom Highlight API로 한다. 문서 DOM을 고치지 않아서 문서의 스크립트와 부딪히지 않는다.
const FIND_SCRIPT = `(function () {
  var SOURCE = ${JSON.stringify(MESSAGE_SOURCE)};
  var SKIP = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEMPLATE: 1, TEXTAREA: 1 };
  var ranges = [];
  var current = -1;

  function post(message) {
    message.source = SOURCE;
    parent.postMessage(message, "*");
  }

  function lower(text) {
    // 글자에 따라 toLowerCase가 길이를 바꾼다(İ 등). 위치가 어긋나지 않게 한 글자씩 바꾼다.
    var out = "";
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      var l = c.toLowerCase();
      out += l.length === 1 ? l : c;
    }
    return out;
  }

  function visible(element, cache) {
    var hit = cache.get(element);
    if (hit !== undefined) return hit;
    var shown = element.checkVisibility ? element.checkVisibility({ visibilityProperty: true }) : true;
    cache.set(element, shown);
    return shown;
  }

  // 같은 블록 안의 글자만 이어서 찾는다. 인라인 요소(<b> 등)를 넘는 일치는 찾고, 문단을 넘는 일치는 찾지 않는다.
  function blockOf(element, cache) {
    var hit = cache.get(element);
    if (hit !== undefined) return hit;
    var display = getComputedStyle(element).display;
    var block = display === "inline" || display === "contents" ? (element.parentElement ? blockOf(element.parentElement, cache) : element) : element;
    cache.set(element, block);
    return block;
  }

  function preservesSpace(element, cache) {
    var hit = cache.get(element);
    if (hit !== undefined) return hit;
    var preserved = /^(pre|pre-wrap|break-spaces)$/.test(getComputedStyle(element).whiteSpace);
    cache.set(element, preserved);
    return preserved;
  }

  function addRun(segment, node, offset, text) {
    if (!text) return;
    segment.starts.push(segment.text.length);
    segment.nodes.push(node);
    segment.offsets.push(offset);
    segment.text += text.replace(/\\u00a0/g, " ");
  }

  // 소스의 줄바꿈과 들여쓰기는 화면에서 공백 한 칸으로 보인다. 보이는 대로 찾도록 합치고, 원문 위치는 조각마다 적어 둔다.
  function addCollapsed(segment, node) {
    var spaces = /[ \\t\\n\\r\\f]+/g;
    var from = 0;
    for (var match = spaces.exec(node.data); match; match = spaces.exec(node.data)) {
      addRun(segment, node, from, node.data.slice(from, match.index));
      if (segment.text && segment.text.slice(-1) !== " ") addRun(segment, node, match.index, " ");
      from = spaces.lastIndex;
    }
    addRun(segment, node, from, node.data.slice(from));
  }

  function collect() {
    var root = document.body || document.documentElement;
    if (!root) return [];
    var visibleCache = new Map();
    var blockCache = new Map();
    var spaceCache = new Map();
    var segments = [];
    var segment = null;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (var node = walker.nextNode(); node; node = walker.nextNode()) {
      var element = node.parentElement;
      if (!element || !node.data || SKIP[element.tagName] || !visible(element, visibleCache)) continue;
      var block = blockOf(element, blockCache);
      if (!segment || segment.block !== block) {
        segment = { block: block, text: "", nodes: [], starts: [], offsets: [] };
        segments.push(segment);
      }
      if (preservesSpace(element, spaceCache)) addRun(segment, node, 0, node.data);
      else addCollapsed(segment, node);
    }
    return segments;
  }

  // offset이 노드 경계에 걸리면 end는 앞 노드의 끝, start는 뒤 노드의 처음으로 잡는다.
  function locate(segment, offset, isEnd) {
    var starts = segment.starts;
    var lo = 0;
    var hi = starts.length - 1;
    while (lo < hi) {
      var mid = (lo + hi + 1) >> 1;
      if (isEnd ? starts[mid] < offset : starts[mid] <= offset) lo = mid;
      else hi = mid - 1;
    }
    return { node: segment.nodes[lo], offset: segment.offsets[lo] + offset - starts[lo] };
  }

  function find(query) {
    var found = [];
    var needle = lower(query.replace(/\\u00a0/g, " "));
    var segments = collect();
    for (var s = 0; s < segments.length; s++) {
      var segment = segments[s];
      var haystack = lower(segment.text);
      var at = haystack.indexOf(needle);
      while (at !== -1) {
        var start = locate(segment, at, false);
        var end = locate(segment, at + needle.length, true);
        var range = document.createRange();
        range.setStart(start.node, start.offset);
        range.setEnd(end.node, end.offset);
        found.push(range);
        at = haystack.indexOf(needle, at + needle.length);
      }
    }
    return found;
  }

  function paint() {
    if (!window.CSS || !CSS.highlights || typeof Highlight !== "function") return;
    // 일치가 수만 개면 생성자 인자로 펼칠 때 인자 수 한도를 넘는다. 하나씩 넣는다.
    var all = new Highlight();
    for (var i = 0; i < ranges.length; i++) all.add(ranges[i]);
    CSS.highlights.set("paseo-find", all);
    if (current >= 0) {
      var active = new Highlight(ranges[current]);
      active.priority = 1;
      CSS.highlights.set("paseo-find-current", active);
    } else {
      CSS.highlights.delete("paseo-find-current");
    }
  }

  function inView(range) {
    var rect = range.getBoundingClientRect();
    return rect.top >= 0 && rect.bottom <= innerHeight && rect.left >= 0 && rect.right <= innerWidth;
  }

  function reveal(range) {
    for (var box = range.startContainer.parentElement; box; box = box.parentElement) {
      var style = getComputedStyle(box);
      if (!/auto|scroll/.test(style.overflowX + style.overflowY)) continue;
      var rect = range.getBoundingClientRect();
      var area = box.getBoundingClientRect();
      var hiddenY = rect.top < area.top || rect.bottom > area.top + box.clientHeight;
      var hiddenX = rect.left < area.left || rect.right > area.left + box.clientWidth;
      box.scrollBy({
        left: hiddenX ? rect.left - area.left - box.clientWidth / 2 : 0,
        top: hiddenY ? rect.top - area.top - box.clientHeight / 2 : 0,
        behavior: "instant"
      });
    }
    if (inView(range)) return;
    var target = range.getBoundingClientRect();
    var outsideX = target.left < 0 || target.right > innerWidth;
    scrollBy({ left: outsideX ? target.left - innerWidth / 2 : 0, top: target.top - innerHeight / 2, behavior: "instant" });
  }

  // 검색어를 입력할 때는 지금 보이는 위치에서 가장 가까운 다음 일치부터 보여 준다.
  function firstFromViewport() {
    for (var i = 0; i < ranges.length; i++) {
      if (ranges[i].getBoundingClientRect().bottom >= 0) return i;
    }
    return 0;
  }

  function report() {
    post({ type: "result", total: ranges.length, current: current });
  }

  function search(query, index, shouldReveal) {
    ranges = query ? find(query) : [];
    if (!ranges.length) current = -1;
    else if (typeof index === "number" && index >= 0) current = Math.min(index, ranges.length - 1);
    else current = firstFromViewport();
    paint();
    if (current >= 0 && shouldReveal) reveal(ranges[current]);
    report();
  }

  function step(delta) {
    if (!ranges.length) return;
    current = (current + delta + ranges.length) % ranges.length;
    paint();
    reveal(ranges[current]);
    report();
  }

  function clear() {
    ranges = [];
    current = -1;
    if (window.CSS && CSS.highlights) {
      CSS.highlights.delete("paseo-find");
      CSS.highlights.delete("paseo-find-current");
    }
  }

  addEventListener("message", function (event) {
    var data = event.data;
    if (event.source !== parent || !data || data.source !== SOURCE) return;
    if (data.type === "search") search(String(data.query || ""), data.index, data.reveal !== false);
    else if (data.type === "step") step(data.delta === -1 ? -1 : 1);
    else if (data.type === "clear") clear();
    else if (data.type === "restore-scroll") {
      scrollTo({ left: data.x, top: data.y, behavior: "instant" });
      post({ type: "scroll-restored", requestId: data.requestId, x: scrollX, y: scrollY });
    }
  });

  addEventListener("scroll", function () {
    post({ type: "scroll", x: scrollX, y: scrollY });
  });

  // iframe에 포커스가 있으면 키 입력이 바깥 문서로 가지 않는다. 찾기 단축키만 바깥으로 넘긴다.
  addEventListener("keydown", function (event) {
    if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return;
    if (event.key !== "f" && event.key !== "F") return;
    event.preventDefault();
    event.stopImmediatePropagation();
    post({ type: "open-find" });
  }, true);

  addEventListener("keydown", function (event) {
    if (event.key === "Escape" && !event.defaultPrevented) post({ type: "escape" });
  });

  // srcdoc 문서는 바깥 앱 주소를 기준 주소로 써서 href="#id" 가 "앱 주소#id" 로 풀린다.
  // 그대로 두면 iframe 이 앱 주소로 넘어가 흰 화면이 되므로 문서 안 이동은 직접 스크롤한다.
  // 문서 스크립트가 먼저 처리한 클릭은 건드리지 않도록 버블 단계에서 defaultPrevented 를 본다.
  addEventListener("click", function (event) {
    if (event.defaultPrevented) return;
    var link = event.target && event.target.closest ? event.target.closest("a[href]") : null;
    var href = link ? link.getAttribute("href") : "";
    if (!href || href.charAt(0) !== "#") return;
    event.preventDefault();
    var id = href.slice(1);
    try { id = decodeURIComponent(id); } catch (error) {}
    var target = id ? document.getElementById(id) || document.getElementsByName(id)[0] : null;
    for (var outer = target && target.parentElement; outer; outer = outer.parentElement) {
      if (outer.tagName === "DETAILS") outer.open = true;
    }
    if (target) target.scrollIntoView();
    else if (!id || id.toLowerCase() === "top") scrollTo(0, 0);
  });

  // 문서 스크립트가 load 전에 그리는 내용까지 찾도록 load 뒤에 알린다.
  if (document.readyState === "complete") post({ type: "ready" });
  else addEventListener("load", function () { post({ type: "ready" }); });
})();`;

export function buildDocument(html: string): string {
  // 문서의 <!doctype>·<html>·<head>는 이 앞부분 뒤에 와도 브라우저가 무시하거나 합친다. 내장 뷰어도 같은 방식이다.
  return `<!doctype html><meta http-equiv="Content-Security-Policy" content="${CSP}"><style>${HIGHLIGHT_STYLE}</style><script>${STORAGE_SCRIPT}</script><script>${FIND_SCRIPT}</script>${html.replace(/^\uFEFF/, "")}`;
}

export function isFrameEvent(data: unknown): data is FrameEvent & { source: string } {
  if (!data || typeof data !== "object") return false;
  const { source, type } = data as { source?: unknown; type?: unknown };
  return source === MESSAGE_SOURCE
    && (type === "ready" || type === "result" || type === "open-find" || type === "escape" || type === "scroll" || type === "scroll-restored");
}
