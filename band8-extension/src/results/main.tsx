import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ResultsApp } from "@/results/App";
import "@/styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ResultsApp />
  </StrictMode>,
);
