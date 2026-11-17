import type { OverviewRange, SeriesPoint } from "../api/overview";

export const RANGE_OPTIONS: Array<{ value: OverviewRange; label: string }> = [
  { value: 7, label: "7D" },
  { value: 30, label: "30D" },
  { value: 90, label: "90D" },
  { value: 365, label: "12M" },
];

/** Daily rows for short ranges; weekly sums for the 12-month view so the chart stays readable. */
export function bucketSeries(series: SeriesPoint[], days: number): SeriesPoint[] {
  if (days <= 90) return series;
  const out: SeriesPoint[] = [];
  for (let i = 0; i < series.length; i += 7) {
    const chunk = series.slice(i, i + 7);
    out.push(
      chunk.reduce(
        (a, d) => ({
          date: a.date,
          signups: a.signups + d.signups,
          orders: a.orders + d.orders,
          revenue: Math.round((a.revenue + d.revenue) * 100) / 100,
          pointsIssued: a.pointsIssued + d.pointsIssued,
          pointsRedeemed: a.pointsRedeemed + d.pointsRedeemed,
        }),
        { ...chunk[0], signups: 0, orders: 0, revenue: 0, pointsIssued: 0, pointsRedeemed: 0 }
      )
    );
  }
  return out;
}
