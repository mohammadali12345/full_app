import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  listAppUsers,
  getAppUsersSummary,
  runGiveawayDraw,
  listGiveawayHistory,
  downloadAppUsersCsv,
  downloadSelectedAppUsersCsv,
  downloadGiveawayCsv,
  type AppUserRow,
  type GiveawayDrawResult,
  type GiveawayHistoryRow,
} from "../api/appUsers";
import { apiErrorMessage } from "../lib/useAsync";
import { Dialog } from "../ui/Dialog";
import { AnimatePresence, motion } from "framer-motion";
import { Icon } from "../ui/Icon";
import { CountUp } from "../ui/CountUp";
import { cx } from "../ui/cx";
import { DUR, EASE } from "../ui/motion";
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardHeader,
  Checkbox,
  EmptyState,
  ErrorState,
  Field,
  IconButton,
  Input,
  KeyValue,
  Notice,
  PageHeader,
  SearchInput,
  Skeleton,
  Stat,
} from "../ui/primitives";
import { MobileSkeleton, Pagination, SkeletonRows, TableFrame, TableMessage, THead, Td, Th, Tr } from "../ui/Table";
import { useToast } from "../ui/toastContext";
import { fmtDate, fmtDateTime, fmtNumber, fmtRelative, platformLabel } from "../ui/format";

type SelectionMode = "selected" | "allEligible";

