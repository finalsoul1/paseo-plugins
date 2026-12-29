import { type PluginComposerPillItemProps, usePaseo } from "@getpaseo/plugin/client";
import { ComposerPill } from "@getpaseo/plugin/client/ui";
import { requestWrapUp } from "./wrap-up";

export function WrapUpPill({ agentId }: PluginComposerPillItemProps) {
  const paseo = usePaseo();
  return (
    <ComposerPill
      icon="Archive"
      label="마무리"
      title="놓친 일이 없으면 워크스페이스 보관"
      onPress={() => requestWrapUp(paseo, agentId)}
    />
  );
}
