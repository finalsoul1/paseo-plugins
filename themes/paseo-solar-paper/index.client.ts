import type { PluginClientContext } from "@getpaseo/plugin/client";

// Solarized Light with the cream backgrounds faded toward white, and text, borders,
// and rings each moved one Solarized step darker so they stand out more against
// the paler surfaces. Accent keeps the solarized-light plugin's value.
export default function contribute(client: PluginClientContext) {
  client.addTheme({
    id: "solar-paper",
    name: "Solar Paper",
    appearance: "light",
    colors: {
      // base3, 50% toward white
      background: "#FEFAF1",
      foreground: "#073642",
      // midpoint of background and control; raised also fills hovered rows,
      // so it has to differ from control
      raised: "#FAF6EC",
      // base2, 40% toward white: less than background so the sidebar still separates
      control: "#F5F1E6",
      // base2 mixed 50% toward base1: darker than solarized-light's border for
      // visible lines
      border: "#C1C4BB",
      // base01: keeps 4.5:1 on control, where base00 drops below it
      mutedForeground: "#586E75",
      accent: "#268BD2",
      // base0, one Solarized step darker than solarized-light's base1
      ring: "#839496",
      // base0: base1 leaves tertiary text near 2.5:1 on these surfaces
      foregroundExtraMuted: "#839496",
    },
  });
  return () => {};
}
