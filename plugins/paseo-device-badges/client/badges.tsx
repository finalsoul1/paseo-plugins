import type { PluginWorkspaceSnapshot } from "@getpaseo/plugin";
import { type PluginWorkspaceRowBadgeItemProps, useWorkspace, useWorkspaces } from "@getpaseo/plugin/client";
import { WorkspaceRowBadge } from "@getpaseo/plugin/client/ui";
import { contains, RECENT_USE_MS, trimSlash, usedBy, useDeviceStatus, useNow } from "./status";

// directory 종류는 프로젝트 폴더를 모아 둔 상위 폴더인 경우가 많아, 그 아래 모든 dev 서버를 가져가지 않게 뺀다.
function isCheckout(workspace: Pick<PluginWorkspaceSnapshot, "kind">) {
  return workspace.kind !== "directory";
}

export function SimulatorBadge({ workspaceId }: PluginWorkspaceRowBadgeItemProps) {
  const status = useDeviceStatus();
  // 시뮬레이터 이름은 폴더 이름에서 오므로, 같은 폴더를 공유하는 directory 워크스페이스 중 어느 것이 띄웠는지 알 수 없다.
  const directory = useWorkspace(workspaceId, (workspace) =>
    isCheckout(workspace) ? trimSlash(workspace.directory) : null,
  );
  if (!status || !directory) return null;

  const name = directory.split("/").pop();
  const simulator = status.simulators.find((item) => item.worktreeName === name);
  if (!simulator) return null;

  // 로컬 개발 모드가 꺼져 있으면 앱은 원격 서버를 보므로, 남아 있는 포트 값은 의미가 없다.
  if (simulator.localDev === false) {
    return <WorkspaceRowBadge icon="Smartphone" tone="muted" accessibilityLabel="iOS 시뮬레이터, 원격 서버" />;
  }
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
  const now = useNow();
  const workspace = useWorkspace(
    workspaceId,
    (snapshot) => ({ directory: trimSlash(snapshot.directory), checkout: isCheckout(snapshot) }),
    (left, right) => left?.directory === right?.directory && left?.checkout === right?.checkout,
  );
  const directory = workspace?.checkout ? workspace.directory : null;
  const candidates =
    status && directory ? status.listeners.filter(({ cwd }) => contains(directory, cwd)) : [];

  // 워크트리가 이 워크스페이스 폴더 안에 있으면(.claude/worktrees 등) 더 깊은 워크스페이스가 그 포트를 가져간다.
  const deeperOwners = useWorkspaces({
    where: (other) =>
      directory !== null &&
      isCheckout(other) &&
      trimSlash(other.directory) !== directory &&
      contains(directory, trimSlash(other.directory)),
    groupBy: (other) =>
      candidates
        .filter(({ cwd }) => contains(trimSlash(other.directory), cwd))
        .map(({ macPort }) => String(macPort)),
  });
  const claimed = new Set(deeperOwners.map((group) => group.key));

  const ports = [...new Set(candidates.map(({ macPort }) => macPort))]
    .filter((port) => !claimed.has(String(port)))
    .sort((a, b) => a - b);
  const recentlyUsed = (status?.adbDevices ?? []).some(
    ({ lastUse }) => lastUse && now - lastUse.at < RECENT_USE_MS && usedBy(lastUse, workspaceId, directory),
  );

  if (ports.length > 0) {
    return (
      <WorkspaceRowBadge
        icon="Usb"
        label={`:${ports.join(", ")}`}
        tone="info"
        accessibilityLabel={`안드로이드 기기 포트 ${ports.join(", ")}`}
      />
    );
  }
  if (recentlyUsed) {
    return <WorkspaceRowBadge icon="Usb" tone="info" accessibilityLabel="안드로이드 기기, 최근 사용" />;
  }
  return null;
}
