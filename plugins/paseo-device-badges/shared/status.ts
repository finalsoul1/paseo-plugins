import { defineRpc, type RpcOutput } from "@getpaseo/plugin";
import { z } from "zod";

export const deviceStatusRpc = defineRpc({
  name: "device-badges.status",
  input: z.object({}),
  output: z.object({
    simulators: z.array(
      z.object({
        worktreeName: z.string(),
        port: z.number().nullable(),
        listening: z.boolean(),
      }),
    ),
    adbReverses: z.array(
      z.object({
        macPort: z.number(),
        listenerCwd: z.string(),
      }),
    ),
  }),
});

export type DeviceStatus = RpcOutput<typeof deviceStatusRpc>;
