import { defineRpc, defineSubscription } from "@getpaseo/plugin";
import { z } from "zod";

export const autoOpenTargets = defineSubscription({
  name: "simulator-panel.auto-open-targets",
  input: z.object({}),
  event: z.object({ workspaceIds: z.array(z.string()) }),
});

export const markAutoOpened = defineRpc({
  name: "simulator-panel.mark-auto-opened",
  input: z.object({ workspaceId: z.string() }),
  output: z.object({}),
});
