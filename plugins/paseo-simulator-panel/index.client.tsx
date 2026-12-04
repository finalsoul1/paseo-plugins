import type { PluginClientContext } from "@getpaseo/plugin/client";
import { Platform } from "react-native";
import { watchAutoOpen } from "./client/auto-open";
import { SimulatorPanel } from "./client/panel";

export default function contribute(client: PluginClientContext) {
  const removers = [
    client.addWorkspacePanel({
      id: "simulator",
      title: "시뮬레이터",
      icon: "Smartphone",
      locations: ["explorer"],
      Component: SimulatorPanel,
    }),
    client.addCommandCenterItem({
      id: "open-simulator",
      title: "시뮬레이터 패널 열기",
      icon: "Smartphone",
      context: "workspace",
      onSelect({ workspaceLayout }) {
        workspaceLayout.open({ panelId: "simulator" }, { placement: { type: "explorer" } });
      },
    }),
  ];
  // 화면은 Mac 데스크톱 앱에서만 보이므로, 폰 앱의 레이아웃에는 탭을 넣지 않는다.
  if (Platform.OS === "web") removers.push(watchAutoOpen(client));
  return () => removers.forEach((remove) => remove());
}
