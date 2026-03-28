import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { PopupApp } from "@/popup/App";
import "@/styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <PopupApp />
  </StrictMode>,
);
