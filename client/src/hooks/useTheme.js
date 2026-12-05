import { useState, useEffect, useCallback } from "react";

const STORAGE_KEY = "theme";

// localStorage can throw (private mode, blocked cookies), so every access is wrapped
const readSavedTheme = () => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved === "dark" || saved === "light" ? saved : null;
  } catch (err) {
    return null;
  }
};

const systemPrefersDark = () =>
  typeof window !== "undefined" &&
  Boolean(window.matchMedia) &&
  window.matchMedia("(prefers-color-scheme: dark)").matches;

// What the user chose last time, otherwise whatever their operating system uses
export const getInitialTheme = () =>
  readSavedTheme() || (systemPrefersDark() ? "dark" : "light");

export const applyTheme = (theme) => {
  document.documentElement.setAttribute("data-theme", theme);
};

export const useTheme = () => {
  const [theme, setTheme] = useState(getInitialTheme);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  // Until the user picks a theme themselves, follow the operating system when it changes
  useEffect(() => {
    if (readSavedTheme() || !window.matchMedia) return undefined;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (e) => {
      if (!readSavedTheme()) setTheme(e.matches ? "dark" : "light");
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  const toggleTheme = useCallback(() => {
    const next = theme === "dark" ? "light" : "dark";
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch (err) {
      // private mode: the choice just will not be remembered
    }
    setTheme(next);
  }, [theme]);

  return { theme, toggleTheme };
};
