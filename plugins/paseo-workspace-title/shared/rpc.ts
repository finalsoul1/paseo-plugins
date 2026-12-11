import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

export const refreshTitleRpc = defineRpc({
  name: "workspace-title.refresh",
  input: z.object({ workspaceId: z.string() }),
  // null: 대화가 없거나 제목을 만들지 못해 바꾸지 않았다.
  output: z.object({ title: z.string().nullable() }),
});
