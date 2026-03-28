import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import PopupPage from "@/pages/Popup";
import "@/styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <PopupPage />
  </StrictMode>,
);
