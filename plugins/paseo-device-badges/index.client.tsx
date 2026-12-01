import type { PluginClientContext } from "@getpaseo/plugin/client";
import { AdbBadge, SimulatorBadge } from "./client/badges";

export default function contribute(client: PluginClientContext) {
  const removers = [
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
