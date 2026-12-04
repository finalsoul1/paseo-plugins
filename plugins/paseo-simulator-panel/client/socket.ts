import { useCallback, useEffect, useRef, useState } from "react";
import { USAGE_LEFT_GUI, USAGE_V } from "./keyboard";
import { EDGE_BOTTOM, encodeMessage, HOME_INDICATOR_TOP, WS_BUTTON, WS_KEY, WS_TOUCH, type TouchPhase } from "./protocol";

const RECONNECT_MS = 1_000;

export function useSimulatorSocket(url: string) {
  const socketRef = useRef<WebSocket | null>(null);
  const edgeRef = useRef(0);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    let disposed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const open = () => {
      const socket = new WebSocket(url);
      socketRef.current = socket;
      socket.onopen = () => setConnected(true);
      socket.onclose = () => {
        setConnected(false);
        if (socketRef.current === socket) socketRef.current = null;
        // serve-sim 이 끝나면 서버가 상태를 바꿔 이 훅이 내려간다. 그 전에 끊긴 경우만 다시 붙는다.
        if (!disposed) timer = setTimeout(open, RECONNECT_MS);
      };
    };
    open();
    return () => {
      disposed = true;
      clearTimeout(timer);
      socketRef.current?.close();
      socketRef.current = null;
    };
  }, [url]);

  const send = useCallback((tag: number, body: unknown) => {
    const socket = socketRef.current;
    if (socket?.readyState === WebSocket.OPEN) socket.send(encodeMessage(tag, body));
  }, []);

  const sendTouch = useCallback(
    (phase: TouchPhase, x: number, y: number) => {
      // serve-sim 의 홈 스와이프(HIDInjector.sendSwipeHome)처럼 begin 부터 end 까지 같은 edge 를 싣는다.
      if (phase === "begin") edgeRef.current = y >= HOME_INDICATOR_TOP ? EDGE_BOTTOM : 0;
      send(WS_TOUCH, { type: phase, x, y, ...(edgeRef.current ? { edge: edgeRef.current } : {}) });
    },
    [send],
  );

  const pressButton = useCallback((button: "home") => send(WS_BUTTON, { button }), [send]);

  const sendKey = useCallback((type: "down" | "up", usage: number) => send(WS_KEY, { type, usage }), [send]);

  const pressPaste = useCallback(() => {
    send(WS_KEY, { type: "down", usage: USAGE_LEFT_GUI });
    send(WS_KEY, { type: "down", usage: USAGE_V });
    send(WS_KEY, { type: "up", usage: USAGE_V });
    send(WS_KEY, { type: "up", usage: USAGE_LEFT_GUI });
  }, [send]);

  return { connected, sendTouch, pressButton, sendKey, pressPaste };
}
