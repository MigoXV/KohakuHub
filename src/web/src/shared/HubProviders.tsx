import { FeedbackHost } from "./feedback";
import { useLayoutEffect, type ReactNode } from "react";
import { ThemeProvider, ToastProvider, useMinaTheme } from "@eacsu/mina-ui";
import { applyTheme, useThemeStore } from "./theme";

// Editors, charts and the document shell also consume the resolved theme.
function DocumentTheme() {
  const { theme } = useMinaTheme();
  const store = useThemeStore();
  useLayoutEffect(() => {
    store.isDark = theme === "abyssus";
    applyTheme(store.isDark);
  }, [store, theme]);
  return null;
}

export function HubProviders({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider
      storageKey="kohaku:theme"
      defaultPreference={
        document.documentElement.dataset.theme === "abyssus"
          ? "abyssus"
          : "vallum"
      }
    >
      <DocumentTheme />
      <ToastProvider>
        <FeedbackHost />
        {children}
      </ToastProvider>
    </ThemeProvider>
  );
}
