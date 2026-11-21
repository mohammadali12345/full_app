import { useMemo, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { getOverview, type Overview, type OverviewRange } from "../api/overview";
import { RANGE_OPTIONS, bucketSeries } from "../lib/series";
import { useAsync } from "../lib/useAsync";
import { ChartTooltip, Legend } from "../ui/charts";
import { axisProps, useChartTheme } from "../ui/chartTheme";
import { ChangeChip } from "../ui/KpiCard";
import { CountUp } from "../ui/CountUp";
import { Button, Card, CardHeader, ErrorState, PageHeader, Segmented, Skeleton } from "../ui/primitives";
import { cx } from "../ui/cx";
import { stagger } from "../ui/motion";
import { fmtCompact, fmtDayKey, fmtMoney, fmtNumber, pctChange } from "../ui/format";

function exportCsv(o: Overview) {
  const header = "date,new_app_users,app_orders,revenue_" + o.sales.currency + ",points_issued,points_redeemed\n";
  const rows = o.series.map((d) => [d.date, d.signups, d.orders, d.revenue.toFixed(2), d.pointsIssued, d.pointsRedeemed].join(","));
  const blob = new Blob([header + rows.join("\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `faceshine_daily_${o.range.days}d.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/** One period-over-period figure: current (display), previous (mono) and the real change. */
function Comparison({
  label,
  cur,
  prev,
  fmt,
  prevLabel,
  className,
}: {
  label: string;
  cur: number;
  prev: number;
  fmt: (n: number) => string;
  prevLabel: string;
  className?: string;
}) {
  const ch = pctChange(cur, prev);
  return (
    <div className={cx("min-w-0 border-line-soft p-4 sm:p-5", className)}>
      <dt className="label-caps text-fg-subtle">{label}</dt>
      <dd className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="figure text-2xl leading-none text-fg sm:text-[26px]">
          <CountUp value={cur} format={fmt} />
        </span>
        {ch == null ? null : <ChangeChip change={ch} />}
      </dd>
      <dd className="mt-2 truncate text-sm text-fg-subtle">
        {ch == null ? (
          <span title={`${fmt(prev)} ${prevLabel.toLowerCase()}`}>No earlier data to compare</span>
        ) : (
          <>
            <span className="num">{fmt(prev)}</span> {prevLabel.toLowerCase()}
          </>
        )}
      </dd>
    </div>
  );
}

function ChartCard({
  eyebrow,
  title,
  description,
  legend,
  empty,
  children,
}: {
  eyebrow: string;
  title: string;
  description: string;
  legend?: ReactNode;
  empty: string | null;
  children: ReactNode;
}) {
  return (
    <Card lit padded={false} className="flex h-full flex-col">
      <div className="flex flex-col gap-3 p-4 pb-1 sm:p-5 sm:pb-1">
        <CardHeader eyebrow={eyebrow} title={title} description={description} />
        {legend}
      </div>
      <div className="relative h-[230px] px-1 pb-3 sm:h-[260px] sm:px-2">
        {empty ? <div className="absolute inset-x-6 top-1/2 z-[1] -translate-y-1/2 text-center text-sm text-fg-subtle">{empty}</div> : null}
        {children}
      </div>
    </Card>
  );
}

export default function Analytics() {
  const c = useChartTheme();
  const [range, setRange] = useState<OverviewRange>(90);
  const { data: o, error, loading, reload } = useAsync(() => getOverview(range), [range]);

  const derived = useMemo(() => {
    if (!o) return null;
    const data = bucketSeries(o.series, o.range.days);
    // Cumulative app users: start from users that existed before the window.
    let running = o.appUsers.total - o.appUsers.newInRange;
    const cumulative = data.map((d) => {
      running += d.signups;
      return { date: d.date, users: running };
    });
    return { data, cumulative };
  }, [o]);

  const weekly = range > 90;
  const prevLabel = range === 365 ? "Previous 12 months" : `Previous ${range} days`;
  const cadence = weekly ? "Weekly" : "Daily";
  const tickLabel = (label: unknown) => (label ? `${weekly ? "Week of " : ""}${fmtDayKey(String(label))}` : "");
  const anim = { animationBegin: 0, animationDuration: 520 } as const;

  return (
    <div>
      <PageHeader
        eyebrow={`Insights · ${range === 365 ? "last 12 months" : `last ${range} days`}`}
        title="Analytics"
        description="Growth, sales and loyalty over time, each compared with the period before."
        actions={
          <>
            <Segmented mono label="Date range" value={range} onChange={setRange} options={RANGE_OPTIONS} />
            <Button icon="download" disabled={!o} onClick={() => o && exportCsv(o)}>
              Export CSV
            </Button>
          </>
        }
      />

      {error && !o ? (
        <Card>
          <ErrorState message={error} onRetry={() => void reload()} />
        </Card>
      ) : !o || !derived ? (
        <div className="space-y-5">
          <Skeleton className="h-[150px]" />
          <div className="grid gap-5 lg:grid-cols-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-[320px]" />
            ))}
          </div>
        </div>
      ) : (
        <div className={cx("space-y-4 transition-opacity sm:space-y-5", loading && "opacity-60")}>
          {/* Period comparison: one lit strip with hairlines; only real previous-period values. */}
          <Card lit hero padded={false}>
            <div className="flex items-center justify-between gap-3 border-b border-line-soft px-4 py-3 sm:px-5">
              <h2 className="label-caps text-fg-subtle">This period vs {prevLabel.toLowerCase()}</h2>
              <span className="hidden text-xs text-fg-subtle sm:inline">Days are UTC</span>
            </div>
            <dl className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5">
              <Comparison label="New app users" cur={o.appUsers.newInRange} prev={o.appUsers.newPrevRange} fmt={fmtNumber} prevLabel={prevLabel} />
              <Comparison label="App orders" cur={o.sales.orders} prev={o.sales.previous.orders} fmt={fmtNumber} prevLabel={prevLabel} className="border-l" />
              <Comparison
                label="Revenue"
                cur={o.sales.revenue}
                prev={o.sales.previous.revenue}
                fmt={(n) => fmtMoney(n, o.sales.currency)}
                prevLabel={prevLabel}
                className="col-span-2 border-t md:col-span-1 md:border-l md:border-t-0"
              />
              <Comparison
                label="Average order"
                cur={o.sales.aov}
                prev={o.sales.previous.aov}
                fmt={(n) => fmtMoney(n, o.sales.currency)}
                prevLabel={prevLabel}
                className="border-t xl:border-l xl:border-t-0"
              />
              <Comparison
                label="Ordering customers"
                cur={o.sales.customers}
                prev={o.sales.previous.customers}
                fmt={fmtNumber}
                prevLabel={prevLabel}
                className="border-l border-t xl:border-t-0"
              />
            </dl>
            <p className="border-t border-line-soft px-4 py-2.5 text-xs text-fg-subtle sm:px-5">
              Orders count every app order; revenue and the average order exclude refunded and voided ones.
            </p>
          </Card>

          <motion.div variants={stagger.parent} initial="hidden" animate="show" className="grid gap-4 sm:gap-5 lg:grid-cols-2">
            <motion.div variants={stagger.child} className="min-w-0">
              <ChartCard
                eyebrow="Sales"
                title="Revenue and orders"
                description={`${cadence} · orders placed in the app`}
                legend={<Legend items={[{ label: "Revenue", color: c.primary }, { label: "Orders", color: c.tertiary }]} />}
                empty={derived.data.every((d) => d.revenue === 0 && d.orders === 0) ? "No app orders in this period." : null}
              >
                <ResponsiveContainer width="100%" height="100%" className="chart-glow">
                  <ComposedChart data={derived.data} margin={{ top: 10, right: 4, bottom: 0, left: 2 }}>
                    <CartesianGrid vertical={false} stroke={c.grid} />
                    <XAxis dataKey="date" tickFormatter={fmtDayKey} minTickGap={28} tickMargin={8} {...axisProps} />
                    <YAxis yAxisId="o" orientation="right" width={28} allowDecimals={false} {...axisProps} />
                    <YAxis yAxisId="r" width={54} tickFormatter={(v: number) => fmtMoney(v, o.sales.currency, { compact: true }).replace(".00", "")} {...axisProps} />
                    <Tooltip
                      cursor={{ fill: c.cursor }}
                      content={({ active, payload, label }) => (
                        <ChartTooltip
                          active={active}
                          label={tickLabel(label)}
                          rows={[
                            { name: "Revenue", value: fmtMoney(Number(payload?.find((p) => p.dataKey === "revenue")?.value ?? 0), o.sales.currency), color: c.primary },
                            { name: "Orders", value: fmtNumber(Number(payload?.find((p) => p.dataKey === "orders")?.value ?? 0)), color: c.tertiary },
                          ]}
                        />
                      )}
                    />
                    <Bar yAxisId="o" dataKey="orders" fill={c.tertiary} fillOpacity={0.4} radius={[2, 2, 0, 0]} maxBarSize={14} {...anim} />
                    <Line
                      yAxisId="r"
                      type="monotone"
                      dataKey="revenue"
                      stroke={c.primary}
                      strokeWidth={2.2}
                      dot={false}
                      activeDot={{ r: 4, stroke: c.dotRing, strokeWidth: 2 }}
                      {...anim}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </ChartCard>
            </motion.div>

            <motion.div variants={stagger.child} className="min-w-0">
              <ChartCard eyebrow="Audience" title="App user growth" description="Total app accounts (sign-ups only; deletions are not dated)" empty={null}>
                <ResponsiveContainer width="100%" height="100%" className="chart-glow">
                  <AreaChart data={derived.cumulative} margin={{ top: 10, right: 10, bottom: 0, left: 2 }}>
                    <defs>
                      <linearGradient id="growthFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={c.fill} stopOpacity={0.26} />
                        <stop offset="100%" stopColor={c.fill} stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} stroke={c.grid} />
                    <XAxis dataKey="date" tickFormatter={fmtDayKey} minTickGap={28} tickMargin={8} {...axisProps} />
                    <YAxis width={38} allowDecimals={false} domain={["dataMin", "auto"]} tickFormatter={(v: number) => fmtCompact(v)} {...axisProps} />
                    <Tooltip
                      cursor={{ stroke: c.tertiary, strokeDasharray: "3 3" }}
                      content={({ active, payload, label }) => (
                        <ChartTooltip active={active} label={tickLabel(label)} rows={[{ name: "App users", value: fmtNumber(Number(payload?.[0]?.value ?? 0)), color: c.primary }]} />
                      )}
                    />
                    <Area type="stepAfter" dataKey="users" stroke={c.primary} strokeWidth={2.2} fill="url(#growthFill)" dot={false} {...anim} />
                  </AreaChart>
                </ResponsiveContainer>
              </ChartCard>
            </motion.div>

            <motion.div variants={stagger.child} className="min-w-0">
              <ChartCard
                eyebrow="Audience"
                title="New app users"
                description={`${cadence} sign-ups`}
                empty={derived.data.every((d) => d.signups === 0) ? "No sign-ups in this period." : null}
              >
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={derived.data} margin={{ top: 10, right: 4, bottom: 0, left: 2 }}>
                    <CartesianGrid vertical={false} stroke={c.grid} />
                    <XAxis dataKey="date" tickFormatter={fmtDayKey} minTickGap={28} tickMargin={8} {...axisProps} />
                    <YAxis width={28} allowDecimals={false} {...axisProps} />
                    <Tooltip
                      cursor={{ fill: c.cursor }}
                      content={({ active, payload, label }) => (
                        <ChartTooltip active={active} label={tickLabel(label)} rows={[{ name: "Sign-ups", value: fmtNumber(Number(payload?.[0]?.value ?? 0)), color: c.primary }]} />
                      )}
                    />
                    <Bar dataKey="signups" fill={c.primary} radius={[3, 3, 0, 0]} maxBarSize={16} {...anim} />
                  </BarChart>
                </ResponsiveContainer>
              </ChartCard>
            </motion.div>

            <motion.div variants={stagger.child} className="min-w-0">
              <ChartCard
                eyebrow="Loyalty"
                title="Points flow"
                description="Points issued and redeemed"
                legend={<Legend items={[{ label: "Issued", color: c.primary }, { label: "Redeemed", color: c.secondary }]} />}
                empty={derived.data.every((d) => d.pointsIssued === 0 && d.pointsRedeemed === 0) ? "No points moved in this period." : null}
              >
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={derived.data} margin={{ top: 10, right: 4, bottom: 0, left: 2 }} barGap={1}>
                    <CartesianGrid vertical={false} stroke={c.grid} />
                    <XAxis dataKey="date" tickFormatter={fmtDayKey} minTickGap={28} tickMargin={8} {...axisProps} />
                    <YAxis width={38} allowDecimals={false} tickFormatter={(v: number) => fmtCompact(v)} {...axisProps} />
                    <Tooltip
                      cursor={{ fill: c.cursor }}
                      content={({ active, payload, label }) => (
                        <ChartTooltip
                          active={active}
                          label={tickLabel(label)}
                          rows={[
                            { name: "Issued", value: fmtNumber(Number(payload?.[0]?.value ?? 0)), color: c.primary },
                            { name: "Redeemed", value: fmtNumber(Number(payload?.[1]?.value ?? 0)), color: c.secondary },
                          ]}
                        />
                      )}
                    />
                    <Bar dataKey="pointsIssued" fill={c.primary} radius={[2, 2, 0, 0]} maxBarSize={12} {...anim} />
                    <Bar dataKey="pointsRedeemed" fill={c.secondary} radius={[2, 2, 0, 0]} maxBarSize={12} {...anim} />
                  </BarChart>
                </ResponsiveContainer>
              </ChartCard>
            </motion.div>
          </motion.div>

          <p className="text-xs leading-relaxed text-fg-subtle">
            Days are UTC. Revenue is in {o.sales.currency}; orders in other currencies are not mixed in. Active users and notification opens
            are not tracked by the app, so they are not charted.
          </p>
        </div>
      )}
    </div>
  );
}
