import type { PluginClientContext } from "@getpaseo/plugin/client";

// Gruvbox Light with background saturation halved (HSL, lightness kept), so the
// surfaces read as warm paper instead of yellow. Text, accent, and ring keep the
// gruvbox-light plugin's values.
export default function contribute(client: PluginClientContext) {
  client.addTheme({
    id: "gruvbox-paper",
    name: "Gruvbox Paper",
    appearance: "light",
    colors: {
      // light0_hard rather than light0: the hard background is already the least yellow
      background: "#F1EFDF",
      foreground: "#3C3836",
      // light0; raised also fills hovered rows, so it has to differ from control
      raised: "#EEE9D4",
      // light0_soft: surfaceSidebar in light themes
      control: "#E4DECA",
      // light2, halved like the surfaces above
      border: "#C8C0AE",
      mutedForeground: "#7C6F64",
      accent: "#076678",
      ring: "#928374",
      // light2 and light3 as in gruvbox-light, halved like the surfaces above
      sidebarHover: "#C8C0AE",
      sidebarSelected: "#B3AB9E",
      // light1 and light2, one step lighter than gruvbox-light: light2 makes the
      // user message bubble too heavy on these paler surfaces
      surface3: "#DDD5C0",
      surface4: "#C8C0AE",
      foregroundExtraMuted: "#928374",
    },
  });
  return () => {};
}
