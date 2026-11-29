// src/kohaku-hub-ui/uno.config.js
import { defineConfig, presetAttributify, presetIcons } from "unocss";
import { presetWind } from "@unocss/preset-wind3";

export default defineConfig({
  presets: [
    presetWind(),
    presetAttributify(),
    presetIcons({
      collections: {
        ep: () =>
          import("@iconify-json/ep/icons.json", {
            with: { type: "json" },
          }).then((i) => i.default),
        carbon: () =>
          import("@iconify-json/carbon/icons.json", {
            with: { type: "json" },
          }).then((i) => i.default),
      },
      scale: 1.2,
      warn: false,
    }),
  ],

  shortcuts: {
    btn: "px-4 py-2 rounded cursor-pointer transition-colors",
    "btn-primary": "btn bg-action text-on-action hover:opacity-90",
    "btn-secondary": "btn bg-subtle text-ink hover:bg-selected",
    card: "",
    input:
      "px-3 py-2 border border-line rounded focus:outline-none focus:border-emphasis bg-surface text-ink",
    "container-main": "",
  },

  theme: {
    colors: {
      ink: "var(--text-primary)",
      muted: "var(--text-secondary)",
      accent: "var(--accent-strong)",
      page: "var(--bg-primary)",
      subtle: "var(--surface-subtle)",
      surface: "var(--surface)",
      selected: "var(--selected)",
      line: "var(--border)",
      emphasis: "var(--accent-strong)",
      action: "var(--button-primary-bg)",
      "on-action": "var(--button-primary-text)",
      primary: {
        50: "var(--hover)",
        100: "var(--selected)",
        500: "var(--accent)",
        600: "var(--accent-strong)",
        700: "var(--text-primary)",
      },
    },
  },
});
