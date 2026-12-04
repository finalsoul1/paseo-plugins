import type { PluginTheme } from "@getpaseo/plugin";
import { type PluginWorkspacePanelProps, useSubscription, useWorkspace } from "@getpaseo/plugin/client";
import { Button, LoadingText, SPACE } from "paseo-ui-kit";
import { useRef, useState, type ReactNode } from "react";
import { Platform, Text, View } from "react-native";
import { type PanelStatus, watchSimulator } from "../shared/panel";
import { useSimulatorSocket } from "./socket";
import { StreamImage, useShown } from "./web";

export function SimulatorPanel({ theme, workspaceId }: PluginWorkspacePanelProps) {
  const directory = useWorkspace(workspaceId, (workspace) => workspace.directory);
  const root = useRef<View>(null);
  const shown = useShown(root);
  if (Platform.OS !== "web") {
    return <Message theme={theme} text="시뮬레이터 화면은 Mac 데스크톱 앱에서만 볼 수 있습니다." />;
  }
  return (
    <View ref={root} style={{ flex: 1, backgroundColor: theme.colors.surface0 }}>
      {!directory ? (
        <Message theme={theme} text="워크스페이스 정보를 불러오는 중입니다." />
      ) : shown ? (
        <SimulatorStatus theme={theme} directory={directory} />
      ) : null}
    </View>
  );
}

function SimulatorStatus({ theme, directory }: { theme: PluginTheme; directory: string }) {
  const [status, setStatus] = useState<PanelStatus | null>(null);
  const subscription = useSubscription(watchSimulator, { directory }, setStatus);

  if (subscription.status === "error") return <Message theme={theme} text={`플러그인 서버에 연결하지 못했습니다: ${subscription.error.message}`} />;
  if (!status) return <Centered theme={theme}><LoadingText theme={theme} label="시뮬레이터를 찾는 중" /></Centered>;
  switch (status.state) {
    case "no-config":
      return <Message theme={theme} text={`설정 파일이 없습니다: ${status.configPath}`} />;
    case "not-found":
      return <Message theme={theme} text={`이 워크스페이스의 시뮬레이터(${status.name})가 없습니다.`} />;
    case "not-booted":
      return <Message theme={theme} text={`${status.name} 시뮬레이터가 꺼져 있습니다(${status.simctlState}). 켜면 바로 보여 줍니다.`} />;
    case "starting":
      return <Centered theme={theme}><LoadingText theme={theme} label={`${status.name} 화면을 준비하는 중`} /></Centered>;
    case "error":
      return <Message theme={theme} text={`화면을 받아 오지 못했습니다: ${status.message}`} />;
    case "streaming":
      return <SimulatorScreen theme={theme} name={status.name} streamUrl={status.streamUrl} wsUrl={status.wsUrl} />;
  }
}

function SimulatorScreen({ theme, name, streamUrl, wsUrl }: { theme: PluginTheme; name: string; streamUrl: string; wsUrl: string }) {
  const { connected, sendTouch, pressButton } = useSimulatorSocket(wsUrl);

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.surface0 }}>
      <View style={{ flex: 1, minHeight: 0, margin: SPACE.sm }}>
        <StreamImage src={streamUrl} onTouch={sendTouch} />
      </View>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: SPACE.sm,
          paddingHorizontal: SPACE.sm,
          paddingVertical: SPACE.xs,
          borderTopWidth: 1,
          borderTopColor: theme.colors.border,
        }}
      >
        <Text numberOfLines={1} style={{ flex: 1, color: theme.colors.foregroundMuted, fontSize: 12 }}>
          {connected ? name : `${name} · 입력 연결 중`}
        </Text>
        <Button theme={theme} icon="House" accessibilityLabel="홈" onPress={() => pressButton("home")} variant="tertiary" disabled={!connected} />
      </View>
    </View>
  );
}

function Centered({ theme, children }: { theme: PluginTheme; children: ReactNode }) {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: SPACE.lg, backgroundColor: theme.colors.surface0 }}>
      {children}
    </View>
  );
}

function Message({ theme, text }: { theme: PluginTheme; text: string }) {
  return (
    <Centered theme={theme}>
      <Text style={{ color: theme.colors.foregroundMuted, fontSize: 12, textAlign: "center" }}>{text}</Text>
    </Centered>
  );
}
