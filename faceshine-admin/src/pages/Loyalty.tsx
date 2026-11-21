import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import api from "../api/client";
import { getUserLoyalty } from "../api/admin";
import { useAsync } from "../lib/useAsync";
import { Drawer } from "../ui/Dialog";
import { Icon } from "../ui/Icon";
import { CountUp } from "../ui/CountUp";
import { cx } from "../ui/cx";
import { stagger } from "../ui/motion";
import {
  Avatar,
  Badge,
  Card,
  CardHeader,
  EmptyState,
  ErrorState,
  KeyValue,
  Meter,
  PageHeader,
  SearchInput,
  Segmented,
  Skeleton,
  Stat,
  Tabs,
} from "../ui/primitives";
import { buttonClass } from "../ui/buttonStyles";
import { MobileList, MobileRow, MobileSkeleton, Pagination, SkeletonRows, TableFrame, TableMessage, THead, Td, Th, Tr, type SortDir } from "../ui/Table";
import { sortRows } from "../ui/sort";
import { fmtDate, fmtDateTime, fmtNumber, fmtRelative } from "../ui/format";

interface LoyaltyUser {
  id: string;
  email: string;
  name?: string | null;
  totalPoints: number;
  totalEarned: number;
  totalSpent: number;
  lastActivity: string;
  orderCount: number;
}
interface LoyaltyStats {
  totalUsers: number;
  totalPointsIssued: number;
  totalPointsRedeemed: number;
  averagePointsPerUser: number;
  topEarners: Array<{ id: string; email: string; name?: string | null; totalPoints: number; orderCount: number }>;
}

type Tab = "overview" | "members";
type SortKey = "totalPoints" | "totalEarned" | "totalSpent" | "orderCount" | "lastActivity";
const PAGE = 25;

function reasonLabel(reason: string) {
  if (reason === "order_paid") return "Order paid";
  if (reason === "order_cancelled") return "Order cancelled";
  if (reason === "redeem" || reason.startsWith("redeem")) return "Redeemed";
  return reason.replace(/_/g, " ");
}

const pts = (n: number | null | undefined) => `${fmtNumber(n)} pts`;

