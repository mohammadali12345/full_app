import { useMemo, useState } from "react";
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  BarChart,
} from "recharts";
import { getOverview, type Overview, type OverviewRange } from "../api/overview";
import { RANGE_OPTIONS, bucketSeries } from "../lib/series";
import { useAsync } from "../lib/useAsync";
import { ChartTooltip, Legend } from "../ui/charts";
import { CHART, axisProps } from "../ui/chartTheme";
import { Button, Card, CardHeader, ErrorState, PageHeader, Segmented, Skeleton } from "../ui/primitives";
import { cx } from "../ui/cx";
import { THead, TableFrame, Td, Th, Tr } from "../ui/Table";
import { fmtCompact, fmtDayKey, fmtMoney, fmtNumber, pctChange } from "../ui/format";
import { Icon } from "../ui/Icon";

function ChangeCell({ cur, prev, money, currency }: { cur: number; prev: number; money?: boolean; currency?: string }) {
  const ch = pctChange(cur, prev);
  return (
    <>
      <Td align="right" className="font-medium text-ink-900">{money ? fmtMoney(cur, currency) : fmtNumber(cur)}</Td>
      <Td align="right" className="text-ink-500">{money ? fmtMoney(prev, currency) : fmtNumber(prev)}</Td>
      <Td align="right">
        {ch == null ? (
          <span className="text-ink-400">—</span>
        ) : (
          <span className={cx("inline-flex items-center gap-0.5 font-medium", ch > 0 ? "text-success-700" : ch < 0 ? "text-danger-700" : "text-ink-600")}>
            {ch !== 0 ? <Icon name={ch > 0 ? "arrowUp" : "arrowDown"} size={12} strokeWidth={2.25} /> : null}
            {Math.abs(ch).toFixed(1)}%
          </span>
        )}
      </Td>
    </>
  );
}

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

