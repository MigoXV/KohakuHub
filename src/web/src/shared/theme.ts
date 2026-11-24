import { cell, createStore } from "./state";

export function applyTheme(isDark: boolean) {
  const html = document.documentElement;
  html.classList.toggle("dark", isDark);
  html.dataset.theme = isDark ? "abyssus" : "vallum";
  const icon = document.querySelector<HTMLLinkElement>("#site-favicon");
  const iconHref = isDark ? icon?.dataset.darkHref : icon?.dataset.lightHref;
  if (icon && iconHref) icon.href = iconHref;
  try {
    localStorage.setItem("theme", isDark ? "dark" : "light");
  } catch {
    // The current page can still switch themes when storage is unavailable.
  }
}

export const useThemeStore = createStore("theme", () => {
  const isDark = cell(document.documentElement.dataset.theme === "abyssus");
  function setTheme(dark: boolean) {
    isDark.value = dark;
    applyTheme(dark);
  }
  return { isDark, setTheme, toggle: () => setTheme(!isDark.value) };
});
