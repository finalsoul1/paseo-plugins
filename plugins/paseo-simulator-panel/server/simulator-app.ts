import { execCommand } from "@getpaseo/plugin/server";

// NSRunningApplication.hide 는 손쉬운 사용 권한 없이 다른 앱을 숨길 수 있다(System Events 는 권한이 필요하다).
const HIDE_SCRIPT = [
  "ObjC.import('AppKit');",
  "const apps = $.NSRunningApplication.runningApplicationsWithBundleIdentifier('com.apple.iphonesimulator');",
  "for (let i = 0; i < apps.count; i++) apps.objectAtIndex(i).hide;",
].join(" ");

// Devices 플러그인은 serve-sim 캡처에 Simulator.app 이 필요하다고 보고 창 없이 띄워 둔다. 직접 확인하지는 않았지만 같은 처리를 한다.
export async function prepareSimulatorApp(hide: boolean): Promise<void> {
  await execCommand("open", ["-g", "-j", "-a", "Simulator"], { timeout: 10_000 }).catch(() => undefined);
  if (!hide) return;
  await execCommand("osascript", ["-l", "JavaScript", "-e", HIDE_SCRIPT], { timeout: 10_000 }).catch((error) =>
    console.error(`[simulator-panel] Simulator.app 숨기기 실패: ${String(error)}`),
  );
}
