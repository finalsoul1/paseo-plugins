export interface Simulator {
  udid: string;
  name: string;
  state: string;
}

export interface SimulatorWorkspace {
  id: string;
  // Paseo 의 workspace kind. 판정에는 "directory" 인지만 본다.
  kind: string;
  directory: string;
}

// 워크스페이스 id -> UDID
export type SimulatorMap = Readonly<Record<string, string>>;

export function folderName(directory: string): string {
  return directory.replace(/\/+$/, "").split("/").pop() ?? "";
}

// 매핑을 기록하기 전에 만든 clone 을 찾는 이름. directory 워크스페이스는 여러 개가 같은 폴더를 써서 이름으로 찾지 않는다.
export function legacyName(workspace: SimulatorWorkspace, namePrefix: string): string | null {
  return workspace.kind === "directory" ? null : `${namePrefix}${folderName(workspace.directory)}`;
}

export function resolveSimulator<Device extends Simulator>(
  workspace: SimulatorWorkspace,
  devices: readonly Device[],
  map: SimulatorMap,
  namePrefix: string,
): Device | null {
  const udid = map[workspace.id];
  const mapped = udid ? devices.find((device) => device.udid === udid) : undefined;
  if (mapped) return mapped;
  const name = legacyName(workspace, namePrefix);
  if (name === null) return null;
  const matches = devices.filter((device) => device.name === name);
  // 같은 이름이 런타임마다 있을 수 있다. 켜진 것을 고른다.
  return matches.find((device) => device.state === "Booted") ?? matches[0] ?? null;
}