export default function AppUsers() {
  const toast = useToast();
  const [items, setItems] = useState<AppUserRow[]>([]);
  const [total, setTotal] = useState(0);
  const [totalEligible, setTotalEligible] = useState(0);
  const [page, setPage] = useState(1);
  const [limit] = useState(25);
  const [q, setQ] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");

  const [selectionMode, setSelectionMode] = useState<SelectionMode>("selected");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  /** Row snapshot for each selected id (persists across pagination/search). */
  const [selectedUsersById, setSelectedUsersById] = useState<Record<string, AppUserRow>>({});

  const [winnerCount, setWinnerCount] = useState(1);
  const [drawing, setDrawing] = useState(false);
  const [confirmDraw, setConfirmDraw] = useState(false);
  const [lastDraw, setLastDraw] = useState<GiveawayDrawResult | null>(null);
  const [history, setHistory] = useState<GiveawayHistoryRow[]>([]);

  const allEligibleMode = selectionMode === "allEligible";
  const participantCount = allEligibleMode ? totalEligible : selectedIds.size;

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const [list, summary, hist] = await Promise.all([
        listAppUsers({ page, limit, q: q || undefined }),
        getAppUsersSummary(),
        listGiveawayHistory(),
      ]);
      setItems(list.items);
      setTotal(list.total);
      setTotalEligible(summary.totalEligible);
      setHistory(hist);
      setLoadError("");
    } catch (e) {
      setLoadError(apiErrorMessage(e, "Failed to load app users"));
    } finally {
      setLoading(false);
    }
  }, [page, limit, q]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (allEligibleMode || items.length === 0) return;
    setSelectedUsersById((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const u of items) {
        if (selectedIds.has(u.id) && prev[u.id] !== u) {
          next[u.id] = u;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [items, selectedIds, allEligibleMode]);

  // Search as you type (debounced), still resetting to page 1.
  useEffect(() => {
    const t = window.setTimeout(() => {
      const next = searchInput.trim();
      if (next !== q) {
        setPage(1);
        setQ(next);
      }
    }, 350);
    return () => window.clearTimeout(t);
  }, [searchInput, q]);

  const onSearch = (e: FormEvent) => {
    e.preventDefault();
    setPage(1);
    setQ(searchInput.trim());
  };

  const pageAllSelected = useMemo(
    () => !allEligibleMode && items.length > 0 && items.every((u) => selectedIds.has(u.id)),
    [items, selectedIds, allEligibleMode]
  );
  const pageSomeSelected = useMemo(
    () => !allEligibleMode && items.some((u) => selectedIds.has(u.id)) && !pageAllSelected,
    [items, selectedIds, pageAllSelected, allEligibleMode]
  );

  const isRowChecked = (id: string) => allEligibleMode || selectedIds.has(id);

  const addSelectedUser = (user: AppUserRow) => {
    setSelectedIds((prev) => new Set(prev).add(user.id));
    setSelectedUsersById((prev) => ({ ...prev, [user.id]: user }));
  };
  const removeSelectedUser = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
    setSelectedUsersById((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };
  const toggleUser = (user: AppUserRow) => {
    if (allEligibleMode) return;
    if (selectedIds.has(user.id)) removeSelectedUser(user.id);
    else addSelectedUser(user);
  };
  const togglePageSelection = () => {
    if (allEligibleMode) return;
    if (pageAllSelected) for (const u of items) removeSelectedUser(u.id);
    else for (const u of items) addSelectedUser(u);
  };
  const selectAllEligible = () => {
    setSelectionMode("allEligible");
    setSelectedIds(new Set());
    setSelectedUsersById({});
  };
  const clearSelection = () => {
    setSelectionMode("selected");
    setSelectedIds(new Set());
    setSelectedUsersById({});
  };

  const exportDisabled = participantCount === 0;
  const handleExportCsv = async () => {
    if (exportDisabled) return;
    try {
      if (allEligibleMode) {
        await downloadAppUsersCsv();
        return;
      }
      const rows = [...selectedIds].map((id) => selectedUsersById[id]).filter((u): u is AppUserRow => Boolean(u));
      downloadSelectedAppUsersCsv(rows);
    } catch (e) {
      toast({ tone: "error", title: "Export failed", detail: apiErrorMessage(e) });
    }
  };

  const drawDisabled = drawing || participantCount === 0 || winnerCount < 1 || winnerCount > participantCount;

  const handleDraw = async () => {
    if (drawDisabled) return;
    setDrawing(true);
    setError("");
    try {
      const result =
        selectionMode === "allEligible"
          ? await runGiveawayDraw({ selectionMode: "allEligible", winnerCount })
          : await runGiveawayDraw({ selectionMode: "selected", selectedUserIds: [...selectedIds], winnerCount });
      setLastDraw(result);
      setConfirmDraw(false);
      toast({ tone: "success", title: `Drew ${result.winnerCount} winner${result.winnerCount === 1 ? "" : "s"}`, detail: `From ${fmtNumber(result.eligibleCount)} participants` });
      await load();
    } catch (err: unknown) {
      setError(apiErrorMessage(err, "Giveaway draw failed"));
      setConfirmDraw(false);
    } finally {
      setDrawing(false);
    }
  };

  const exportButtonLabel = allEligibleMode
    ? `Export all ${fmtNumber(totalEligible)}`
    : selectedIds.size > 0
      ? `Export ${fmtNumber(selectedIds.size)} selected`
      : "Export selected";


  const showSkeleton = loading && items.length === 0;
  const emptyTitle = q ? "No users match this search" : "No app users yet";

  return (
    <div>
      <PageHeader
        eyebrow="Audience · mobile app"
        title="App users"
        description="Customers who signed up or signed in through the FaceShine app. Website-only customers (created by Shopify order webhooks) are not listed."
        actions={
          <Button icon="download" onClick={() => void handleExportCsv()} disabled={exportDisabled}>
            {exportButtonLabel}
          </Button>
        }
      />

      {/* Summary strip: real counts from the server, hairline-separated. */}
      <Card lit hero padded={false} className="mb-5">
        <div className="grid grid-cols-2 sm:grid-cols-3">
          <div className="p-4 sm:p-5">
            {loading && !totalEligible ? (
              <StatSkeleton label="Eligible app users" />
            ) : (
              <Stat label="Eligible app users" value={<CountUp value={totalEligible} format={fmtNumber} />} hint="Signed up in the app, not deleted" />
            )}
          </div>
          <div className="border-l border-line-soft p-4 sm:p-5">
            {loading && !total && !q ? (
              <StatSkeleton label="Listed" />
            ) : (
              <Stat label={q ? "Matching search" : "Listed"} value={<CountUp value={total} format={fmtNumber} />} hint={q ? `for “${q}”` : "All eligible accounts"} />
            )}
          </div>
          <div className="col-span-2 border-t border-line-soft p-4 sm:col-span-1 sm:border-l sm:border-t-0 sm:p-5">
            <Stat
              label="Giveaway draws"
              value={<CountUp value={history.length} format={fmtNumber} />}
              hint={history[0] ? `Last ${fmtRelative(history[0].drawnAt)}` : "None yet"}
            />
          </div>
        </div>
      </Card>

      {error ? (
        <Notice tone="danger" className="mb-4">
          {error}
        </Notice>
      ) : null}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_344px]">
        <TableFrame
          toolbar={
            <div className="flex w-full flex-col gap-2.5 md:flex-row md:items-center md:justify-between">
              <form onSubmit={onSearch} className="w-full md:w-72">
                <SearchInput value={searchInput} onChange={setSearchInput} placeholder="Search name or email" aria-label="Search app users" />
              </form>
              <div className="flex flex-wrap items-center gap-1.5">
                {participantCount > 0 ? (
                  <Badge tone={allEligibleMode ? "dark" : "brand"} dot>
                    {allEligibleMode ? `All ${fmtNumber(totalEligible)} eligible` : `${fmtNumber(selectedIds.size)} selected`}
                  </Badge>
                ) : null}
                <Button size="sm" variant="ghost" icon="users" onClick={selectAllEligible} disabled={totalEligible === 0 || allEligibleMode}>
                  Select all eligible
                </Button>
                <Button size="sm" variant="ghost" onClick={clearSelection} disabled={participantCount === 0}>
                  Clear
                </Button>
              </div>
            </div>
          }
          footer={<Pagination page={page} pageSize={limit} total={total} onPage={setPage} label="users" />}
          mobile={
            showSkeleton ? (
              <MobileSkeleton />
            ) : loadError ? (
              <ErrorState compact message={loadError} onRetry={() => void load()} />
            ) : items.length === 0 ? (
              <EmptyState compact icon="users" title={emptyTitle} description={q ? "Try another name or email." : undefined} />
            ) : (
              <ul className="divide-y divide-line-soft" aria-label="App users">
                {!allEligibleMode ? (
                  <li className="flex items-center gap-3 bg-sunken/60 px-4 py-2.5 text-sm text-fg-subtle">
                    <Checkbox
                      label="Select current page"
                      checked={pageAllSelected}
                      indeterminate={pageSomeSelected}
                      onChange={togglePageSelection}
                      disabled={loading || items.length === 0}
                    />
                    Select this page
                  </li>
                ) : null}
                {items.map((u) => {
                  const checked = isRowChecked(u.id);
                  return (
                    <li key={u.id} className={cx(!allEligibleMode && selectedIds.has(u.id) && "bg-selected")}>
                      <label className={cx("flex gap-3 px-4 py-3.5", allEligibleMode ? "cursor-default" : "cursor-pointer active:bg-hover")}>
                        <span className="pt-1">
                          <Checkbox label={`Select ${u.email}`} checked={checked} onChange={() => toggleUser(u)} disabled={allEligibleMode} />
                        </span>
                        <Avatar name={u.name} email={u.email} size={32} />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-baseline justify-between gap-3">
                            <span className="truncate font-medium text-fg">{u.name || u.email}</span>
                            <span className="num shrink-0 text-xs text-fg-subtle">{fmtDate(u.createdAt)}</span>
                          </span>
                          {u.name ? <span className="block truncate text-sm text-fg-subtle">{u.email}</span> : null}
                          <span className="mt-2 flex flex-wrap gap-1.5">
                            <ShopifyBadge long linked={u.shopifyLinked} />
                            <DeviceBadges platforms={u.devicePlatforms} />
                          </span>
                        </span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )
          }
        >
          <THead>
            <Th className="w-10">
              <span title={allEligibleMode ? "Clear selection first to select individual users or the current page" : undefined}>
                <Checkbox
                  label="Select current page"
                  checked={allEligibleMode ? true : pageAllSelected}
                  indeterminate={pageSomeSelected}
                  onChange={togglePageSelection}
                  disabled={loading || items.length === 0 || allEligibleMode}
                />
              </span>
            </Th>
            <Th>Customer</Th>
            <Th>Shopify</Th>
            <Th>Devices</Th>
            <Th align="right">Joined</Th>
            <Th align="right" className="hidden 2xl:table-cell">
              Updated
            </Th>
          </THead>
          <tbody className={cx("transition-opacity duration-150", loading && items.length > 0 && "opacity-55")}>
            {showSkeleton ? (
              <SkeletonRows cols={6} />
            ) : loadError ? (
              <TableMessage cols={6}>
                <ErrorState compact message={loadError} onRetry={() => void load()} />
              </TableMessage>
            ) : items.length === 0 ? (
              <TableMessage cols={6}>
                <EmptyState compact icon="users" title={emptyTitle} description={q ? "Try another name or email." : undefined} />
              </TableMessage>
            ) : (
              items.map((u) => (
                <Tr key={u.id} selected={!allEligibleMode && selectedIds.has(u.id)}>
                  <Td>
                    <Checkbox label={`Select ${u.email}`} checked={isRowChecked(u.id)} onChange={() => toggleUser(u)} disabled={allEligibleMode} />
                  </Td>
                  <Td className="max-w-[320px]">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Avatar name={u.name} email={u.email} size={28} />
                      <div className="min-w-0">
                        {u.name ? <div className="truncate font-medium text-fg">{u.name}</div> : null}
                        <div className={u.name ? "truncate text-xs text-fg-subtle" : "truncate font-medium text-fg"}>{u.email}</div>
                      </div>
                    </div>
                  </Td>
                  <Td>
                    <ShopifyBadge linked={u.shopifyLinked} />
                  </Td>
                  <Td>
                    <DeviceBadges platforms={u.devicePlatforms} />
                  </Td>
                  <Td align="right" className="num whitespace-nowrap text-fg-muted" title={fmtDateTime(u.createdAt)}>
                    {fmtDate(u.createdAt)}
                  </Td>
                  <Td align="right" className="hidden whitespace-nowrap text-fg-subtle 2xl:table-cell">
                    {fmtRelative(u.updatedAt)}
                  </Td>
                </Tr>
              ))
            )}
          </tbody>
        </TableFrame>

        <div id="giveaway" className="scroll-mt-24 space-y-5 xl:sticky xl:top-[84px] xl:self-start">
          <Card lit padded={false}>
            <div className="p-4 sm:p-5">
              <CardHeader eyebrow="Giveaway" title="Draw winners" description="Random winners from the selected participants, drawn on the server." />
              <div className="mt-4 flex items-end justify-between gap-3 rounded-md border border-line-soft bg-sunken px-3.5 py-3">
                <div className="min-w-0">
                  <div className="label-caps text-fg-subtle">Participants</div>
                  <div className="figure mt-1.5 text-[28px] leading-none text-fg">
                    <CountUp value={participantCount} format={fmtNumber} />
                  </div>
                  <div className="mt-1.5 text-xs text-fg-subtle">
                    {allEligibleMode ? "All eligible app users" : participantCount ? "Selected in the table" : "Select users, or select all eligible"}
                  </div>
                </div>
                <Icon name="gift" size={22} className="mb-1 shrink-0 text-accent" />
              </div>
              <div className="mt-4 flex items-end gap-2.5">
                <Field label="Winners" htmlFor="giveaway-winners" className="flex-1">
                  <Input
                    id="giveaway-winners"
                    type="number"
                    min={1}
                    max={Math.max(1, participantCount)}
                    value={winnerCount}
                    onChange={(e) => setWinnerCount(Math.max(1, Number(e.target.value) || 1))}
                    aria-invalid={winnerCount > participantCount && participantCount > 0}
                    className="num"
                  />
                </Field>
                <Button variant="primary" icon="gift" disabled={drawDisabled} onClick={() => setConfirmDraw(true)}>
                  Draw
                </Button>
              </div>
              {winnerCount > participantCount && participantCount > 0 ? (
                <p className="mt-2 flex items-center gap-1.5 text-sm text-danger-700">
                  <Icon name="alert" size={13} /> More winners than participants.
                </p>
              ) : null}
              <p className="mt-3 text-xs leading-relaxed text-fg-subtle">
                Only eligible app users can win (selected IDs that are not eligible are ignored). The draw is recorded; no customer data is
                changed.
              </p>
            </div>

            <AnimatePresence initial={false}>
              {lastDraw ? (
                <motion.div
                  key={lastDraw.drawId}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: DUR.base, ease: EASE.out }}
                  className="lit-hero border-t border-brand-600/30 bg-brand-50 p-4 sm:p-5"
                  data-testid="giveaway-result"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 font-display text-md font-semibold text-fg">
                      <Icon name="trophy" size={16} className="text-accent" /> Winners
                    </span>
                    <Button size="sm" variant="ghost" icon="download" onClick={() => void downloadGiveawayCsv(lastDraw.drawId)}>
                      CSV
                    </Button>
                  </div>
                  <ol className="mt-2.5 space-y-2">
                    {lastDraw.winners.map((w, i) => (
                      <li key={w.email} className="flex items-center gap-2.5 text-base">
                        <span className="num w-5 shrink-0 text-xs text-fg-subtle">{String(i + 1).padStart(2, "0")}</span>
                        <Avatar name={w.name} email={w.email} size={24} />
                        <span className="min-w-0 truncate">
                          <span className="font-medium text-fg">{w.name || "—"}</span> <span className="text-fg-subtle">{w.email}</span>
                        </span>
                      </li>
                    ))}
                  </ol>
                  <p className="mt-3 text-xs text-fg-muted">
                    <span className="num">{fmtNumber(lastDraw.winnerCount)}</span> of <span className="num">{fmtNumber(lastDraw.eligibleCount)}</span>{" "}
                    participants · <span className="num">{fmtDateTime(lastDraw.drawnAt)}</span>
                  </p>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </Card>

          <Card padded={false}>
            <div className="px-4 pb-3 pt-4 sm:px-5 sm:pt-5">
              <CardHeader eyebrow="Record" title="Draw history" />
            </div>
            {history.length === 0 ? (
              <p className="border-t border-line-soft px-4 py-5 text-sm text-fg-subtle sm:px-5">No draws yet.</p>
            ) : (
              <ul className="divide-y divide-line-soft border-t border-line-soft">
                {history.map((h) => (
                  <li key={h.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                    <div className="min-w-0 flex-1">
                      <div className="text-base font-medium text-fg">
                        <span className="num">{h.winnerCount}</span> winner{h.winnerCount === 1 ? "" : "s"} ·{" "}
                        <span className="num">{fmtNumber(h.eligibleCount)}</span> participants
                      </div>
                      <div className="truncate text-xs text-fg-subtle">
                        <span className="num">{fmtDateTime(h.drawnAt)}</span> · {h.winners.map((w) => w.name || w.email).join(", ")}
                      </div>
                    </div>
                    <IconButton icon="download" label="Export winners CSV" onClick={() => void downloadGiveawayCsv(h.id)} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      {/* Below xl the giveaway panel sits under the list: a floating bar keeps the selection in reach. */}
      <AnimatePresence>
        {participantCount > 0 ? (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: DUR.base, ease: EASE.out }}
            className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+5.25rem)] z-30 mx-auto flex max-w-md items-center justify-between gap-3 rounded-xl border border-line bg-raised/95 py-2 pl-4 pr-2 shadow-pop backdrop-blur-md lg:bottom-5 lg:left-[calc(252px+1rem)] xl:hidden"
          >
            <span className="text-sm text-fg">
              <span className="num font-semibold">{fmtNumber(participantCount)}</span> {allEligibleMode ? "eligible users" : "selected"}
            </span>
            <Button size="sm" variant="primary" iconRight="arrowDown" onClick={() => document.getElementById("giveaway")?.scrollIntoView({ behavior: "smooth" })}>
              Giveaway
            </Button>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <Dialog
        open={confirmDraw}
        onClose={() => !drawing && setConfirmDraw(false)}
        dismissable={!drawing}
        size="sm"
        title="Run the giveaway draw?"
        description="Winners are chosen randomly on the server and the draw is saved in the history."
        footer={
          <>
            <Button onClick={() => setConfirmDraw(false)} disabled={drawing}>
              Cancel
            </Button>
            <Button variant="primary" onClick={() => void handleDraw()} loading={drawing} data-autofocus>
              Draw {winnerCount} winner{winnerCount === 1 ? "" : "s"}
            </Button>
          </>
        }
      >
        <KeyValue
          className="rounded-md border border-line-soft bg-sunken px-3.5"
          items={[
            { label: "Participants", value: <span className="num">{fmtNumber(participantCount)}</span> },
            { label: "Pool", value: allEligibleMode ? "All eligible app users" : "Selected users" },
            { label: "Winners", value: <span className="num">{winnerCount}</span> },
          ]}
        />
      </Dialog>
    </div>
  );
}

function StatSkeleton({ label }: { label: string }) {
  return (
    <div>
      <div className="label-caps text-fg-subtle">{label}</div>
      <Skeleton className="mt-2.5 h-7 w-20" />
      <Skeleton className="mt-2.5 h-3 w-32" />
    </div>
  );
}

function ShopifyBadge({ linked, long }: { linked: boolean; long?: boolean }) {
  return linked ? (
    <Badge tone="success" dot>
      {long ? "Shopify linked" : "Linked"}
    </Badge>
  ) : (
    <Badge>Not linked</Badge>
  );
}

function DeviceBadges({ platforms }: { platforms: string[] }) {
  if (!platforms.length) return <span className="text-sm text-fg-subtle">No device</span>;
  return (
    <span className="flex flex-wrap gap-1">
      {platforms.map((p) => (
        <Badge key={p} tone="neutral">
          <Icon name="phone" size={12} />
          {platformLabel(p)}
        </Badge>
      ))}
    </span>
  );
}
