import { useTheme } from "./themeContext";

/**
 * Chart palette per theme. Light: ink line with a gold accent series. Dark: the line itself is lit
 * (brand yellow) and the second series is warm white. Values mirror --chart-* in index.css.
 */
const PALETTES = {
  light: {
    primary: "#17150f",
    secondary: "#e0ad00",
    tertiary: "#a29c8e",
    positive: "#1f9d55",
    negative: "#d63a2a",
    grid: "#ece6d8",
    axis: "#857f71",
    fill: "#e0ad00",
    dotRing: "#fffefb",
    cursor: "rgba(60,45,0,0.05)",
  },
  dark: {
    primary: "#ffd92e",
    secondary: "#f4f0e4",
    tertiary: "#6b6656",
    positive: "#3fbf73",
    negative: "#ef5a48",
    grid: "#221f16",
    axis: "#8a8474",
    fill: "#ffd92e",
    dotRing: "#16140f",
    cursor: "rgba(255,240,200,0.04)",
  },
} as const;

export type ChartPalette = { [K in keyof (typeof PALETTES)["light"]]: string };

/** Reads the active theme from <html> (for code outside React). */
const current = (): ChartPalette =>
  PALETTES[typeof document !== "undefined" && document.documentElement.dataset.theme === "dark" ? "dark" : "light"];

/** Palette for the active theme; re-renders the caller when the theme changes. */
export function useChartTheme(): ChartPalette {
  const { theme } = useTheme();
  return PALETTES[theme];
}

/** Legacy accessor for pages not yet converted: resolves the palette at render time. */
export const CHART: ChartPalette = new Proxy({} as ChartPalette, {
  get: (_, k: string) => current()[k as keyof ChartPalette],
});

export const axisProps = {
  tick: { fontSize: 11, fill: "var(--chart-axis)", fontFamily: "JetBrains Mono Variable, ui-monospace, monospace" },
  axisLine: false,
  tickLine: false,
} as const;
