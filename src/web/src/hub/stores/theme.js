import { applyTheme } from "@shared/theme";
// src/web/src/hub/stores/theme.js
import { createStore } from "@shared/state";
export const useThemeStore = createStore("theme", {
  state: () => ({
    isDark: localStorage.getItem("theme") === "dark" || false,
  }),
  actions: {
    /**
     * Toggle between light and dark mode
     */
    toggle() {
      this.isDark = !this.isDark;
      this.apply();
    },
    /**
     * Set theme mode
     * @param {boolean} isDark - Whether to enable dark mode
     */
    setTheme(isDark) {
      this.isDark = isDark;
      this.apply();
    },
    /**
     * Apply theme to document and save to localStorage
     */
    apply() {
      applyTheme(this.isDark);
    },
    /**
     * Initialize theme on app load
     */
    init() {
      this.apply();
    },
  },
});
