import type { ChildProcess } from "node:child_process";
import { access, mkdir, readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { join } from "node:path";
import { execCommand, spawnProcess } from "@getpaseo/plugin/server";
import { CACHE_DIR } from "./config";
import { isBooted } from "./simulators";

// 0.1.49 에서 동작을 확인했다. 올리면 스트림 경로·/stream.avcc 봉투(client/web.ts)·입력 프로토콜(client/protocol.ts)을 다시 확인한다.
const SERVE_SIM_VERSION = "0.1.49";
const INSTALL_DIR = join(CACHE_DIR, `serve-sim-${SERVE_SIM_VERSION}`);
const ENTRY = join(INSTALL_DIR, "node_modules", "serve-sim", "dist", "serve-sim.js");
// 플러그인 프로세스가 강제 종료되면 cleanup 이 돌지 않는다. 띄운 pid 를 적어 두었다가 다음 시작 때 정리한다.
const PID_FILE = join(CACHE_DIR, "serve-sim-pids.json");
const READY_TIMEOUT_MS = 20_000;
export const STOP_GRACE_MS = 3_000;

export interface ServeSimProcess {
  child: ChildProcess;
  port: number;
}

let installing: Promise<void> | null = null;

async function ensureInstalled(): Promise<void> {
  try {
    await access(ENTRY);
    return;
  } catch {}
  installing ??= (async () => {
    await mkdir(INSTALL_DIR, { recursive: true });
    console.log(`[simulator-panel] serve-sim@${SERVE_SIM_VERSION} 설치 중: ${INSTALL_DIR}`);
    await execCommand(
      "npm",
      ["install", "--prefix", INSTALL_DIR, "--no-audit", "--no-fund", "--omit=dev", `serve-sim@${SERVE_SIM_VERSION}`],
      { timeout: 180_000 },
    );
  })().finally(() => {
    installing = null;
  });
  await installing;
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      server.close(() => (typeof address === "object" && address ? resolve(address.port) : reject(new Error("포트를 못 받았다"))));
    });
  });
}

async function readPids(): Promise<number[]> {
  try {
    const value: unknown = JSON.parse(await readFile(PID_FILE, "utf8"));
    return Array.isArray(value) ? value.filter((pid): pid is number => Number.isInteger(pid)) : [];
  } catch {
    return [];
  }
}

let pidWrite = Promise.resolve();

function updatePids(change: (pids: number[]) => number[]): Promise<void> {
  pidWrite = pidWrite
    .then(async () => {
      await mkdir(CACHE_DIR, { recursive: true });
      await writeFile(PID_FILE, JSON.stringify(change(await readPids())));
    })
    .catch((error) => console.error(`[simulator-panel] pid 기록 실패: ${String(error)}`));
  return pidWrite;
}

function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

// pid 는 재사용될 수 있어서, 명령줄이 이 플러그인이 띄운 serve-sim 인 것만 끈다.
export async function killOrphans(): Promise<void> {
  for (const pid of await readPids()) {
    try {
      const { stdout } = await execCommand("ps", ["-o", "command=", "-p", String(pid)]);
      if (!stdout.includes(ENTRY)) continue;
      process.kill(pid, "SIGTERM");
      await new Promise((resolve) => setTimeout(resolve, STOP_GRACE_MS));
      if (isAlive(pid)) process.kill(pid, "SIGKILL");
      console.log(`[simulator-panel] 이전에 남은 serve-sim(pid ${pid})을 종료했다`);
    } catch {}
  }
  await updatePids(() => []);
}

async function waitReady(port: number, udid: string, child: ChildProcess, spawnError: () => Error | null): Promise<void> {
  const deadline = Date.now() + READY_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const error = spawnError();
    if (error) throw error;
    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error(`serve-sim 이 바로 종료됐다(${child.signalCode ?? child.exitCode})`);
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1_000);
    try {
      const response = await fetch(`http://127.0.0.1:${port}/helper/${udid}/config`, { signal: controller.signal });
      if (response.ok) return;
    } catch {
    } finally {
      clearTimeout(timer);
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("serve-sim 이 제시간에 준비되지 않았다");
}

export async function startServeSim(udid: string): Promise<ServeSimProcess> {
  await ensureInstalled();
  // serve-sim 은 대상이 꺼져 있으면 직접 부팅하고 Simulator.app 을 연다. 처음 설치처럼 오래 걸린 사이 꺼졌을 수 있어 다시 확인한다.
  if (!(await isBooted(udid))) throw new Error("시뮬레이터가 꺼졌습니다");
  const port = await freePort();
  // 플러그인 프로세스의 process.execPath(Electron 을 node 로 실행)로 띄우면 serve-sim 의 native 모듈이
  // 시뮬레이터 세션을 열지 못해 /helper 가 404 를 낸다. 설치에 쓴 npm 과 같은 PATH 의 node 로 띄운다.
  const { ELECTRON_RUN_AS_NODE: _electron, ...env } = process.env;
  const child = spawnProcess(
    "node",
    [ENTRY, udid, "--port", String(port), "--host", "127.0.0.1", "--exit-on-simulator-shutdown"],
    { stdio: ["ignore", "pipe", "pipe"], env },
  );
  let spawnError: Error | null = null;
  // error 리스너가 없으면 node 를 못 찾았을 때(ENOENT) 플러그인 서버가 통째로 죽는다.
  child.once("error", (error) => (spawnError = error));
  const pid = child.pid;
  if (pid !== undefined) {
    void updatePids((pids) => [...pids, pid]);
    child.once("exit", () => void updatePids((pids) => pids.filter((value) => value !== pid)));
  }
  child.stderr?.on("data", (chunk: Buffer) => console.error(`[serve-sim ${udid.slice(0, 8)}] ${chunk.toString().trimEnd()}`));
  child.stdout?.resume();
  try {
    await waitReady(port, udid, child, () => spawnError);
  } catch (error) {
    child.kill("SIGTERM");
    throw error;
  }
  return { child, port };
}
