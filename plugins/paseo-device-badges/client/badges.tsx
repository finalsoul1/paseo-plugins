import {
  type PluginWorkspaceRowBadgeItemProps,
  useRpc,
  useWorkspace,
  useWorkspaces,
} from "@getpaseo/plugin/client";
import type { PluginWorkspaceSnapshot } from "@getpaseo/plugin";
import { WorkspaceRowBadge } from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { deviceStatusRpc } from "../shared/status";

const REFRESH_MS = 5_000;

function useDeviceStatus() {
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

function trimSlash(path: string) {
  return path.replace(/\/+$/, "");
}

function contains(directory: string, path: string) {
  return path === directory || path.startsWith(`${directory}/`);
}

// directory 종류는 프로젝트 폴더를 모아 둔 상위 폴더인 경우가 많아, 그 아래 모든 dev 서버를 가져가지 않게 뺀다.
function isCheckout(workspace: Pick<PluginWorkspaceSnapshot, "kind">) {
  return workspace.kind !== "directory";
}

export function SimulatorBadge({ workspaceId }: PluginWorkspaceRowBadgeItemProps) {
  const status = useDeviceStatus();
  const directory = useWorkspace(workspaceId, (workspace) => trimSlash(workspace.directory));
  if (!status || !directory) return null;

  const name = directory.split("/").pop();
  const simulator = status.simulators.find((item) => item.worktreeName === name);
  if (!simulator) return null;

  // 행 너비가 좁아 앞 글자만 보이므로 종류는 아이콘으로 구분하고 글자에는 포트만 둔다.
  const label = simulator.port === null ? "sim" : `:${simulator.port}`;
  const description = simulator.port === null ? "iOS 시뮬레이터" : `iOS 시뮬레이터 포트 ${simulator.port}`;
  return (
    <WorkspaceRowBadge
      icon="Smartphone"
      label={label}
      tone={simulator.listening ? "info" : "warning"}
      accessibilityLabel={simulator.listening ? description : `${description}, dev 서버 없음`}
    />
  );
}

export function AdbBadge({ workspaceId }: PluginWorkspaceRowBadgeItemProps) {
  const status = useDeviceStatus();
  const workspace = useWorkspace(
    workspaceId,
    (snapshot) => ({ directory: trimSlash(snapshot.directory), checkout: isCheckout(snapshot) }),
    (left, right) => left?.directory === right?.directory && left?.checkout === right?.checkout,
  );
  const directory = workspace?.checkout ? workspace.directory : null;
  const candidates =
    status && directory
      ? status.adbReverses.filter(({ listenerCwd }) => contains(directory, listenerCwd))
      : [];

  // 워크트리가 이 워크스페이스 폴더 안에 있으면(.claude/worktrees 등) 더 깊은 워크스페이스가 그 포트를 가져간다.
  const deeperOwners = useWorkspaces({
    where: (other) =>
      directory !== null &&
      isCheckout(other) &&
      trimSlash(other.directory) !== directory &&
      contains(directory, trimSlash(other.directory)),
    groupBy: (other) =>
      candidates
        .filter(({ listenerCwd }) => contains(trimSlash(other.directory), listenerCwd))
        .map(({ macPort }) => String(macPort)),
  });
  const claimed = new Set(deeperOwners.map((group) => group.key));

  const ports = [...new Set(candidates.map(({ macPort }) => macPort))]
    .filter((port) => !claimed.has(String(port)))
    .sort((a, b) => a - b);
  if (ports.length === 0) return null;

  return (
    <WorkspaceRowBadge
      icon="Usb"
      label={`:${ports.join(", ")}`}
      tone="info"
      accessibilityLabel={`안드로이드 기기 포트 ${ports.join(", ")}`}
    />
  );
}