function MemberDrawer({ member, onClose }: { member: LoyaltyUser | null; onClose: () => void }) {
  const { data, error, loading, reload } = useAsync(() => (member ? getUserLoyalty(member.id) : Promise.resolve(null)), [member?.id]);
  const balance = data?.balance ?? member?.totalPoints ?? 0;
  return (
    <Drawer open={Boolean(member)} onClose={onClose} title={member?.name || member?.email || "Member"} subtitle={member?.name ? member.email : undefined}>
      {member ? (
        <div className="space-y-6">
          <div className="lit-hero -mx-5 -mt-5 border-b border-line-soft px-5 pb-5 pt-5">
            <div className="label-caps text-fg-subtle">Current balance</div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="figure text-4xl leading-none text-fg">{fmtNumber(balance)}</span>
              <span className="text-base text-fg-subtle">points</span>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-4 border-t border-line-soft pt-4">
              <div>
                <dt className="label-caps text-fg-subtle">Earned</dt>
                <dd className="num mt-1 text-lg font-medium text-success-700">+{fmtNumber(member.totalEarned)}</dd>
              </div>
              <div>
                <dt className="label-caps text-fg-subtle">Redeemed</dt>
                <dd className="num mt-1 text-lg font-medium text-fg">{member.totalSpent ? `−${fmtNumber(member.totalSpent)}` : "0"}</dd>
              </div>
            </dl>
          </div>

          <KeyValue
            items={[
              { label: "Paid orders credited", value: <span className="num">{fmtNumber(member.orderCount)}</span> },
              { label: "Last activity", value: <span className="num">{fmtDateTime(member.lastActivity)}</span> },
            ]}
          />

          <section>
            <h3 className="label-caps mb-2.5 text-fg-subtle">Ledger (latest 100)</h3>
            {loading && !data ? (
              <div className="space-y-2">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-11" />
                ))}
              </div>
            ) : error ? (
              <ErrorState compact message={error} onRetry={() => void reload()} />
            ) : !data || data.history.length === 0 ? (
              <EmptyState compact icon="loyalty" title="No point activity" />
            ) : (
              <ul className="divide-y divide-line-soft rounded-md border border-line">
                {data.history.map((h) => (
                  <li key={h.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-base">
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={cx(
                          "flex h-7 w-7 shrink-0 items-center justify-center rounded-full ring-1 ring-inset",
                          h.delta > 0 ? "bg-success-50 text-success-700 ring-success-500/25" : "bg-sunken text-fg-muted ring-line"
                        )}
                        aria-hidden
                      >
                        <Icon name={h.delta > 0 ? "arrowUp" : "arrowDown"} size={13} strokeWidth={2.2} />
                      </span>
                      <div className="min-w-0">
                        <div className="truncate font-medium capitalize text-fg">{reasonLabel(h.reason)}</div>
                        <div className="num text-xs text-fg-subtle">{fmtDateTime(h.createdAt)}</div>
                      </div>
                    </div>
                    <span className={cx("num shrink-0 font-semibold", h.delta > 0 ? "text-success-700" : h.delta < 0 ? "text-danger-700" : "text-fg-subtle")}>
                      {h.delta > 0 ? "+" : ""}
                      {fmtNumber(h.delta)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <p className="text-xs text-fg-subtle">This is the same balance and history the customer sees on the Rewards screen in the app.</p>
        </div>
      ) : null}
    </Drawer>
  );
}

export default function Loyalty() {
  const [params, setParams] = useSearchParams();
  const tab: Tab = params.get("tab") === "members" ? "members" : "overview";
  const setTab = (t: Tab) => setParams(t === "overview" ? {} : { tab: t }, { replace: true });

  const { data, error, loading, reload } = useAsync(
    () =>
      Promise.all([api.get<LoyaltyUser[]>("/admin/loyalty/users"), api.get<LoyaltyStats>("/admin/loyalty/stats")]).then(([u, s]) => ({
        users: u.data,
        stats: s.data,
      })),
    []
  );

  const [q, setQ] = useState("");
  const [onlyWithActivity, setOnlyWithActivity] = useState<"active" | "all">("active");
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({ key: "totalPoints", dir: "desc" });
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<LoyaltyUser | null>(null);

  const members = useMemo(() => {
    const term = q.trim().toLowerCase();
    const rows = (data?.users ?? []).filter(
      (u) =>
        (onlyWithActivity === "all" || u.totalEarned > 0 || u.totalSpent > 0) &&
        (!term || u.email.toLowerCase().includes(term) || (u.name ?? "").toLowerCase().includes(term))
    );
    return sortRows(rows, (u) => (sort.key === "lastActivity" ? new Date(u.lastActivity).getTime() : u[sort.key]), sort.dir);
  }, [data, q, sort, onlyWithActivity]);
  const activeCount = useMemo(() => (data?.users ?? []).filter((u) => u.totalEarned > 0 || u.totalSpent > 0).length, [data]);
  const withBalance = useMemo(() => (data?.users ?? []).filter((u) => u.totalPoints > 0).length, [data]);
  const outstanding = useMemo(() => (data?.users ?? []).reduce((s, u) => s + u.totalPoints, 0), [data]);

  const toggleSort = (key: SortKey) => {
    setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: "desc" }));
    setPage(1);
  };
  const sortOf = (key: SortKey) => (sort.key === key ? sort.dir : null);
  const stats = data?.stats;
  const redemptionRate = stats && stats.totalPointsIssued > 0 ? (stats.totalPointsRedeemed / stats.totalPointsIssued) * 100 : null;
  const pageRows = members.slice((page - 1) * PAGE, page * PAGE);
  const topMax = stats?.topEarners[0]?.totalPoints ?? 0;
  const firstLoad = loading && !data;

  return (
    <div>
      <PageHeader
        eyebrow="Rewards · 1 point per whole currency unit"
        title="Loyalty"
        description="Points customers earn on paid app orders and redeem in the app."
        actions={
          <Link to="/orders" className={buttonClass("secondary")}>
            <Icon name="orders" size={16} /> Point-earning orders
          </Link>
        }
      />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: "overview", label: "Overview" },
          { value: "members", label: "Members", count: data ? activeCount : undefined },
        ]}
      />

      {error && !data ? (
        <Card>
          <ErrorState message={error} onRetry={() => void reload()} />
        </Card>
      ) : tab === "overview" ? (
        <div className="space-y-4 sm:space-y-5">
          {/* Points economy: one lit strip. Redemption share is a real ratio of two server totals. */}
          <Card lit hero padded={false}>
            <div className="grid grid-cols-2 xl:grid-cols-4">
              {[
                {
                  k: "Points issued",
                  v: stats?.totalPointsIssued,
                  hint: "All time",
                },
                {
                  k: "Points redeemed",
                  v: stats?.totalPointsRedeemed,
                  hint: redemptionRate == null ? "All time" : `${redemptionRate.toFixed(1)}% of issued`,
                },
                {
                  k: "Outstanding balance",
                  v: data ? outstanding : undefined,
                  hint: `${fmtNumber(withBalance)} members hold points`,
                },
                {
                  k: "Members with activity",
                  v: data ? activeCount : undefined,
                  hint: `of ${fmtNumber(stats?.totalUsers)} accounts`,
                },
              ].map((s, i) => (
                <div
                  key={s.k}
                  className={cx("border-line-soft p-4 sm:p-5", i % 2 === 1 && "border-l", i >= 2 && "border-t xl:border-t-0", i === 2 && "xl:border-l")}
                >
                  {firstLoad || s.v == null ? (
                    <div>
                      <div className="label-caps text-fg-subtle">{s.k}</div>
                      <Skeleton className="mt-2.5 h-7 w-24" />
                      <Skeleton className="mt-2.5 h-3 w-28" />
                    </div>
                  ) : (
                    <Stat label={s.k} value={<CountUp value={s.v} format={fmtNumber} />} hint={s.hint} />
                  )}
                </div>
              ))}
            </div>
            {redemptionRate != null ? (
              <div className="border-t border-line-soft px-4 py-3.5 sm:px-5">
                <div className="mb-2 flex items-baseline justify-between text-sm">
                  <span className="text-fg-subtle">Redeemed share of issued points</span>
                  <span className="num font-medium text-fg">{redemptionRate.toFixed(1)}%</span>
                </div>
                <Meter value={redemptionRate} max={100} lit label={`${redemptionRate.toFixed(1)}% of issued points redeemed`} />
              </div>
            ) : null}
          </Card>

          <Card lit padded={false}>
            <div className="flex flex-wrap items-end justify-between gap-2 p-4 pb-3 sm:p-5 sm:pb-3">
              <CardHeader eyebrow="Leaderboard" title="Top members" description="Highest current balances" />
              <button type="button" onClick={() => setTab("members")} className="group inline-flex items-center gap-1 text-sm font-medium text-fg-muted hover:text-fg">
                All members <Icon name="arrowRight" size={13} className="transition-transform group-hover:translate-x-0.5" />
              </button>
            </div>
            {firstLoad ? (
              <div className="space-y-2 px-4 pb-5 sm:px-5">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-11" />
                ))}
              </div>
            ) : !stats || stats.topEarners.length === 0 ? (
              <EmptyState compact icon="loyalty" title="No points issued yet" />
            ) : (
              <motion.ol variants={stagger.parent} initial="hidden" animate="show" className="divide-y divide-line-soft border-t border-line-soft">
                {stats.topEarners.map((m, i) => {
                  const full = data?.users.find((u) => u.id === m.id) ?? null;
                  return (
                    <motion.li key={m.id} variants={stagger.child}>
                      <button
                        type="button"
                        disabled={!full}
                        onClick={() => full && setOpen(full)}
                        className="group flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-hover focus-visible:bg-hover disabled:cursor-default sm:px-5"
                      >
                        <span className={cx("num w-6 shrink-0 text-sm", i === 0 ? "font-semibold text-accent" : "text-fg-subtle")}>{String(i + 1).padStart(2, "0")}</span>
                        <Avatar name={m.name} email={m.email} size={30} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-base font-medium text-fg">{m.name || m.email}</span>
                          <span className="mt-1.5 hidden max-w-[260px] sm:block">
                            <Meter value={m.totalPoints} max={topMax} lit={i === 0} />
                          </span>
                          <span className="block truncate text-sm text-fg-subtle sm:hidden">
                            {m.orderCount} paid order{m.orderCount === 1 ? "" : "s"}
                          </span>
                        </span>
                        <span className="hidden shrink-0 text-sm text-fg-subtle md:block">
                          <span className="num">{m.orderCount}</span> paid order{m.orderCount === 1 ? "" : "s"}
                        </span>
                        <span className="num w-24 shrink-0 text-right text-md font-semibold text-fg">{pts(m.totalPoints)}</span>
                      </button>
                    </motion.li>
                  );
                })}
              </motion.ol>
            )}
          </Card>
        </div>
      ) : (
        <TableFrame
          toolbar={
            <div className="flex w-full flex-col gap-2.5 md:flex-row md:items-center md:justify-between">
              <SearchInput
                className="w-full md:w-72"
                value={q}
                onChange={(v) => {
                  setQ(v);
                  setPage(1);
                }}
                placeholder="Search email or name"
                aria-label="Search members"
              />
              <Segmented
                size="sm"
                label="Members shown"
                value={onlyWithActivity}
                onChange={(v) => {
                  setOnlyWithActivity(v);
                  setPage(1);
                }}
                options={[
                  { value: "active", label: "With activity" },
                  { value: "all", label: "All accounts" },
                ]}
              />
            </div>
          }
          footer={<Pagination page={page} pageSize={PAGE} total={members.length} onPage={setPage} label="members" />}
          mobile={
            firstLoad ? (
              <MobileSkeleton />
            ) : members.length === 0 ? (
              <EmptyState compact icon="loyalty" title="No members found" />
            ) : (
              <>
                <div className="flex items-center justify-between gap-3 border-b border-line-soft bg-sunken/60 px-4 py-2 text-sm text-fg-subtle">
                  <span>Sorted by</span>
                  <Segmented
                    size="sm"
                    label="Sort members"
                    value={sort.key === "lastActivity" ? "lastActivity" : "totalPoints"}
                    onChange={(k) => setSort({ key: k, dir: "desc" })}
                    options={[
                      { value: "totalPoints", label: "Balance" },
                      { value: "lastActivity", label: "Recent" },
                    ]}
                  />
                </div>
                <MobileList label="Loyalty members">
                  {pageRows.map((u) => (
                    <MobileRow
                      key={u.id}
                      onClick={() => setOpen(u)}
                      leading={<Avatar name={u.name} email={u.email} size={32} />}
                      title={u.name || u.email}
                      figure={pts(u.totalPoints)}
                      subtitle={u.name ? u.email : `Active ${fmtRelative(u.lastActivity)}`}
                      meta={
                        <>
                          <Badge tone="success">+{fmtNumber(u.totalEarned)}</Badge>
                          {u.totalSpent ? <Badge>−{fmtNumber(u.totalSpent)}</Badge> : null}
                          <span className="text-xs text-fg-subtle">
                            <span className="num">{u.orderCount}</span> order{u.orderCount === 1 ? "" : "s"}
                          </span>
                        </>
                      }
                    />
                  ))}
                </MobileList>
              </>
            )
          }
        >
          <THead>
            <Th>Member</Th>
            <Th align="right" sort={sortOf("totalPoints")} onSort={() => toggleSort("totalPoints")}>
              Balance
            </Th>
            <Th align="right" sort={sortOf("totalEarned")} onSort={() => toggleSort("totalEarned")}>
              Earned
            </Th>
            <Th align="right" sort={sortOf("totalSpent")} onSort={() => toggleSort("totalSpent")}>
              Redeemed
            </Th>
            <Th align="right" sort={sortOf("orderCount")} onSort={() => toggleSort("orderCount")} className="hidden lg:table-cell">
              Orders
            </Th>
            <Th align="right" sort={sortOf("lastActivity")} onSort={() => toggleSort("lastActivity")} className="hidden lg:table-cell">
              Last activity
            </Th>
          </THead>
          <tbody className={cx("transition-opacity duration-150", loading && data && "opacity-55")}>
            {firstLoad ? (
              <SkeletonRows cols={6} />
            ) : members.length === 0 ? (
              <TableMessage cols={6}>
                <EmptyState compact icon="loyalty" title="No members found" />
              </TableMessage>
            ) : (
              pageRows.map((u) => (
                <Tr key={u.id} onClick={() => setOpen(u)} label={`Member ${u.name || u.email}`}>
                  <Td className="max-w-[320px]">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Avatar name={u.name} email={u.email} size={28} />
                      <div className="min-w-0">
                        <div className="truncate font-medium text-fg">{u.name || u.email}</div>
                        {u.name ? <div className="truncate text-xs text-fg-subtle">{u.email}</div> : null}
                      </div>
                    </div>
                  </Td>
                  <Td align="right">
                    <span className={cx("num font-semibold", u.totalPoints > 0 ? "text-fg" : "text-fg-subtle")}>{fmtNumber(u.totalPoints)}</span>
                  </Td>
                  <Td align="right" className="num text-success-700">
                    +{fmtNumber(u.totalEarned)}
                  </Td>
                  <Td align="right" className="num text-fg-muted">
                    {u.totalSpent ? `−${fmtNumber(u.totalSpent)}` : "0"}
                  </Td>
                  <Td align="right" className="num hidden lg:table-cell">
                    {fmtNumber(u.orderCount)}
                  </Td>
                  <Td align="right" className="hidden whitespace-nowrap text-fg-subtle lg:table-cell" title={fmtDate(u.lastActivity)}>
                    {fmtRelative(u.lastActivity)}
                  </Td>
                </Tr>
              ))
            )}
          </tbody>
        </TableFrame>
      )}

      <MemberDrawer member={open} onClose={() => setOpen(null)} />
    </div>
  );
}
