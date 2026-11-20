/**
 * Theme preference (light / dark / follow the system), stored per browser. The initial value is
 * applied by an inline script in index.html before first paint, so there is no flash.
 */
export type ThemePref = "light" | "dark" | "system";
export type Theme = "light" | "dark";

export const THEME_KEY = "fs-admin-theme";

export function readPref(): ThemePref {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return v === "light" || v === "dark" ? v : "system";
  } catch {
    return "system";
  }
}

export function systemTheme(): Theme {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export const resolveTheme = (pref: ThemePref): Theme => (pref === "system" ? systemTheme() : pref);

/** Applies the theme to <html>. With `animate`, colours cross-fade once (skipped for reduced motion). */
export function applyTheme(theme: Theme, animate = false) {
  const root = document.documentElement;
  if (root.dataset.theme === theme) return;
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (animate && !reduce) {
    root.classList.add("theme-switching");
    window.setTimeout(() => root.classList.remove("theme-switching"), 420);
  }
  root.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "dark" ? "#0e0d0a" : "#f6f3ec");
}

export function storePref(pref: ThemePref) {
  try {
    if (pref === "system") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, pref);
  } catch {
    /* storage blocked: the choice lasts for this page only */
  }
}
