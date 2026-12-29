import type { PluginClientContext } from "@getpaseo/plugin/client";
import { ArchiveAsIsPill, WrapUpPill } from "./client/archive-pills";
import { requestArchiveAsIs, requestWrapUp } from "./client/archive-requests";

export default function contribute(client: PluginClientContext) {
  client.addAction({
    id: "wrap-up",
    title: "마무리하고 보관",
    icon: "ListChecks",
    context: "agent",
    run: ({ paseo, agent }) => requestWrapUp(paseo, agent.id),
  });
  client.addAction({
    id: "archive-as-is",
    title: "그대로 보관",
    icon: "Archive",
    context: "agent",
    run: ({ paseo, agent }) => requestArchiveAsIs(paseo, agent.id),
  });
  // ⌘⇧⌫ 는 확인 없이 바로 보관하는 Paseo 기본 단축키라, 잘못 누르지 않게 비슷한 조합을 피했다.
  client.addKeybinding({ action: "wrap-up", combo: "Mod+Alt+A" });
  client.addCommandCenterItem({
    id: "wrap-up",
    action: "wrap-up",
    keywords: ["archive", "wrap up", "아카이빙", "아카이브", "마무리", "보관"],
  });
  client.addCommandCenterItem({
    id: "archive-as-is",
    action: "archive-as-is",
    keywords: ["archive", "아카이빙", "아카이브", "보관"],
  });
  client.addComposerPillItem({ id: "wrap-up", title: "마무리하고 보관", Component: WrapUpPill });
  client.addComposerPillItem({ id: "archive-as-is", title: "그대로 보관", Component: ArchiveAsIsPill });
  return () => {};
}
