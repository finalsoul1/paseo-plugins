import type { PluginClientContext } from "@getpaseo/plugin/client";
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
  return () => removers.forEach((remove) => remove());
}
