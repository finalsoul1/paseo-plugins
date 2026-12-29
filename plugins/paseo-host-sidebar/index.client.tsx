import type { PluginClientContext } from "@getpaseo/plugin/client";
import { HostSidebar } from "./client/sidebar";

export default function contribute(client: PluginClientContext) {
  return client.addSidebarView({
    id: "hosts",
    title: "호스트별 보기",
    Component: HostSidebar,
  });
}
