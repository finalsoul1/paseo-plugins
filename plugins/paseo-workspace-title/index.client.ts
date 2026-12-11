import type { PluginClientContext } from "@getpaseo/plugin/client";
import { refreshTitleRpc } from "./shared/rpc";

export default function contribute(client: PluginClientContext) {
  return client.addCommandCenterItem({
    id: "refresh-title",
    title: "워크스페이스 제목 갱신",
    icon: "RefreshCw",
    keywords: ["workspace", "title", "rename", "워크스페이스", "제목", "이름"],
    context: "workspace",
    onSelect: async ({ rpc, workspace }) => {
      await rpc(refreshTitleRpc, { workspaceId: workspace.id });
    },
  });
}
