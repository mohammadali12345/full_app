import { useMemo, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { getOverview, type Overview, type OverviewRange } from "../api/overview";
import { RANGE_OPTIONS, bucketSeries } from "../lib/series";
import { useAsync } from "../lib/useAsync";
import { Icon, type IconName } from "../ui/Icon";
import { KpiCard } from "../ui/KpiCard";
import { CountUp } from "../ui/CountUp";
import { ChartTooltip } from "../ui/charts";
import { axisProps, useChartTheme } from "../ui/chartTheme";
import { Badge, Button, Card, CardHeader, ErrorState, Meter, PageHeader, Segmented, Skeleton } from "../ui/primitives";
import { cx } from "../ui/cx";
import { stagger } from "../ui/motion";
import { fmtCompact, fmtDayKey, fmtMoney, fmtNumber, fmtRelative, pctChange, platformLabel } from "../ui/format";

type Metric = "revenue" | "orders" | "signups";

const rangeWords = (days: number) => (days === 365 ? "12 months" : `${days} days`);

function CardLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link
      to={to}
      className="group inline-flex items-center gap-1 rounded-sm text-sm font-medium text-fg-muted transition-colors hover:text-fg"
    >
      {children}
      <Icon name="arrowRight" size={13} className="transition-transform duration-200 group-hover:translate-x-0.5" />
    </Link>
  );
}

