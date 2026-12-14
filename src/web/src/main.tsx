import { HubProviders } from "./shared/HubProviders";
import dayjs from "dayjs";
import "dayjs/locale/zh-cn";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./shared/styles";
import App from "./hub/App";
import { useAuthStore } from "./hub/stores/auth";

dayjs.locale("zh-cn");

// Restore the session before mounting protected pages, as in the original UI.
void useAuthStore()
  .init()
  .finally(() => {
    createRoot(document.getElementById("app")!).render(
      <StrictMode>
        <HubProviders>
          <App />
        </HubProviders>
      </StrictMode>,
    );
  });
