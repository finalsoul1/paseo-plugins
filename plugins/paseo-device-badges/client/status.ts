import { useRpc } from "@getpaseo/plugin/client";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { deviceStatusRpc } from "../shared/status";

const REFRESH_MS = 5_000;
// 이보다 오래된 adb 사용 기록은 지금 테스트 중이라고 보지 않는다.
export const RECENT_USE_MS = 30 * 60_000;

export function useDeviceStatus() {
  const readStatus = useRpc(deviceStatusRpc);
  const query = useQuery({
    queryKey: ["device-badges", "status"],
    queryFn: () => readStatus({}),
    refetchInterval: REFRESH_MS,
    staleTime: REFRESH_MS,
  });
  // 실패해도 TanStack Query 는 마지막 data 를 남기므로, 옛 배지가 그대로 보이지 않게 숨긴다.
  return query.isError ? undefined : query.data;
}

// 상태 응답은 내용이 같으면 다시 그리지 않으므로, 「n분 전」 표시는 따로 갱신한다.
export function useNow(intervalMs = 30_000) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}

export function trimSlash(path: string) {
  return path.replace(/\/+$/, "");
}

export function contains(directory: string, path: string) {
  return path === directory || path.startsWith(`${directory}/`);
}

// 기록에 workspaceId 가 있으면 그것으로만 비교한다. local 워크스페이스는 여러 개가 같은 폴더를 쓴다.
export function usedBy(lastUse: { cwd: string; workspaceId?: string }, workspaceId: string, directory: string | null) {
  if (lastUse.workspaceId) return lastUse.workspaceId === workspaceId;
  // 훅이 세션의 프로젝트 폴더(= 워크스페이스 폴더)를 남기므로, 하위 경로가 아니라 같은 경로만 본다.
  return directory !== null && trimSlash(lastUse.cwd) === directory;
}

export function relativeTime(at: number, now: number) {
  const minutes = Math.floor((now - at) / 60_000);
  if (minutes < 1) return "방금";
  if (minutes < 60) return `${minutes}분 전`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)}시간 전`;
  return `${Math.floor(minutes / (24 * 60))}일 전`;
}
