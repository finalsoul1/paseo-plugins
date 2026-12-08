import { defineRpc, type RpcOutput } from "@getpaseo/plugin";
import { z } from "zod";

export const deviceStatusRpc = defineRpc({
  name: "device-badges.status",
  input: z.object({}),
  output: z.object({
    // 워크스페이스별 판정(resolveSimulator)은 클라이언트가 행마다 한다. 꺼진 기기도 보내야 패널과 같은 기기를 고른다.
    simulators: z.array(
      z.object({
        udid: z.string(),
        name: z.string(),
        state: z.string(),
        // 켜진 기기만 읽는다. null: 꺼졌거나, 설정에 키가 없거나, 값을 읽지 못함
        port: z.number().nullable(),
        localDev: z.boolean().nullable(),
        listening: z.boolean(),
      }),
    ),
    // null: 공통 설정이나 배지 설정이 없어 시뮬레이터 배지를 표시하지 않는다.
    simulatorMapping: z.object({ namePrefix: z.string(), map: z.record(z.string(), z.string()) }).nullable(),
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
