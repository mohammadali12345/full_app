import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { getOverview, type Overview, type OverviewRange } from "../api/overview";
import { RANGE_OPTIONS, bucketSeries } from "../lib/series";
import { useAsync } from "../lib/useAsync";
import { Icon, type IconName } from "../ui/Icon";
import { KpiCard } from "../ui/KpiCard";
import { ChartTooltip } from "../ui/charts";
import { CHART, axisProps } from "../ui/chartTheme";
import { Badge, Button, Card, CardHeader, ErrorState, PageHeader, Segmented, Skeleton } from "../ui/primitives";
import { cx } from "../ui/cx";
import { fmtCompact, fmtDayKey, fmtMoney, fmtNumber, fmtRelative, pctChange, platformLabel } from "../ui/format";

type Metric = "revenue" | "orders" | "signups";

function TrendCard({ o, metric, setMetric }: { o: Overview; metric: Metric; setMetric: (m: Metric) => void }) {
  const data = bucketSeries(o.series, o.range.days);
  const weekly = o.range.days > 90;
  const fmt = (v: number) => (metric === "revenue" ? fmtMoney(v, o.sales.currency) : fmtNumber(v));
  const total = data.reduce((s, d) => s + d[metric], 0);
  const name = metric === "revenue" ? "Revenue" : metric === "orders" ? "Orders" : "New app users";
  return (
    <Card className="lg:col-span-2" padded={false}>
      <div className="p-5 pb-2">
        <CardHeader
          title="Performance"
          description={`${weekly ? "Weekly" : "Daily"} totals, UTC · from app orders and account sign-ups`}
          actions={
            <Segmented
              size="sm"
              label="Chart metric"
              value={metric}
              onChange={setMetric}
              options={[
                { value: "revenue", label: "Revenue" },
                { value: "orders", label: "Orders" },
                { value: "signups", label: "Sign-ups" },
              ]}
            />
          }
        />
        <div className="mt-4 flex items-baseline gap-2">
          <span className="text-[22px] font-semibold tracking-[-0.02em] tabular">{fmt(Math.round(total * 100) / 100)}</span>
          <span className="text-[12.5px] text-ink-500">
            {name.toLowerCase()} in the last {o.range.days === 365 ? "12 months" : `${o.range.days} days`}
          </span>
        </div>
      </div>
      <div className="h-[260px] px-2 pb-3">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 10, right: 16, bottom: 0, left: 4 }}>
            <defs>
              <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={CHART.secondary} stopOpacity={0.28} />
                <stop offset="100%" stopColor={CHART.secondary} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke={CHART.grid} />
            <XAxis dataKey="date" tickFormatter={fmtDayKey} minTickGap={28} {...axisProps} />
            <YAxis
              width={metric === "revenue" ? 56 : 32}
              allowDecimals={false}
              tickFormatter={(v: number) => (metric === "revenue" ? fmtMoney(v, o.sales.currency, { compact: true }).replace(".00", "") : fmtCompact(v))}
              {...axisProps}
            />
            <Tooltip
              cursor={{ stroke: CHART.tertiary, strokeDasharray: "3 3" }}
              content={({ active, payload, label }) => (
                <ChartTooltip
                  active={active}
                  label={label ? `${weekly ? "Week of " : ""}${fmtDayKey(String(label))}` : ""}
                  rows={[{ name, value: fmt(Number(payload?.[0]?.value ?? 0)), color: CHART.primary }]}
                />
              )}
            />
            <Area
              type="monotone"
              dataKey={metric}
              stroke={CHART.primary}
              strokeWidth={2}
              fill="url(#trendFill)"
              activeDot={{ r: 4, strokeWidth: 2, stroke: "#fff", fill: CHART.primary }}
              animationDuration={500}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

