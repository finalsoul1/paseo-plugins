import { defineRpc, defineSubscription } from "@getpaseo/plugin";
import { z } from "zod";

export const panelStatusSchema = z.discriminatedUnion("state", [
  z.object({ state: z.literal("no-config"), configPath: z.string() }),
  // name: 찾으려던 이름. 매핑으로만 찾는 워크스페이스는 null 이다.
  z.object({ state: z.literal("not-found"), name: z.string().nullable() }),
  // simctl 의 Shutdown, Booting, Shutting Down 같은 값을 그대로 넘긴다.
  z.object({ state: z.literal("not-booted"), name: z.string(), simctlState: z.string() }),
  z.object({ state: z.literal("starting"), name: z.string() }),
  z.object({ state: z.literal("streaming"), name: z.string(), udid: z.string(), streamUrl: z.string(), avccUrl: z.string(), wsUrl: z.string() }),
  z.object({ state: z.literal("error"), name: z.string().nullable(), message: z.string() }),
]);

export type PanelStatus = z.infer<typeof panelStatusSchema>;

const watchInputSchema = z.object({
  id: z.string(),
  kind: z.string(),
  directory: z.string(),
});

export type WatchInput = z.infer<typeof watchInputSchema>;

export const watchSimulator = defineSubscription({
  name: "simulator-panel.watch",
  input: watchInputSchema,
  event: panelStatusSchema,
});

export const copyToSimulator = defineRpc({
  name: "simulator-panel.pbcopy",
  input: z.object({ udid: z.string(), text: z.string() }),
  output: z.object({}),
});
