import type { PluginClientContext } from "@getpaseo/plugin/client";
import { requestWrapUp } from "./client/wrap-up";
import { WrapUpPill } from "./client/wrap-up-pill";

export default function contribute(client: PluginClientContext) {
  client.addAction({
    id: "wrap-up",
    title: "마무리하고 보관",
    icon: "Archive",
    context: "agent",
    run: ({ paseo, agent }) => requestWrapUp(paseo, agent.id),
  });
  // ⌘⇧⌫ 는 확인 없이 바로 보관하는 Paseo 기본 단축키라, 잘못 누르지 않게 비슷한 조합을 피했다.
  client.addKeybinding({ action: "wrap-up", combo: "Mod+Alt+A" });
  client.addCommandCenterItem({
    id: "wrap-up",
    action: "wrap-up",
    keywords: ["archive", "wrap up", "아카이빙", "아카이브", "마무리", "보관"],
  });
  client.addComposerPillItem({ id: "wrap-up", title: "마무리하고 보관", Component: WrapUpPill });
  return () => {};
}