/* ------------------------------------------------------------------ performance */
function TrendCard({ o, metric, setMetric }: { o: Overview; metric: Metric; setMetric: (m: Metric) => void }) {
  const c = useChartTheme();
  const data = bucketSeries(o.series, o.range.days);
  const weekly = o.range.days > 90;
  const fmt = (v: number) => (metric === "revenue" ? fmtMoney(v, o.sales.currency) : fmtNumber(v));
  const total = Math.round(data.reduce((s, d) => s + d[metric], 0) * 100) / 100;
  const name = metric === "revenue" ? "Revenue" : metric === "orders" ? "Orders" : "New app users";
  const empty = data.every((d) => d[metric] === 0);
  return (
    <Card lit className="lg:col-span-2" padded={false}>
      <div className="flex flex-col gap-4 p-4 pb-1 sm:p-5 sm:pb-2">
        <CardHeader
          eyebrow="Performance"
          title={
            <span className="flex flex-wrap items-baseline gap-x-2.5">
              <span className="figure text-[28px] leading-none sm:text-[32px]">
                <CountUp key={metric} value={total} format={fmt} />
              </span>
              <span className="font-sans text-sm font-normal text-fg-subtle">
                {name.toLowerCase()} · last {rangeWords(o.range.days)}
              </span>
            </span>
          }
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
      </div>
      <div className="relative h-[220px] px-1 pb-3 sm:h-[280px] sm:px-2">
        {empty ? (
          <div className="absolute inset-x-6 top-1/2 z-[1] -translate-y-1/2 text-center text-sm text-fg-subtle">
            No {name.toLowerCase()} recorded in this period.
          </div>
        ) : null}
        <ResponsiveContainer width="100%" height="100%" className="chart-glow">
          <AreaChart data={data} margin={{ top: 12, right: 14, bottom: 0, left: 2 }}>
            <defs>
              <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={c.fill} stopOpacity={0.3} />
                <stop offset="70%" stopColor={c.fill} stopOpacity={0.05} />
                <stop offset="100%" stopColor={c.fill} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke={c.grid} />
            <XAxis dataKey="date" tickFormatter={fmtDayKey} minTickGap={32} tickMargin={8} {...axisProps} />
            <YAxis
              width={metric === "revenue" ? 54 : 30}
              allowDecimals={false}
              tickFormatter={(v: number) => (metric === "revenue" ? fmtMoney(v, o.sales.currency, { compact: true }).replace(".00", "") : fmtCompact(v))}
              {...axisProps}
            />
            <Tooltip
              cursor={{ stroke: c.tertiary, strokeDasharray: "3 3" }}
              content={({ active, payload, label }) => (
                <ChartTooltip
                  active={active}
                  label={label ? `${weekly ? "Week of " : ""}${fmtDayKey(String(label))}` : ""}
                  rows={[{ name, value: fmt(Number(payload?.[0]?.value ?? 0)), color: c.primary }]}
                />
              )}
            />
            <Area
              type="monotone"
              dataKey={metric}
              stroke={c.primary}
              strokeWidth={2}
              fill="url(#trendFill)"
              activeDot={{ r: 4.5, strokeWidth: 2.5, stroke: c.dotRing, fill: c.primary }}
              animationBegin={0}
              animationDuration={520}
              animationEasing="ease-out"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line-soft px-4 py-2.5 text-xs text-fg-subtle sm:px-5">
        <span>{weekly ? "Weekly" : "Daily"} totals in UTC, from app orders and account sign-ups</span>
        {metric === "revenue" ? <span>Excludes refunded and voided orders</span> : null}
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ reach */
function ReachCard({ o }: { o: Overview }) {
  const platforms = Object.entries(o.devices.reachableByPlatform).sort((a, b) => b[1] - a[1]);
  const max = Math.max(1, ...platforms.map((p) => p[1]));
  const last = o.push.last;
  return (
    <Card lit className="flex flex-col">
      <CardHeader eyebrow="Notification reach" title="Devices a broadcast reaches now" actions={<CardLink to="/push">Compose</CardLink>} />
      <div className="mt-5 flex items-end gap-2.5">
        <span className="figure text-[40px] leading-none">
          <CountUp value={o.devices.reachable} format={fmtNumber} />
        </span>
        <span className="pb-1 text-sm text-fg-subtle">devices</span>
      </div>
      <div className="mt-5 space-y-3.5">
        {platforms.length === 0 ? <p className="text-sm text-fg-subtle">No device has registered for notifications yet.</p> : null}
        {platforms.map(([p, n], i) => (
          <div key={p}>
            <div className="mb-1.5 flex justify-between text-sm">
              <span className="flex items-center gap-1.5 text-fg-muted">
                <Icon name="phone" size={13} className="text-fg-subtle" />
                {platformLabel(p)}
              </span>
              <span className="num font-medium text-fg">{fmtNumber(n)}</span>
            </div>
            <Meter value={n} max={max} lit={i === 0} label={`${platformLabel(p)}: ${n} devices`} />
          </div>
        ))}
      </div>
      <dl className="mt-5 grid grid-cols-3 divide-x divide-line-soft border-y border-line-soft py-3">
        {[
          { l: "Signed in", v: o.devices.reachable - o.devices.reachableGuest, t: "Devices of signed-in customers who allow notifications" },
          { l: "Guests", v: o.devices.reachableGuest, t: "Devices using the app without an account" },
          { l: "Opted out", v: o.devices.optedOut, t: "Devices of customers who turned notifications off (not reachable)" },
        ].map((s) => (
          <div key={s.l} className="px-3 first:pl-0 last:pr-0" title={s.t}>
            <dt className="label-caps text-fg-subtle">{s.l}</dt>
            <dd className="num mt-1 text-lg font-medium text-fg">{fmtNumber(s.v)}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-auto pt-4">
        {last ? (
          <div className="rounded-md border border-line-soft bg-sunken/70 px-3.5 py-3 text-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="text-fg-subtle">
                Last broadcast · <span className="num">{fmtRelative(last.at)}</span>
              </span>
              <Badge tone={last.state === "sent" ? "success" : last.state === "failed" ? "danger" : "warning"} dot live={last.state === "sending"}>
                {last.state}
              </Badge>
            </div>
            <div className="mt-1.5 truncate font-medium text-fg">{last.title}</div>
            <div className="num mt-0.5 text-xs text-fg-subtle">
              {fmtNumber(last.sent)} / {fmtNumber(last.total)} <span className="font-sans">accepted by Expo</span>
            </div>
          </div>
        ) : (
          <p className="text-sm text-fg-subtle">No broadcasts recorded yet.</p>
        )}
      </div>
    </Card>
  );
}

/* ------------------------------------------------------------------ loyalty */
function LoyaltyCard({ o }: { o: Overview }) {
  const c = useChartTheme();
  const data = bucketSeries(o.series, o.range.days);
  return (
    <Card lit className="flex flex-col">
      <CardHeader eyebrow="Loyalty" title="Points issued and redeemed" actions={<CardLink to="/loyalty">Details</CardLink>} />
      <dl className="mt-4 grid grid-cols-3 divide-x divide-line-soft">
        {[
          { l: "Issued", v: o.loyalty.issuedInRange, c: c.primary },
          { l: "Redeemed", v: o.loyalty.redeemedInRange, c: c.secondary },
          { l: "Outstanding", v: o.loyalty.outstanding, c: "" },
        ].map((x) => (
          <div key={x.l} className="px-3 first:pl-0 last:pr-0">
            <dt className="label-caps flex items-center gap-1.5 text-fg-subtle">
              {x.c ? <span className="h-2 w-2 rounded-[2px]" style={{ background: x.c }} /> : null}
              {x.l}
            </dt>
            <dd className="figure mt-1.5 text-xl leading-none text-fg">{fmtNumber(x.v)}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-4 min-h-[118px] flex-1">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 4, right: 0, bottom: 0, left: 0 }} barGap={1}>
            <XAxis dataKey="date" hide />
            <Tooltip
              cursor={{ fill: c.cursor }}
              content={({ active, payload, label }) => (
                <ChartTooltip
                  active={active}
                  label={label ? fmtDayKey(String(label)) : ""}
                  rows={[
                    { name: "Issued", value: fmtNumber(Number(payload?.[0]?.value ?? 0)), color: c.primary },
                    { name: "Redeemed", value: fmtNumber(Number(payload?.[1]?.value ?? 0)), color: c.secondary },
                  ]}
                />
              )}
            />
            <Bar dataKey="pointsIssued" fill={c.primary} radius={[2, 2, 0, 0]} maxBarSize={9} animationBegin={0} animationDuration={480} />
            <Bar dataKey="pointsRedeemed" fill={c.secondary} radius={[2, 2, 0, 0]} maxBarSize={9} animationBegin={0} animationDuration={480} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-auto pt-3 text-xs text-fg-subtle">Customers earn 1 point per whole currency unit on paid app orders.</p>
    </Card>
  );
}

/* ------------------------------------------------------------------ wishlist */
function WishlistCard({ o }: { o: Overview }) {
  const max = Math.max(1, ...o.wishlistTop.map((w) => w.count));
  return (
    <Card lit className="flex flex-col">
      <CardHeader eyebrow="Demand" title="Most wished-for products" actions={<CardLink to="/wishlist">All</CardLink>} />
      {o.wishlistTop.length === 0 ? (
        <p className="mt-6 text-base text-fg-subtle">No wishlist items yet.</p>
      ) : (
        <ol className="mt-4 space-y-3.5">
          {o.wishlistTop.map((w, i) => (
            <li key={w.productGid} className="flex items-center gap-3">
              <span className={cx("num w-5 text-sm font-medium", i === 0 ? "text-accent" : "text-fg-subtle")}>{String(i + 1).padStart(2, "0")}</span>
              <div className="min-w-0 flex-1">
                <div className="flex justify-between gap-2 text-base">
                  <span className="truncate font-medium text-fg">{w.title ?? "Untitled product"}</span>
                  <span className="num shrink-0 text-fg-muted">{w.count}</span>
                </div>
                <div className="mt-1.5">
                  <Meter value={w.count} max={max} lit={i === 0} />
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
      <p className="mt-auto pt-4 text-xs text-fg-subtle">Saves across every app wishlist, counted per product.</p>
    </Card>
  );
}

/* ------------------------------------------------------------------ activity */
const ACTIVITY: Record<Overview["activity"][number]["type"], { icon: IconName; cls: string }> = {
  signup: { icon: "users", cls: "bg-sunken text-fg-muted ring-line" },
  order: { icon: "orders", cls: "bg-success-50 text-success-700 ring-success-500/25" },
  broadcast: { icon: "push", cls: "bg-info-50 text-info-700 ring-info-500/25" },
  giveaway: { icon: "gift", cls: "bg-brand-100 text-fg ring-brand-600/35" },
};

function ActivityCard({ o }: { o: Overview }) {
  const items = o.activity.slice(0, 7);
  return (
    <Card lit>
      <CardHeader eyebrow="Activity" title="Latest records" description="Sign-ups, app orders, broadcasts and draws" />
      {items.length === 0 ? (
        <p className="mt-6 text-base text-fg-subtle">Nothing recorded yet.</p>
      ) : (
        <ul className="relative mt-4">
          <span className="absolute bottom-3 left-[13px] top-3 w-px bg-line" aria-hidden />
          {items.map((a, i) => (
            <li key={`${a.type}-${a.at}-${i}`} className="relative flex items-start gap-3 py-2">
              <span className={cx("relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full ring-1 ring-inset", ACTIVITY[a.type].cls)}>
                <Icon name={ACTIVITY[a.type].icon} size={13} />
              </span>
              <div className="min-w-0 flex-1 text-base">
                <div className="truncate font-medium text-fg">{a.title}</div>
                <div className="truncate text-sm text-fg-subtle">{a.detail}</div>
              </div>
              <span className="num shrink-0 pt-0.5 text-xs text-fg-subtle">{fmtRelative(a.at)}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ page */
function DashboardSkeleton() {
  return (
    <div className="space-y-4 sm:space-y-5" aria-busy="true" aria-label="Loading dashboard">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className={cx(i === 0 && "col-span-2 sm:col-span-3 xl:col-span-1", i === 3 && "col-span-2 sm:col-span-1")}>
            <KpiCard label=" " value="" loading />
          </div>
        ))}
      </div>
      <div className="grid gap-4 sm:gap-5 lg:grid-cols-3">
        <Skeleton className="h-[380px] rounded-lg lg:col-span-2" />
        <Skeleton className="h-[380px] rounded-lg" />
      </div>
    </div>
  );
}

export default function Dashboard() {
  const [range, setRange] = useState<OverviewRange>(30);
  const [metric, setMetric] = useState<Metric>("revenue");
  const navigate = useNavigate();
  const c = useChartTheme();
  const { data: o, error, loading, reload } = useAsync(() => getOverview(range), [range]);

  const sparks = useMemo(() => {
    if (!o) return null;
    const s = bucketSeries(o.series, o.range.days);
    return { revenue: s.map((d) => d.revenue), orders: s.map((d) => d.orders), signups: s.map((d) => d.signups) };
  }, [o]);

  const periodLabel = range === 365 ? "previous 12 months" : `previous ${range} days`;
  const money = (n: number) => fmtMoney(n, o?.sales.currency, { compact: true });

  return (
    <div>
      <PageHeader
        eyebrow={
          <>
            <span className="h-1.5 w-1.5 rounded-full bg-brand-500 shadow-[0_0_8px_rgb(252_217_19/0.9)]" aria-hidden />
            Overview · last {rangeWords(range)}
          </>
        }
        title="Dashboard"
        description="How the FaceShine app is doing. Every figure is computed from records the backend stores; nothing is estimated."
        actions={
          <>
            {o ? (
              <span className="num hidden text-xs text-fg-subtle xl:inline">
                <span className="font-sans">Updated</span> {fmtRelative(o.generatedAt)}
              </span>
            ) : null}
            <Segmented label="Date range" value={range} onChange={setRange} options={RANGE_OPTIONS} mono />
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
        <div className={cx("space-y-4 transition-opacity duration-200 sm:space-y-5", loading && "opacity-60")}>
          <motion.div
            variants={stagger.parent}
            initial="hidden"
            animate="show"
            className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4"
          >
            <motion.div variants={stagger.child} className="col-span-2 sm:col-span-3 xl:col-span-1">
              <KpiCard
                hero
                label="App revenue"
                icon="orders"
                value={<CountUp value={o.sales.revenue} format={money} />}
                change={pctChange(o.sales.revenue, o.sales.previous.revenue)}
                changeLabel={`vs ${periodLabel}`}
                footnote={o.sales.previous.revenue <= 0 ? "no earlier sales to compare" : undefined}
                spark={sparks.revenue}
                sparkColor={c.fill}
                onClick={() => navigate("/app-sales")}
              />
            </motion.div>
            <motion.div variants={stagger.child}>
              <KpiCard
                label="App orders"
                icon="store"
                value={<CountUp value={o.sales.orders} format={fmtNumber} />}
                change={pctChange(o.sales.orders, o.sales.previous.orders)}
                changeLabel={`vs ${periodLabel}`}
                footnote={o.sales.aov ? `${fmtMoney(o.sales.aov, o.sales.currency)} avg` : undefined}
                spark={sparks.orders}
                onClick={() => navigate("/app-sales")}
              />
            </motion.div>
            <motion.div variants={stagger.child}>
              <KpiCard
                label="App users"
                icon="users"
                value={<CountUp value={o.appUsers.total} format={fmtNumber} />}
                footnote={
                  <>
                    <span className="num font-medium text-fg">+{fmtNumber(o.appUsers.newInRange)}</span> new
                    {o.appUsers.newPrevRange > 0 ? <span> · {fmtNumber(o.appUsers.newPrevRange)} in {periodLabel}</span> : null}
                  </>
                }
                spark={sparks.signups}
                onClick={() => navigate("/app-users")}
              />
            </motion.div>
            <motion.div variants={stagger.child} className="col-span-2 sm:col-span-1">
              <KpiCard
                label="Push acceptance"
                icon="push"
                value={o.push.acceptanceRate == null ? "—" : <CountUp value={o.push.acceptanceRate} format={(n) => `${n.toFixed(1)}%`} />}
                footnote={
                  o.push.broadcastsInRange
                    ? `${fmtNumber(o.push.acceptedInRange)} accepted across ${o.push.broadcastsInRange} broadcast${o.push.broadcastsInRange === 1 ? "" : "s"}`
                    : "No broadcasts in this period"
                }
                onClick={() => navigate("/push")}
              />
            </motion.div>
          </motion.div>

          <motion.div variants={stagger.parent} initial="hidden" animate="show" className="grid gap-4 sm:gap-5 lg:grid-cols-3">
            <motion.div variants={stagger.child} className="min-w-0 lg:col-span-2 [&>section]:h-full">
              <TrendCard o={o} metric={metric} setMetric={setMetric} />
            </motion.div>
            <motion.div variants={stagger.child} className="min-w-0 [&>section]:h-full">
              <ReachCard o={o} />
            </motion.div>
          </motion.div>

          <motion.div variants={stagger.parent} initial="hidden" animate="show" className="grid gap-4 sm:gap-5 md:grid-cols-2 xl:grid-cols-3">
            <motion.div variants={stagger.child} className="min-w-0 [&>section]:h-full">
              <LoyaltyCard o={o} />
            </motion.div>
            <motion.div variants={stagger.child} className="min-w-0 [&>section]:h-full">
              <WishlistCard o={o} />
            </motion.div>
            <motion.div variants={stagger.child} className="min-w-0 md:col-span-2 xl:col-span-1 [&>section]:h-full">
              <ActivityCard o={o} />
            </motion.div>
          </motion.div>

          <section className="rounded-lg border border-dashed border-line-strong/70 px-4 py-4 sm:px-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="label-caps text-fg-subtle">Not measured</h2>
              <p className="text-xs text-fg-subtle">Shown as text, not numbers: the data needed is not recorded.</p>
            </div>
            <ul className="mt-3 grid gap-3 md:grid-cols-3 md:gap-0 md:divide-x md:divide-line-soft">
              {o.unavailable.map((u) => (
                <li key={u.metric} className="text-sm md:px-4 md:first:pl-0 md:last:pr-0">
                  <div className="font-medium text-fg">{u.metric}</div>
                  <div className="mt-0.5 text-fg-subtle">{u.reason}</div>
                </li>
              ))}
            </ul>
            <p className="mt-4 border-t border-line-soft pt-3 text-xs leading-relaxed text-fg-subtle">
              Revenue excludes refunded and voided orders (<span className="num">{fmtNumber(o.sales.refundedOrVoided)}</span> in this period)
              and counts only orders placed in the app. Accounts: <span className="num">{fmtNumber(o.accounts.total)}</span> rows, of which{" "}
              <span className="num">{fmtNumber(o.accounts.websiteOnly)}</span> website-only, <span className="num">{fmtNumber(o.accounts.admins)}</span>{" "}
              admin and <span className="num">{fmtNumber(o.accounts.deleted)}</span> deleted are not counted as app users.
            </p>
          </section>
        </div>
      )}
    </div>
  );
}
