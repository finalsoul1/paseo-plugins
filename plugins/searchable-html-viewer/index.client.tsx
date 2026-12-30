import type { PluginClientContext } from "@getpaseo/plugin/client";
import { messages } from "./client/messages";
import { HtmlPanel } from "./client/panel";

export default function contribute(client: PluginClientContext) {
  const removePanel = client.addFilePanel({
    id: "html",
    title: messages.message("panelTitle"),
    icon: "FileCode",
    files: { extensions: ["html", "htm"] },
    Component: HtmlPanel,
  });
  return () => removePanel();
}