function ReachCard({ o }: { o: Overview }) {
  const platforms = Object.entries(o.devices.reachableByPlatform).sort((a, b) => b[1] - a[1]);
  const max = Math.max(1, ...platforms.map((p) => p[1]));
  return (
    <Card className="flex flex-col">
      <CardHeader
        title="Notification reach"
        description="Devices a broadcast would go to right now"
        actions={
          <Link to="/push" className="text-[12.5px] font-medium text-ink-600 hover:text-ink-900">
            Open push →
          </Link>
        }
      />
      <div className="mt-4 flex items-end gap-2">
        <span className="text-[30px] font-semibold leading-none tracking-[-0.03em] tabular">{fmtNumber(o.devices.reachable)}</span>
        <span className="pb-0.5 text-[12.5px] text-ink-500">reachable devices</span>
      </div>
      <div className="mt-5 space-y-3">
        {platforms.map(([p, n]) => (
          <div key={p}>
            <div className="mb-1 flex justify-between text-[12.5px]">
              <span className="text-ink-600">{platformLabel(p)}</span>
              <span className="font-medium tabular text-ink-900">{fmtNumber(n)}</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-ink-100">
              <div className="h-full rounded-full bg-ink-900" style={{ width: `${(n / max) * 100}%` }} />
            </div>
          </div>
        ))}
      </div>
      <dl className="mt-5 grid grid-cols-3 gap-2 border-t border-ink-150 pt-4 text-[12px]">
        <div>
          <dt className="text-ink-500">Signed in</dt>
          <dd className="mt-0.5 text-[14px] font-semibold tabular">{fmtNumber(o.devices.reachable - o.devices.reachableGuest)}</dd>
        </div>
        <div>
          <dt className="text-ink-500">Guests</dt>
          <dd className="mt-0.5 text-[14px] font-semibold tabular">{fmtNumber(o.devices.reachableGuest)}</dd>
        </div>
        <div>
          <dt className="text-ink-500" title="Devices of customers who turned notifications off (not reachable)">Opted out</dt>
          <dd className="mt-0.5 text-[14px] font-semibold tabular">{fmtNumber(o.devices.optedOut)}</dd>
        </div>
      </dl>
      <div className="mt-auto pt-4">
        {o.push.last ? (
          <div className="rounded-md bg-ink-50 px-3 py-2.5 text-[12.5px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-ink-500">Last broadcast · {fmtRelative(o.push.last.at)}</span>
              <Badge tone={o.push.last.state === "sent" ? "success" : o.push.last.state === "failed" ? "danger" : "warning"} dot>
                {o.push.last.state}
              </Badge>
            </div>
            <div className="mt-1 truncate font-medium text-ink-900">{o.push.last.title}</div>
            <div className="mt-0.5 text-ink-500 tabular">
              {fmtNumber(o.push.last.sent)} of {fmtNumber(o.push.last.total)} accepted by Expo
            </div>
          </div>
        ) : (
          <p className="text-[12.5px] text-ink-500">No broadcasts recorded yet.</p>
        )}
      </div>
    </Card>
  );
}

function LoyaltyCard({ o }: { o: Overview }) {
  const data = bucketSeries(o.series, o.range.days);
  return (
    <Card>
      <CardHeader
        title="Loyalty points"
        description="Issued vs redeemed in this period"
        actions={
          <Link to="/loyalty" className="text-[12.5px] font-medium text-ink-600 hover:text-ink-900">
            Details →
          </Link>
        }
      />
      <div className="mt-4 grid grid-cols-3 gap-3">
        {[
          { l: "Issued", v: o.loyalty.issuedInRange, c: CHART.primary },
          { l: "Redeemed", v: o.loyalty.redeemedInRange, c: CHART.secondary },
          { l: "Outstanding", v: o.loyalty.outstanding, c: "" },
        ].map((x) => (
          <div key={x.l}>
            <div className="flex items-center gap-1.5 text-[12px] text-ink-500">
              {x.c ? <span className="h-2 w-2 rounded-full" style={{ background: x.c }} /> : null}
              {x.l}
            </div>
            <div className="mt-1 text-[18px] font-semibold tracking-[-0.02em] tabular">{fmtNumber(x.v)}</div>
          </div>
        ))}
      </div>
      <div className="mt-3 h-[120px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 4, right: 0, bottom: 0, left: 0 }} barGap={1}>
            <XAxis dataKey="date" hide />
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
            <Bar dataKey="pointsIssued" fill={CHART.primary} radius={[2, 2, 0, 0]} maxBarSize={10} />
            <Bar dataKey="pointsRedeemed" fill={CHART.secondary} radius={[2, 2, 0, 0]} maxBarSize={10} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-2 text-[12px] text-ink-500">Customers earn 1 point per whole currency unit on paid app orders.</p>
    </Card>
  );
}

