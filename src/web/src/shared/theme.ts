/** Preserve the existing light/dark preference while exposing the brand theme. */
export function applyTheme(isDark: boolean) {
  const html = document.documentElement;
  html.classList.toggle("dark", isDark);
  html.dataset.theme = isDark ? "abyssus" : "vallum";
  localStorage.setItem("theme", isDark ? "dark" : "light");
}
