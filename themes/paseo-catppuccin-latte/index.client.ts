import type { PluginClientContext } from "@getpaseo/plugin/client";

// Values come from catppuccin/palette palette.json (Latte).
// Paseo expands these keys into a larger token set, so the comments below
// record which derived token decided between neighboring palette colors.
export default function contribute(client: PluginClientContext) {
  client.addTheme({
    id: "catppuccin-latte",
    name: "Catppuccin Latte",
    appearance: "light",
    colors: {
      background: "#EFF1F5",
      foreground: "#4C4F69",
      // mantle; raised also fills hovered rows, so it has to differ from control
      raised: "#E6E9EF",
      // crust: surfaceSidebar in light themes
      control: "#DCE0E8",
      // surface1
      border: "#BCC0CC",
      mutedForeground: "#6C6F85",
      accent: "#8839EF",
      // overlay0: ring also fills terminalBrightBlack
      ring: "#9CA0B0",
      // surface0 and surface1, the next surface steps after crust
      sidebarHover: "#CCD0DA",
      sidebarSelected: "#BCC0CC",
      surface3: "#CCD0DA",
      surface4: "#BCC0CC",
      // overlay1, the style guide's color for subtle text
      foregroundExtraMuted: "#8C8FA1",
    },
  });
  return () => {};
}
