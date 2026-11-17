import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import api from "../api/client";
import { getUserLoyalty } from "../api/admin";
import { useAsync } from "../lib/useAsync";
import { Drawer } from "../ui/Dialog";
import { Icon } from "../ui/Icon";
import { KpiCard } from "../ui/KpiCard";
import { Avatar, Badge, Card, CardHeader, EmptyState, ErrorState, KeyValue, PageHeader, SearchInput, Skeleton, Tabs, Segmented } from "../ui/primitives";
import { Pagination, SkeletonRows, TableFrame, TableMessage, THead, Td, Th, Tr, type SortDir } from "../ui/Table";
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

function MemberDrawer({ member, onClose }: { member: LoyaltyUser | null; onClose: () => void }) {
  const { data, error, loading, reload } = useAsync(() => (member ? getUserLoyalty(member.id) : Promise.resolve(null)), [member?.id]);
  return (
    <Drawer
      open={Boolean(member)}
      onClose={onClose}
      title={member?.name || member?.email || "Member"}
      subtitle={member?.name ? member.email : undefined}
    >
      {member ? (
        <div className="space-y-5">
          <div className="grid grid-cols-3 gap-3">
            {[
              { l: "Balance", v: data?.balance ?? member.totalPoints },
              { l: "Earned", v: member.totalEarned },
              { l: "Redeemed", v: member.totalSpent },
            ].map((x) => (
              <div key={x.l} className="rounded-md bg-ink-50 px-3 py-2.5">
                <div className="text-[12px] text-ink-500">{x.l}</div>
                <div className="mt-0.5 text-[18px] font-semibold tabular">{fmtNumber(x.v)}</div>
              </div>
            ))}
          </div>
          <KeyValue
            items={[
              { label: "Paid orders credited", value: fmtNumber(member.orderCount) },
              { label: "Last activity", value: fmtDateTime(member.lastActivity) },
            ]}
          />
          <div>
            <h3 className="mb-2 text-[13px] font-semibold text-ink-900">Ledger (latest 100)</h3>
            {loading && !data ? (
              <div className="space-y-2">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-10" />
                ))}
              </div>
            ) : error ? (
              <ErrorState compact message={error} onRetry={() => void reload()} />
            ) : !data || data.history.length === 0 ? (
              <EmptyState compact icon="loyalty" title="No point activity" />
            ) : (
              <ul className="divide-y divide-ink-100 rounded-md border border-ink-150">
                {data.history.map((h) => (
                  <li key={h.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-[13px]">
                    <div className="min-w-0">
                      <div className="truncate font-medium capitalize text-ink-900">{reasonLabel(h.reason)}</div>
                      <div className="text-[12px] text-ink-500">{fmtDateTime(h.createdAt)}</div>
                    </div>
                    <span className={`shrink-0 font-semibold tabular ${h.delta > 0 ? "text-success-700" : h.delta < 0 ? "text-danger-700" : "text-ink-500"}`}>
                      {h.delta > 0 ? "+" : ""}
                      {fmtNumber(h.delta)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <p className="text-[12px] text-ink-500">This is the same balance and history the customer sees on the Rewards screen in the app.</p>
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

  return (
    <div>
      <PageHeader
        title="Loyalty"
        description="Points customers earn on paid app orders (1 point per whole currency unit) and redeem in the app."
        actions={
          <Link to="/orders" className="inline-flex h-9 items-center gap-1.5 rounded-sm border border-ink-200 bg-surface px-3.5 text-[13.5px] font-medium text-ink-800 shadow-xs hover:bg-ink-50">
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
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard label="Points issued" icon="loyalty" loading={loading && !data} value={fmtNumber(stats?.totalPointsIssued)} footnote="All time" />
            <KpiCard
              label="Points redeemed"
              icon="gift"
              loading={loading && !data}
              value={fmtNumber(stats?.totalPointsRedeemed)}
              footnote={redemptionRate == null ? "All time" : `${redemptionRate.toFixed(1)}% of issued`}
            />
            <KpiCard label="Outstanding balance" icon="database" loading={loading && !data} value={fmtNumber(outstanding)} footnote={`${fmtNumber(withBalance)} members hold points`} />
            <KpiCard label="Members with activity" icon="users" loading={loading && !data} value={fmtNumber(activeCount)} footnote={`of ${fmtNumber(stats?.totalUsers)} accounts`} />
          </div>

          <Card padded={false}>
            <div className="p-5 pb-3">
              <CardHeader title="Top members" description="Highest current balances" />
            </div>
            {loading && !data ? (
              <div className="space-y-2 px-5 pb-5">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-10" />
                ))}
              </div>
            ) : !stats || stats.topEarners.length === 0 ? (
              <EmptyState compact icon="loyalty" title="No points issued yet" />
            ) : (
              <ol className="divide-y divide-ink-100 border-t border-ink-100">
                {stats.topEarners.map((m, i) => {
                  const full = data?.users.find((u) => u.id === m.id) ?? null;
                  return (
                    <li key={m.id}>
                      <button
                        type="button"
                        disabled={!full}
                        onClick={() => full && setOpen(full)}
                        className="flex w-full items-center gap-3 px-5 py-3 text-left transition-colors hover:bg-ink-50 disabled:cursor-default"
                      >
                        <span className="w-5 text-[12.5px] font-semibold text-ink-400 tabular">{i + 1}</span>
                        <Avatar name={m.name} email={m.email} size={30} />
                        <span className="min-w-0 flex-1 text-[13px]">
                          <span className="block truncate font-medium text-ink-900">{m.name || m.email}</span>
                          <span className="block truncate text-ink-500">{m.orderCount} paid order{m.orderCount === 1 ? "" : "s"}</span>
                        </span>
                        <span className="text-[14px] font-semibold tabular">{fmtNumber(m.totalPoints)} pts</span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            )}
          </Card>
        </div>
      ) : (
        <TableFrame
          toolbar={
            <>
              <SearchInput
                className="w-full sm:w-72"
                value={q}
                onChange={(v) => {
                  setQ(v);
                  setPage(1);
                }}
                placeholder="Search email or name"
                aria-label="Search members"
              />
              <div className="sm:ml-auto">
                <Segmented
                  size="sm"
                  label="Members shown"
                  value={onlyWithActivity}
                  onChange={(v) => {
                    setOnlyWithActivity(v);
                    setPage(1);
                  }}
                  options={[
                    { value: "active", label: "With points activity" },
                    { value: "all", label: "All accounts" },
                  ]}
                />
              </div>
            </>
          }
          footer={<Pagination page={page} pageSize={PAGE} total={members.length} onPage={setPage} label="members" />}
        >
          <THead>
            <Th>Member</Th>
            <Th align="right" sort={sortOf("totalPoints")} onSort={() => toggleSort("totalPoints")}>Balance</Th>
            <Th align="right" sort={sortOf("totalEarned")} onSort={() => toggleSort("totalEarned")} className="hidden sm:table-cell">Earned</Th>
            <Th align="right" sort={sortOf("totalSpent")} onSort={() => toggleSort("totalSpent")} className="hidden sm:table-cell">Redeemed</Th>
            <Th align="right" sort={sortOf("orderCount")} onSort={() => toggleSort("orderCount")} className="hidden md:table-cell">Orders</Th>
            <Th sort={sortOf("lastActivity")} onSort={() => toggleSort("lastActivity")} className="hidden lg:table-cell">Last activity</Th>
          </THead>
          <tbody>
            {loading && !data ? (
              <SkeletonRows cols={6} />
            ) : members.length === 0 ? (
              <TableMessage cols={6}>
                <EmptyState compact icon="loyalty" title="No members found" />
              </TableMessage>
            ) : (
              members.slice((page - 1) * PAGE, page * PAGE).map((u) => (
                <Tr key={u.id} onClick={() => setOpen(u)}>
                  <Td>
                    <div className="flex items-center gap-3">
                      <Avatar name={u.name} email={u.email} />
                      <div className="min-w-0">
                        <div className="truncate font-medium text-ink-900">{u.name || u.email}</div>
                        {u.name ? <div className="truncate text-[12.5px] text-ink-500">{u.email}</div> : null}
                      </div>
                    </div>
                  </Td>
                  <Td align="right">
                    <Badge tone={u.totalPoints > 0 ? "brand" : "neutral"}>{fmtNumber(u.totalPoints)} pts</Badge>
                  </Td>
                  <Td align="right" className="hidden text-success-700 sm:table-cell">+{fmtNumber(u.totalEarned)}</Td>
                  <Td align="right" className="hidden text-ink-600 sm:table-cell">{u.totalSpent ? `−${fmtNumber(u.totalSpent)}` : "0"}</Td>
                  <Td align="right" className="hidden md:table-cell">{fmtNumber(u.orderCount)}</Td>
                  <Td className="hidden whitespace-nowrap text-ink-500 lg:table-cell" title={fmtDate(u.lastActivity)}>{fmtRelative(u.lastActivity)}</Td>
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
