import { spawnProcess } from "@getpaseo/plugin/server";
import { listSimulators } from "paseo-sim-mapping/server";

export async function isBooted(udid: string): Promise<boolean> {
  return (await listSimulators({ bootedOnly: true })).some((device) => device.udid === udid && device.state === "Booted");
}

const PBCOPY_TIMEOUT_MS = 10_000;

export function copyToPasteboard(udid: string, text: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawnProcess("xcrun", ["simctl", "pbcopy", udid], { stdio: ["pipe", "ignore", "pipe"] });
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error("simctl pbcopy 가 응답하지 않는다"));
    }, PBCOPY_TIMEOUT_MS);
    child.stderr?.on("data", (chunk: Buffer) => (stderr += chunk.toString()));
    // simctl 이 stdin 을 다 읽기 전에 끝나면 EPIPE 가 난다. 리스너가 없으면 플러그인 서버가 죽는다.
    child.stdin?.on("error", () => undefined);
    child.once("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.once("exit", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(stderr.trim() || `simctl pbcopy 종료 코드 ${code}`));
    });
    child.stdin?.end(text);
  });
}
