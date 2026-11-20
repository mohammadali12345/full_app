import { useCallback, useEffect, useState, type ReactNode } from "react";
import { applyTheme, readPref, resolveTheme, storePref, type ThemePref } from "./theme";
import { ThemeCtx } from "./themeContext";

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [pref, setPrefState] = useState<ThemePref>(readPref);
  const [theme, setTheme] = useState(() => resolveTheme(readPref()));

  useEffect(() => {
    applyTheme(theme, true);
  }, [theme]);

  // Follow the operating system while the preference is "system".
  useEffect(() => {
    if (pref !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const on = () => setTheme(mq.matches ? "dark" : "light");
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [pref]);

  const setPref = useCallback((p: ThemePref) => {
    storePref(p);
    setPrefState(p);
    setTheme(resolveTheme(p));
  }, []);

  return <ThemeCtx.Provider value={{ theme, pref, setPref }}>{children}</ThemeCtx.Provider>;
}