function WishlistCard({ o }: { o: Overview }) {
  const max = Math.max(1, ...o.wishlistTop.map((w) => w.count));
  return (
    <Card>
      <CardHeader
        title="Most wished-for"
        description="Products saved to wishlists in the app"
        actions={
          <Link to="/wishlist" className="text-[12.5px] font-medium text-ink-600 hover:text-ink-900">
            All →
          </Link>
        }
      />
      {o.wishlistTop.length === 0 ? (
        <p className="mt-6 text-[13px] text-ink-500">No wishlist items yet.</p>
      ) : (
        <ol className="mt-4 space-y-3">
          {o.wishlistTop.map((w, i) => (
            <li key={w.productGid} className="flex items-center gap-3">
              <span className="w-4 text-[12px] font-medium text-ink-400 tabular">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <div className="flex justify-between gap-2 text-[13px]">
                  <span className="truncate font-medium text-ink-900">{w.title ?? "Untitled product"}</span>
                  <span className="shrink-0 tabular text-ink-500">{w.count}</span>
                </div>
                <div className="mt-1 h-1 overflow-hidden rounded-full bg-ink-100">
                  <div className="h-full rounded-full bg-brand-500" style={{ width: `${(w.count / max) * 100}%` }} />
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

const ACTIVITY_ICON: Record<Overview["activity"][number]["type"], IconName> = {
  signup: "users",
  order: "orders",
  broadcast: "push",
  giveaway: "gift",
};

function ActivityCard({ o }: { o: Overview }) {
  return (
    <Card>
      <CardHeader title="Recent activity" description="Latest sign-ups, app orders, broadcasts and draws" />
      {o.activity.length === 0 ? (
        <p className="mt-6 text-[13px] text-ink-500">Nothing recorded yet.</p>
      ) : (
        <ul className="mt-4 space-y-0.5">
          {o.activity.slice(0, 7).map((a, i) => (
            <li key={`${a.type}-${a.at}-${i}`} className="flex items-start gap-3 rounded-md py-2">
              <span
                className={cx(
                  "mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full",
                  a.type === "order" ? "bg-success-50 text-success-700" : a.type === "broadcast" ? "bg-info-50 text-info-700" : a.type === "giveaway" ? "bg-brand-100 text-ink-800" : "bg-ink-100 text-ink-600"
                )}
              >
                <Icon name={ACTIVITY_ICON[a.type]} size={14} />
              </span>
              <div className="min-w-0 flex-1 text-[13px]">
                <div className="truncate font-medium text-ink-900">{a.title}</div>
                <div className="truncate text-ink-500">{a.detail}</div>
              </div>
              <span className="shrink-0 pt-0.5 text-[12px] text-ink-400 tabular">{fmtRelative(a.at)}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <KpiCard key={i} label=" " value="" loading />
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        <Skeleton className="h-[360px] lg:col-span-2" />
        <Skeleton className="h-[360px]" />
      </div>
    </div>
  );
}

export default function Dashboard() {
  const [range, setRange] = useState<OverviewRange>(30);
  const [metric, setMetric] = useState<Metric>("revenue");
  const navigate = useNavigate();
  const { data: o, error, loading, reload } = useAsync(() => getOverview(range), [range]);

  const sparks = useMemo(() => {
    if (!o) return null;
    const s = bucketSeries(o.series, o.range.days);
    return { revenue: s.map((d) => d.revenue), orders: s.map((d) => d.orders), signups: s.map((d) => d.signups) };
  }, [o]);

  const periodLabel = range === 365 ? "previous 12 months" : `previous ${range} days`;

  return (
    <div>
      <PageHeader
        title="Dashboard"
        description="How the FaceShine app is doing — every figure is computed from records stored by the backend."
        actions={
          <>
            {o ? <span className="hidden text-[12px] text-ink-400 md:inline">Updated {fmtRelative(o.generatedAt)}</span> : null}
            <Segmented label="Date range" value={range} onChange={setRange} options={RANGE_OPTIONS} />
            <Button icon="refresh" onClick={() => void reload()} loading={loading && !!o} aria-label="Refresh">
              <span className="hidden sm:inline">Refresh</span>
            </Button>
          </>
        }
      />

      {error && !o ? (
        <Card>
          <ErrorState message={error} onRetry={() => void reload()} />
        </Card>
      ) : !o || !sparks ? (
        <DashboardSkeleton />
      ) : (
        <div className={cx("space-y-5 transition-opacity", loading && "opacity-60")}>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              label="App revenue"
              icon="orders"
              value={fmtMoney(o.sales.revenue, o.sales.currency, { compact: true })}
              change={pctChange(o.sales.revenue, o.sales.previous.revenue)}
              changeLabel={`vs ${periodLabel}`}
              footnote={o.sales.previous.revenue <= 0 ? "no earlier sales to compare" : undefined}
              spark={sparks.revenue}
              sparkColor={CHART.secondary}
              onClick={() => navigate("/app-sales")}
            />
            <KpiCard
              label="App orders"
              icon="store"
              value={fmtNumber(o.sales.orders)}
              change={pctChange(o.sales.orders, o.sales.previous.orders)}
              changeLabel={`vs ${periodLabel}`}
              footnote={o.sales.aov ? `· ${fmtMoney(o.sales.aov, o.sales.currency)} avg` : undefined}
              spark={sparks.orders}
              onClick={() => navigate("/app-sales")}
            />
            <KpiCard
              label="App users"
              icon="users"
              value={fmtNumber(o.appUsers.total)}
              footnote={
                <>
                  <span className="font-medium text-ink-800">+{fmtNumber(o.appUsers.newInRange)}</span> new
                  {o.appUsers.newPrevRange > 0 ? (
                    <span className="text-ink-400"> · {fmtNumber(o.appUsers.newPrevRange)} in {periodLabel}</span>
                  ) : null}
                </>
              }
              spark={sparks.signups}
              onClick={() => navigate("/app-users")}
            />
            <KpiCard
              label="Push acceptance"
              icon="push"
              value={o.push.acceptanceRate == null ? "—" : `${o.push.acceptanceRate.toFixed(1)}%`}
              footnote={
                o.push.broadcastsInRange
                  ? `${fmtNumber(o.push.acceptedInRange)} accepted across ${o.push.broadcastsInRange} broadcast${o.push.broadcastsInRange === 1 ? "" : "s"}`
                  : "No broadcasts in this period"
              }
              onClick={() => navigate("/push")}
            />
          </div>

          <div className="grid gap-5 lg:grid-cols-3">
            <TrendCard o={o} metric={metric} setMetric={setMetric} />
            <ReachCard o={o} />
          </div>

          <div className="grid gap-5 lg:grid-cols-3">
            <LoyaltyCard o={o} />
            <WishlistCard o={o} />
            <ActivityCard o={o} />
          </div>

          <Card className="bg-ink-50/50">
            <CardHeader
              title="Not measured"
              description="These are not shown as numbers because the app or backend does not record the data needed."
            />
            <ul className="mt-3 grid gap-3 md:grid-cols-3">
              {o.unavailable.map((u) => (
                <li key={u.metric} className="rounded-md border border-ink-200/70 bg-surface px-3.5 py-3 text-[12.5px]">
                  <div className="font-medium text-ink-900">{u.metric}</div>
                  <div className="mt-0.5 text-ink-500">{u.reason}</div>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[12px] text-ink-500">
              Revenue excludes refunded and voided orders ({fmtNumber(o.sales.refundedOrVoided)} in this period) and counts only orders
              placed in the app. Accounts: {fmtNumber(o.accounts.total)} rows, of which {fmtNumber(o.accounts.websiteOnly)} website-only,{" "}
              {fmtNumber(o.accounts.admins)} admin and {fmtNumber(o.accounts.deleted)} deleted are not counted as app users.
            </p>
          </Card>
        </div>
      )}
    </div>
  );
}