export default function Analytics() {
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

  return (
    <div>
      <PageHeader
        title="Analytics"
        description="Growth, sales and loyalty trends over time, compared with the period before."
        actions={
          <>
            <Segmented label="Date range" value={range} onChange={setRange} options={RANGE_OPTIONS} />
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
        <div className="grid gap-5 lg:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-[320px]" />
          ))}
        </div>
      ) : (
        <div className={cx("space-y-5 transition-opacity", loading && "opacity-60")}>
          <TableFrame>
            <THead>
              <Th>Metric</Th>
              <Th align="right">This period</Th>
              <Th align="right">{prevLabel}</Th>
              <Th align="right">Change</Th>
            </THead>
            <tbody>
              <Tr>
                <Td className="font-medium">New app users</Td>
                <ChangeCell cur={o.appUsers.newInRange} prev={o.appUsers.newPrevRange} />
              </Tr>
              <Tr>
                <Td className="font-medium">App orders</Td>
                <ChangeCell cur={o.sales.orders} prev={o.sales.previous.orders} />
              </Tr>
              <Tr>
                <Td className="font-medium">Revenue (excl. refunded)</Td>
                <ChangeCell cur={o.sales.revenue} prev={o.sales.previous.revenue} money currency={o.sales.currency} />
              </Tr>
              <Tr>
                <Td className="font-medium">Average order value</Td>
                <ChangeCell cur={o.sales.aov} prev={o.sales.previous.aov} money currency={o.sales.currency} />
              </Tr>
              <Tr>
                <Td className="font-medium">Ordering customers</Td>
                <ChangeCell cur={o.sales.customers} prev={o.sales.previous.customers} />
              </Tr>
            </tbody>
          </TableFrame>

          <div className="grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader title="Revenue and orders" description={`${weekly ? "Weekly" : "Daily"} · orders placed in the app`} />
              <div className="mt-3">
                <Legend items={[{ label: "Orders", color: CHART.tertiary }, { label: "Revenue", color: CHART.primary }]} />
              </div>
              <div className="mt-2 h-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={derived.data} margin={{ top: 8, right: 4, bottom: 0, left: 0 }}>
                    <CartesianGrid vertical={false} stroke={CHART.grid} />
                    <XAxis dataKey="date" tickFormatter={fmtDayKey} minTickGap={28} {...axisProps} />
                    <YAxis yAxisId="o" orientation="right" width={28} allowDecimals={false} {...axisProps} />
                    <YAxis yAxisId="r" width={52} tickFormatter={(v: number) => fmtMoney(v, o.sales.currency, { compact: true }).replace(".00", "")} {...axisProps} />
                    <Tooltip
                      cursor={{ fill: "rgba(0,0,0,0.03)" }}
                      content={({ active, payload, label }) => (
                        <ChartTooltip
                          active={active}
                          label={label ? fmtDayKey(String(label)) : ""}
                          rows={[
                            { name: "Revenue", value: fmtMoney(Number(payload?.find((p) => p.dataKey === "revenue")?.value ?? 0), o.sales.currency), color: CHART.primary },
                            { name: "Orders", value: fmtNumber(Number(payload?.find((p) => p.dataKey === "orders")?.value ?? 0)), color: CHART.tertiary },
                          ]}
                        />
                      )}
                    />
                    <Bar yAxisId="o" dataKey="orders" fill={CHART.tertiary} fillOpacity={0.45} radius={[2, 2, 0, 0]} maxBarSize={14} />
                    <Line yAxisId="r" type="monotone" dataKey="revenue" stroke={CHART.primary} strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card>
              <CardHeader title="App user growth" description="Total app accounts over time (sign-ups only; deletions are not dated)" />
              <div className="mt-3 h-[282px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={derived.cumulative} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                    <CartesianGrid vertical={false} stroke={CHART.grid} />
                    <XAxis dataKey="date" tickFormatter={fmtDayKey} minTickGap={28} {...axisProps} />
                    <YAxis width={36} allowDecimals={false} domain={["dataMin", "auto"]} tickFormatter={(v: number) => fmtCompact(v)} {...axisProps} />
                    <Tooltip
                      content={({ active, payload, label }) => (
                        <ChartTooltip
                          active={active}
                          label={label ? fmtDayKey(String(label)) : ""}
                          rows={[{ name: "App users", value: fmtNumber(Number(payload?.[0]?.value ?? 0)), color: CHART.primary }]}
                        />
                      )}
                    />
                    <Line type="stepAfter" dataKey="users" stroke={CHART.primary} strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card>
              <CardHeader title="New app users" description={`${weekly ? "Weekly" : "Daily"} sign-ups`} />
              <div className="mt-3 h-[240px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={derived.data} margin={{ top: 8, right: 4, bottom: 0, left: 0 }}>
                    <CartesianGrid vertical={false} stroke={CHART.grid} />
                    <XAxis dataKey="date" tickFormatter={fmtDayKey} minTickGap={28} {...axisProps} />
                    <YAxis width={28} allowDecimals={false} {...axisProps} />
                    <Tooltip
                      cursor={{ fill: "rgba(0,0,0,0.03)" }}
                      content={({ active, payload, label }) => (
                        <ChartTooltip active={active} label={label ? fmtDayKey(String(label)) : ""} rows={[{ name: "Sign-ups", value: fmtNumber(Number(payload?.[0]?.value ?? 0)), color: CHART.primary }]} />
                      )}
                    />
                    <Bar dataKey="signups" fill={CHART.primary} radius={[3, 3, 0, 0]} maxBarSize={16} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card>
              <CardHeader title="Loyalty points flow" description="Points issued and redeemed" />
              <div className="mt-3">
                <Legend items={[{ label: "Issued", color: CHART.primary }, { label: "Redeemed", color: CHART.secondary }]} />
              </div>
              <div className="mt-2 h-[222px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={derived.data} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barGap={1}>
                    <CartesianGrid vertical={false} stroke={CHART.grid} />
                    <XAxis dataKey="date" tickFormatter={fmtDayKey} minTickGap={28} {...axisProps} />
                    <YAxis width={36} allowDecimals={false} tickFormatter={(v: number) => fmtCompact(v)} {...axisProps} />
                    <Tooltip
                      cursor={{ fill: "rgba(0,0,0,0.03)" }}
                      content={({ active, payload, label }) => (
                        <ChartTooltip
                          active={active}
                          label={label ? fmtDayKey(String(label)) : ""}
                          rows={[
                            { name: "Issued", value: fmtNumber(Number(payload?.[0]?.value ?? 0)), color: CHART.primary },
                            { name: "Redeemed", value: fmtNumber(Number(payload?.[1]?.value ?? 0)), color: CHART.secondary },
                          ]}
                        />
                      )}
                    />
                    <Bar dataKey="pointsIssued" fill={CHART.primary} radius={[2, 2, 0, 0]} maxBarSize={12} />
                    <Bar dataKey="pointsRedeemed" fill={CHART.secondary} radius={[2, 2, 0, 0]} maxBarSize={12} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>
          <p className="text-[12px] text-ink-500">
            Days are UTC. Revenue is in {o.sales.currency}; orders in other currencies are not mixed in. Active users and notification opens
            are not tracked by the app, so they are not charted.
          </p>
        </div>
      )}
    </div>
  );
}
