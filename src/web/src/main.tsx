import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./shared/styles";
import App from "./hub/App";
import { useAuthStore } from "./hub/stores/auth";

// Restore the session before mounting protected pages, as in the original UI.
void useAuthStore()
  .init()
  .finally(() => {
    createRoot(document.getElementById("app")!).render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  });
