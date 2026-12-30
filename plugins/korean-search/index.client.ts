import type { PluginClientContext } from "@getpaseo/plugin/client";
import { Platform } from "react-native";
import { searchWhileComposingHangul } from "./client/composition";
import { addHangulSearch } from "./client/search";

export default function contribute(_client: PluginClientContext) {
  if (Platform.OS !== "web") return () => {};
  const stopSearchingWhileComposing = searchWhileComposingHangul();
  const removeHangulSearch = addHangulSearch();
  return () => {
    stopSearchingWhileComposing();
    removeHangulSearch();
  };
}
