import React from "react";
import { createRoot } from "react-dom/client";
import "./styles/dark-theme.css";
import ThemeToggle from "./components/ThemeToggle";
import { getInitialTheme, applyTheme } from "./hooks/useTheme";

// Imported once from main.jsx (import './theme';). It needs no change to App.jsx or any page.

// 1) Apply the saved theme BEFORE React renders, so a reload never flashes the light theme first
applyTheme(getInitialTheme());

// 2) Mount the floating toggle button in its own tiny React root
if (!document.getElementById("theme-toggle-root")) {
  const container = document.createElement("div");
  container.id = "theme-toggle-root";
  document.body.appendChild(container);
  createRoot(container).render(<ThemeToggle />);
}
