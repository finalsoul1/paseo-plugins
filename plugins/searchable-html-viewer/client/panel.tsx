import { useFileText, useFileUrl, type PluginFile, type PluginFilePanelProps } from "@getpaseo/plugin/client";
import { DocumentFrame, Loading } from "@getpaseo/plugin/client/ui";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Platform, Text, View, type TextInput } from "react-native";
import { isShown, SPACE, useWebEscape } from "paseo-ui-kit";
import { buildDocument, type FrameEvent } from "./document";
import { FindBar } from "./find-bar";
import { HtmlFrame, postToFrame, selectAll, setFrameVisible, useFindShortcut, useFrameEvents, useShownChange, type FrameElement } from "./web";

// 패널이 다시 마운트돼도 보던 위치로 돌아가도록 모듈 범위에 둔다. 앱을 다시 시작하면 비워진다.
const scrollPositions = new Map<string, { x: number; y: number }>();

const RESTORE_TIMEOUT_MS = 500;

interface FindResult {
  total: number;
  current: number;
}

export function HtmlPanel(props: PluginFilePanelProps) {
  // iframe 과 postMessage 는 웹에만 있다. 모바일은 Paseo 의 문서 프레임으로 검색 없이 보여 준다.
  if (Platform.OS !== "web") return <NativePanel file={props.file} theme={props.theme} />;
  return <WebPanel {...props} />;
}

function WebPanel({ file, theme, workspaceId }: PluginFilePanelProps) {
  const scrollKey = `${workspaceId}:${file.path}`;
  const text = useFileText(file);
  const html = text.status === "ready" ? text.text : null;
  const srcDoc = useMemo(() => (html === null ? null : buildDocument(html)), [html]);

  const containerRef = useRef<View>(null);
  const frameRef = useRef<FrameElement | null>(null);
  const inputRef = useRef<TextInput>(null);
  const readyRef = useRef(false);
  const nextRestoreId = useRef(0);
  const pendingRestoreId = useRef<number | null>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<FindResult | null>(null);

  const focusInput = () => {
    inputRef.current?.focus();
    selectAll(inputRef.current);
  };

  const openFind = () => {
    if (open) {
      focusInput();
      return;
    }
    setOpen(true);
    if (query) postToFrame(frameRef.current, { type: "search", query });
  };

  // iframe 메시지로 열면 setTimeout 이 렌더링보다 먼저 실행될 수 있다. 입력칸이 그려진 뒤에 포커스를 옮긴다.
  useLayoutEffect(() => {
    if (open) focusInput();
  }, [open]);

  const closeFind = () => {
    setOpen(false);
    setResult(null);
    postToFrame(frameRef.current, { type: "clear" });
  };

  const changeQuery = (next: string) => {
    setQuery(next);
    if (next) {
      postToFrame(frameRef.current, { type: "search", query: next });
    } else {
      setResult(null);
      postToFrame(frameRef.current, { type: "clear" });
    }
  };

  const step = (delta: 1 | -1) => postToFrame(frameRef.current, { type: "step", delta });

  useLayoutEffect(() => {
    readyRef.current = false;
    pendingRestoreId.current = null;
    setFrameVisible(frameRef.current, !scrollPositions.has(scrollKey));
  }, [srcDoc, scrollKey]);

  const restoreScroll = () => {
    if (!readyRef.current || pendingRestoreId.current !== null || !isShown(containerRef.current)) return;
    const saved = scrollPositions.get(scrollKey);
    if (!saved) {
      setFrameVisible(frameRef.current, true);
      return;
    }
    // 숨겼던 탭의 스크롤이 0으로 초기화되어도 복원이 끝날 때까지 문서 위치가 보이지 않게 한다.
    setFrameVisible(frameRef.current, false);
    const requestId = ++nextRestoreId.current;
    pendingRestoreId.current = requestId;
    postToFrame(frameRef.current, { type: "restore-scroll", requestId, ...saved });
    // 링크를 눌러 iframe 이 다른 페이지로 넘어갔으면 답이 오지 않는다. 빈 화면으로 남지 않게 다시 보여 준다.
    setTimeout(() => {
      if (pendingRestoreId.current !== requestId) return;
      pendingRestoreId.current = null;
      setFrameVisible(frameRef.current, true);
    }, RESTORE_TIMEOUT_MS);
  };

  useFrameEvents(frameRef, (event: FrameEvent) => {
    if (event.type === "open-find") {
      openFind();
    } else if (event.type === "escape") {
      if (open) closeFind();
    } else if (event.type === "result") {
      setResult({ total: event.total, current: event.current });
    } else if (event.type === "scroll") {
      if (!readyRef.current || pendingRestoreId.current !== null || !isShown(containerRef.current)) return;
      scrollPositions.set(scrollKey, { x: event.x, y: event.y });
    } else if (event.type === "scroll-restored") {
      if (event.requestId !== pendingRestoreId.current || !isShown(containerRef.current)) return;
      pendingRestoreId.current = null;
      scrollPositions.set(scrollKey, { x: event.x, y: event.y });
      setFrameVisible(frameRef.current, true);
    } else if (event.type === "ready") {
      readyRef.current = true;
      restoreScroll();
      if (open && query) {
        postToFrame(frameRef.current, {
          type: "search",
          query,
          index: result?.current,
          reveal: !scrollPositions.has(scrollKey),
        });
      }
    }
  });

  useFindShortcut(containerRef, openFind);
  useWebEscape(containerRef, () => {
    if (!open || !isShown(containerRef.current)) return false;
    closeFind();
    return true;
  });

  useShownChange(containerRef, (shown) => {
    if (shown) {
      restoreScroll();
    } else {
      pendingRestoreId.current = null;
      setFrameVisible(frameRef.current, false);
    }
  });

  return (
    <View ref={containerRef} style={{ flex: 1, minHeight: 0, backgroundColor: theme.colors.surface0 }}>
      {text.status === "error" ? (
        <ErrorText theme={theme} message={text.error.message} />
      ) : srcDoc === null ? (
        <Loading />
      ) : (
        <HtmlFrame html={srcDoc} frameRef={frameRef} title={file.name} />
      )}
      {open ? (
        <FindBar
          theme={theme}
          inputRef={inputRef}
          query={query}
          result={result}
          onChangeQuery={changeQuery}
          onStep={step}
          onClose={closeFind}
        />
      ) : null}
    </View>
  );
}

function NativePanel({ file, theme }: { file: PluginFile; theme: PluginFilePanelProps["theme"] }) {
  const url = useFileUrl(file);
  if (url.status === "loading") return <Loading />;
  if (url.status === "error") return <ErrorText theme={theme} message={url.error.message} />;
  return <DocumentFrame url={url.url} />;
}

function ErrorText({ theme, message }: { theme: PluginFilePanelProps["theme"]; message: string }) {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: SPACE.lg, backgroundColor: theme.colors.surface0 }}>
      <Text style={{ color: theme.colors.statusDanger, fontSize: 13, textAlign: "center" }}>{message}</Text>
    </View>
  );
}
