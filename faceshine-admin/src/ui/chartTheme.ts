/** Chart palette: ink for the primary series, brand-derived amber for the second, neutral for context. */
export const CHART = {
  primary: "#151517",
  secondary: "#d4a900",
  tertiary: "#9b9ba3",
  positive: "#16a34a",
  negative: "#dc2626",
  grid: "#ececee",
  axis: "#8a8a92",
};

export const axisProps = {
  tick: { fontSize: 11.5, fill: CHART.axis },
  axisLine: false,
  tickLine: false,
} as const;
