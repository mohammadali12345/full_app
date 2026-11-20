import { createContext, useContext } from "react";
import type { Theme, ThemePref } from "./theme";

export type ThemeState = { theme: Theme; pref: ThemePref; setPref: (p: ThemePref) => void };
export const ThemeCtx = createContext<ThemeState>({ theme: "light", pref: "system", setPref: () => {} });
export const useTheme = () => useContext(ThemeCtx);
