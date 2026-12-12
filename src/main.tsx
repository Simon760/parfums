import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { demarrerNuage } from "./nuage/nuage";
import "./app.css";

demarrerNuage();

createRoot(document.getElementById("racine")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
