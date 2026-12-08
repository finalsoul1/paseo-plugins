import type { PluginTheme } from "@getpaseo/plugin";
import {
  type PluginPopoverProps,
  type PluginSidebarItemProps,
  useWorkspace,
  useWorkspaces,
} from "@getpaseo/plugin/client";
import { SidebarRow } from "@getpaseo/plugin/client/ui";
import { Text, View } from "react-native";
import type { AdbDevice, DeviceStatus } from "../shared/status";
import { RECENT_USE_MS, relativeTime, trimSlash, useDeviceStatus, useNow } from "./status";

// 사이드바 폭에서 한 줄에 들어가는 대략의 글자 폭. 한글은 영문 두 글자 폭으로 센다.
const LABEL_MAX_WIDTH = 34;

function charWidth(char: string) {
  return /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7af]/.test(char) ? 2 : 1;
}

function truncate(text: string, maxWidth: number) {
  const chars = Array.from(text);
  if (chars.reduce((sum, char) => sum + charWidth(char), 0) <= maxWidth) return text;
  let width = 1;
  let end = 0;
  while (end < chars.length && width + charWidth(chars[end]) <= maxWidth) width += charWidth(chars[end++]);
  return `${chars.slice(0, end).join("")}…`;
}

function useWorkspaceTitle(lastUse: AdbDevice["lastUse"]) {
  const cwd = lastUse && !lastUse.workspaceId ? trimSlash(lastUse.cwd) : null;
  // directory 종류는 여러 워크스페이스가 같은 폴더를 써서, 폴더만으로는 어느 것인지 정할 수 없다.
  const refs = useWorkspaces({
    where: (workspace) => cwd !== null && workspace.kind !== "directory" && trimSlash(workspace.directory) === cwd,
  });
  return useWorkspace(lastUse?.workspaceId ?? refs[0] ?? "", (workspace) => workspace.title ?? workspace.name);
}

function DeviceRow({ device, theme, now, onPress }: { device: AdbDevice; theme: PluginTheme; now: number; onPress: () => void }) {
  const cwd = device.lastUse ? trimSlash(device.lastUse.cwd) : null;
  const title = useWorkspaceTitle(device.lastUse);
  const owner = title ?? (cwd ? cwd.split("/").pop() : null);
  const recent = device.lastUse !== null && now - device.lastUse.at < RECENT_USE_MS;
  return (
    <SidebarRow
      id={device.serial}
      icon="Usb"
      // SidebarRow 는 긴 글자를 줄바꿈하므로, 기기 이름은 팝오버로 보내고 워크스페이스 이름만 짧게 둔다.
      label={owner ? truncate(owner, LABEL_MAX_WIDTH) : (device.model ?? device.serial)}
      onPress={onPress}
      trailing={
        device.lastUse ? (
          <Text style={{ color: recent ? theme.colors.foreground : theme.colors.foregroundMuted, fontSize: 12 }}>
            {relativeTime(device.lastUse.at, now)}
          </Text>
        ) : null
      }
    />
  );
}

function DeviceDetail({ device, status, theme, now }: { device: AdbDevice; status: DeviceStatus; theme: PluginTheme; now: number }) {
  const cwd = device.lastUse ? trimSlash(device.lastUse.cwd) : null;
  const title = useWorkspaceTitle(device.lastUse);
  const muted = { color: theme.colors.foregroundMuted, fontSize: 12 };
  const text = { color: theme.colors.foreground, fontSize: 13 };
  return (
    <View style={{ gap: 4 }}>
      <Text style={{ ...text, fontWeight: "600" }}>{device.model ?? device.serial}</Text>
      <Text style={muted}>{device.serial}</Text>
      <Text style={text}>
        {device.lastUse
          ? `최근 사용: ${title ?? cwd} · ${relativeTime(device.lastUse.at, now)}`
          : "최근 사용: 기록 없음"}
      </Text>
      {device.reverses.length === 0 ? (
        <Text style={text}>adb reverse 없음</Text>
      ) : (
        device.reverses.map(({ devicePort, macPort }) => {
          const server = status.listeners.find((listener) => listener.macPort === macPort);
          return (
            <Text key={`${devicePort}-${macPort}`} style={text}>
              {`기기 :${devicePort} → Mac :${macPort} · ${server ? server.cwd.split("/").slice(-2).join("/") : "dev 서버 없음"}`}
            </Text>
          );
        })
      )}
    </View>
  );
}

function DevicesPopover({ theme }: PluginPopoverProps) {
  const status = useDeviceStatus();
  const now = useNow();
  return (
    <View style={{ padding: 12, gap: 12, minWidth: 260 }}>
      {status && status.adbDevices.length > 0 ? (
        status.adbDevices.map((device) => (
          <DeviceDetail key={device.serial} device={device} status={status} theme={theme} now={now} />
        ))
      ) : (
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: 13 }}>연결된 안드로이드 기기가 없습니다</Text>
      )}
    </View>
  );
}

export function DevicesSidebarItem({ theme, openPopover }: PluginSidebarItemProps) {
  const status = useDeviceStatus();
  const now = useNow();
  if (!status || status.adbDevices.length === 0) return null;
  return (
    <>
      {status.adbDevices.map((device) => (
        <DeviceRow key={device.serial} device={device} theme={theme} now={now} onPress={() => openPopover(DevicesPopover)} />
      ))}
    </>
  );
}
