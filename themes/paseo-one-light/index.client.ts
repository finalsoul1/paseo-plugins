import type { PluginClientContext } from "@getpaseo/plugin/client";

// Values come from Zed's assets/themes/one/one.json (One Light).
// Paseo expands these keys into a larger token set, so the comments below
// record which derived token forced a value away from the obvious source color.
export default function contribute(client: PluginClientContext) {
  client.addTheme({
    id: "one-light",
    name: "One Light",
    appearance: "light",
    colors: {
      background: "#FAFAFA",
      foreground: "#242529",
      // Zed uses #EBEBEC for both panels and popovers, but raised also fills
      // hovered rows, so it has to differ from control to stay visible
      raised: "#F2F2F3",
      // surfaceSidebar in light themes, so this carries panel.background
      control: "#EBEBEC",
      border: "#C9C9CA",
      mutedForeground: "#58585A",
      accent: "#5C78E2",
      // editor.invisible: ring also fills terminalBrightBlack
      ring: "#B4B4BB",
      // ghost_element.hover and ghost_element.selected
      sidebarHover: "#DFDFE0",
      sidebarSelected: "#CACACA",
      // element.hover and element.active
      surface3: "#DFDFE0",
      surface4: "#CACACA",
      // text.placeholder
      foregroundExtraMuted: "#7E8086",
    },
  });
  return () => {};
}
