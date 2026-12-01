import type { PluginClientContext } from "@getpaseo/plugin/client";
import { AdbBadge, SimulatorBadge } from "./client/badges";
import { DevicesSidebarItem } from "./client/devices-sidebar";

export default function contribute(client: PluginClientContext) {
  const removers = [
    client.addSidebarHeaderItem({
      id: "adb-devices",
      title: "안드로이드 기기",
      Component: DevicesSidebarItem,
    }),
    client.addWorkspaceRowBadgeItem({
      id: "simulator",
      title: "iOS 시뮬레이터",
      icon: "Smartphone",
      Component: SimulatorBadge,
    }),
    client.addWorkspaceRowBadgeItem({
      id: "adb",
      title: "안드로이드 기기",
      icon: "Usb",
      Component: AdbBadge,
    }),
  ];
  return () => removers.forEach((remove) => remove());
}
