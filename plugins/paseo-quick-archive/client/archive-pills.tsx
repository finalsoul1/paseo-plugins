import { type PluginComposerPillItemProps, usePaseo } from "@getpaseo/plugin/client";
import { ComposerPill } from "@getpaseo/plugin/client/ui";
import { requestArchiveAsIs, requestWrapUp } from "./archive-requests";

export function WrapUpPill({ agentId }: PluginComposerPillItemProps) {
  const paseo = usePaseo();
  return (
    <ComposerPill
      icon="ListChecks"
      label="마무리"
      title="닫으면 곤란한 일이 없으면 워크스페이스 보관"
      onPress={() => requestWrapUp(paseo, agentId)}
    />
  );
}

export function ArchiveAsIsPill({ agentId }: PluginComposerPillItemProps) {
  const paseo = usePaseo();
  return (
    <ComposerPill
      icon="Archive"
      label="그대로 보관"
      title="남은 일은 확인하지 않고 워크스페이스 보관"
      onPress={() => requestArchiveAsIs(paseo, agentId)}
    />
  );
}
