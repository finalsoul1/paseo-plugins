import type { PanelStatus } from "../shared/panel";
import { legacyName, resolveSimulator, type SimulatorWorkspace } from "paseo-sim-mapping/shared";
import { listSimulators, loadSimMappingConfig, loadSimulatorMap, SIM_MAPPING_CONFIG_PATH } from "paseo-sim-mapping/server";
import { loadPanelConfig } from "./config";
import type { SessionManager } from "./sessions";
import { prepareSimulatorApp } from "./simulator-app";
import { sleep } from "./sleep";

// 꺼진 시뮬레이터를 켜면 패널이 따라오도록 다시 확인하는 간격
const POLL_MS = 3_000;
// serve-sim 이 시작에 실패하거나 곧바로 죽으면 node 를 계속 띄우지 않도록 간격을 늘린다.
const MAX_RETRY_MS = 60_000;
const HEALTHY_STREAM_MS = 30_000;

function untilAborted(signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => (signal.aborted ? resolve() : signal.addEventListener("abort", () => resolve(), { once: true })));
}

export async function watchSimulator(
  sessions: SessionManager,
  workspace: SimulatorWorkspace,
  push: (status: PanelStatus) => Promise<void>,
  signal: AbortSignal,
): Promise<void> {
  let last = "";
  const send = async (status: PanelStatus) => {
    const key = JSON.stringify(status);
    if (key === last || signal.aborted) return;
    last = key;
    await push(status);
  };

  let failures = 0;
  while (!signal.aborted) {
    const config = await loadSimMappingConfig("simulator-panel");
    if (!config) {
      await send({ state: "no-config", configPath: SIM_MAPPING_CONFIG_PATH });
      await sleep(POLL_MS, signal);
      continue;
    }
    let name = legacyName(workspace, config.namePrefix);
    try {
      const map = await loadSimulatorMap(config, "simulator-panel");
      const simulator = resolveSimulator(workspace, await listSimulators(), map, config.namePrefix);
      name = simulator?.name ?? name;
      if (!simulator) {
        await send({ state: "not-found", name });
      } else if (simulator.state !== "Booted") {
        await send({ state: "not-booted", name: simulator.name, simctlState: simulator.state });
      } else {
        await send({ state: "starting", name: simulator.name });
        await prepareSimulatorApp((await loadPanelConfig()).hideSimulatorApp === true);
        const lease = await sessions.acquire(simulator.udid);
        const startedAt = Date.now();
        try {
          await send({ state: "streaming", name: simulator.name, udid: simulator.udid, streamUrl: lease.streamUrl, avccUrl: lease.avccUrl, wsUrl: lease.wsUrl });
          await Promise.race([lease.ended, untilAborted(signal)]);
        } finally {
          lease.release();
        }
        failures = Date.now() - startedAt < HEALTHY_STREAM_MS ? failures + 1 : 0;
      }
    } catch (error) {
      failures += 1;
      console.error(`[simulator-panel] ${name}: ${String(error)}`);
      await send({ state: "error", name, message: error instanceof Error ? error.message : String(error) });
    }
    await sleep(failures === 0 ? POLL_MS : Math.min(POLL_MS * 2 ** failures, MAX_RETRY_MS), signal);
  }
}
