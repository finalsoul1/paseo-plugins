import type { PluginServerContext } from "@getpaseo/plugin/server";
import { readDeviceStatus } from "./server/devices";
import { loadSimulatorConfig } from "./server/config";
import { deviceStatusRpc, type DeviceStatus } from "./shared/status";

// 사이드바의 배지마다 TanStack Query observer 가 따로 refetch 하므로, 진행 중인 조회와
// 끝난 지 이 시간이 안 된 결과는 같이 쓴다.
const SHARE_MS = 2_000;

export default function contribute(server: PluginServerContext) {
  const configPromise = loadSimulatorConfig();
  let inFlight: Promise<DeviceStatus> | null = null;
  let last: { at: number; status: DeviceStatus } | null = null;

  server.handle(deviceStatusRpc, async () => {
    if (last && Date.now() - last.at < SHARE_MS) return last.status;
    inFlight ??= configPromise
      .then(readDeviceStatus)
      .then((status) => {
        last = { at: Date.now(), status };
        return status;
      })
      .finally(() => {
        inFlight = null;
      });
    return inFlight;
  });
  return () => {};
}
