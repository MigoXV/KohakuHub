import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./shared/styles";
import App from "./admin/App";

createRoot(document.getElementById("app")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
