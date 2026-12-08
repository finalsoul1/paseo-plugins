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
        // null: 설정에 키가 없거나 값을 읽지 못함
        localDev: z.boolean().nullable(),
        listening: z.boolean(),
      }),
    ),
    adbDevices: z.array(
      z.object({
        serial: z.string(),
        model: z.string().nullable(),
        reverses: z.array(z.object({ devicePort: z.number(), macPort: z.number() })),
        // workspaceId 는 옛 기록에는 없다.
        lastUse: z.object({ cwd: z.string(), at: z.number(), workspaceId: z.string().optional() }).nullable(),
      }),
    ),
    // adb reverse 의 Mac 포트를 LISTEN 중인 프로세스의 cwd
    listeners: z.array(z.object({ macPort: z.number(), cwd: z.string() })),
  }),
});

export type DeviceStatus = RpcOutput<typeof deviceStatusRpc>;
export type AdbDevice = DeviceStatus["adbDevices"][number];
