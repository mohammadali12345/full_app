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
import { Icon } from "../ui/Icon";
import { KpiCard } from "../ui/KpiCard";
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardHeader,
  Checkbox,
  EmptyState,
  ErrorState,
  Input,
  Notice,
  PageHeader,
  SearchInput,
} from "../ui/primitives";
import { Pagination, SkeletonRows, TableFrame, TableMessage, THead, Td, Th, Tr } from "../ui/Table";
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


  return (
    <div>
      <PageHeader
        title="App users"
        description="Customers who signed up or signed in through the FaceShine mobile app. Website-only customers (created by Shopify order webhooks) are not listed."
        actions={
          <Button icon="download" onClick={() => void handleExportCsv()} disabled={exportDisabled}>
            {exportButtonLabel}
          </Button>
        }
      />

      <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard label="Eligible app users" icon="users" value={fmtNumber(totalEligible)} loading={loading && !totalEligible} footnote="Signed up in the app, not deleted" />
        <KpiCard label={q ? "Matching search" : "Listed"} icon="search" value={fmtNumber(total)} loading={loading && !total && !q} footnote={q ? `for “${q}”` : "All eligible accounts"} />
        <KpiCard label="Giveaway draws" icon="gift" value={fmtNumber(history.length)} footnote={history[0] ? `Last ${fmtRelative(history[0].drawnAt)}` : "None yet"} />
      </div>

      {error ? <Notice tone="danger" className="mb-4">{error}</Notice> : null}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <TableFrame
          toolbar={
            <>
              <form onSubmit={onSearch} className="w-full sm:w-72">
                <SearchInput value={searchInput} onChange={setSearchInput} placeholder="Search name or email" aria-label="Search app users" />
              </form>
              <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
                {participantCount > 0 ? (
                  <Badge tone={allEligibleMode ? "dark" : "brand"}>
                    {allEligibleMode ? `All ${fmtNumber(totalEligible)} eligible selected` : `${fmtNumber(selectedIds.size)} selected`}
                  </Badge>
                ) : null}
                <Button size="sm" variant="ghost" onClick={selectAllEligible} disabled={totalEligible === 0 || allEligibleMode}>
                  Select all eligible
                </Button>
                <Button size="sm" variant="ghost" onClick={clearSelection} disabled={participantCount === 0}>
                  Clear
                </Button>
              </div>
            </>
          }
          footer={<Pagination page={page} pageSize={limit} total={total} onPage={setPage} label="users" />}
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
            <Th>Joined</Th>
            <Th className="hidden lg:table-cell">Last updated</Th>
          </THead>
          <tbody>
            {loading && items.length === 0 ? (
              <SkeletonRows cols={6} />
            ) : loadError ? (
              <TableMessage cols={6}>
                <ErrorState compact message={loadError} onRetry={() => void load()} />
              </TableMessage>
            ) : items.length === 0 ? (
              <TableMessage cols={6}>
                <EmptyState compact icon="users" title={q ? "No users match this search" : "No app users yet"} description={q ? "Try another name or email." : undefined} />
              </TableMessage>
            ) : (
              items.map((u) => (
                <Tr key={u.id} selected={!allEligibleMode && selectedIds.has(u.id)}>
                  <Td>
                    <Checkbox label={`Select ${u.email}`} checked={isRowChecked(u.id)} onChange={() => toggleUser(u)} disabled={allEligibleMode} />
                  </Td>
                  <Td>
                    <div className="flex items-center gap-3">
                      <Avatar name={u.name} email={u.email} />
                      <div className="min-w-0">
                        <div className="truncate font-medium text-ink-900">{u.name || "—"}</div>
                        <div className="truncate text-[12.5px] text-ink-500">{u.email}</div>
                      </div>
                    </div>
                  </Td>
                  <Td>{u.shopifyLinked ? <Badge tone="success" dot>Linked</Badge> : <Badge>Not linked</Badge>}</Td>
                  <Td>
                    {u.devicePlatforms.length ? (
                      <div className="flex gap-1">
                        {u.devicePlatforms.map((p) => (
                          <Badge key={p} tone="neutral">
                            <Icon name="phone" size={12} />
                            {platformLabel(p)}
                          </Badge>
                        ))}
                      </div>
                    ) : (
                      <span className="text-ink-400">None</span>
                    )}
                  </Td>
                  <Td className="whitespace-nowrap text-ink-600" title={fmtDateTime(u.createdAt)}>{fmtDate(u.createdAt)}</Td>
                  <Td className="hidden whitespace-nowrap text-ink-500 lg:table-cell">{fmtRelative(u.updatedAt)}</Td>
                </Tr>
              ))
            )}
          </tbody>
        </TableFrame>

        <div className="space-y-5">
          <Card>
            <CardHeader title="Giveaway draw" description="Pick random winners from the selected participants." />
            <div className="mt-4 rounded-md bg-ink-50 px-3.5 py-3">
              <div className="text-[12px] text-ink-500">Participants</div>
              <div className="mt-0.5 text-[22px] font-semibold tracking-[-0.02em] tabular">{fmtNumber(participantCount)}</div>
              <div className="text-[12px] text-ink-500">
                {allEligibleMode ? "All eligible app users" : participantCount ? "Selected in the table" : "Select users in the table, or select all eligible"}
              </div>
            </div>
            <div className="mt-4 flex items-end gap-3">
              <label className="flex-1 text-[13px] font-medium text-ink-800">
                Winners
                <Input
                  type="number"
                  min={1}
                  max={Math.max(1, participantCount)}
                  value={winnerCount}
                  onChange={(e) => setWinnerCount(Math.max(1, Number(e.target.value) || 1))}
                  className="mt-1.5"
                />
              </label>
              <Button variant="primary" icon="gift" disabled={drawDisabled} onClick={() => setConfirmDraw(true)}>
                Draw
              </Button>
            </div>
            {winnerCount > participantCount && participantCount > 0 ? (
              <p className="mt-2 text-[12.5px] text-danger-700">More winners than participants.</p>
            ) : null}
            <p className="mt-3 text-[12px] leading-relaxed text-ink-500">
              Winners are drawn on the server from eligible app users only (selected IDs that are not eligible are ignored). The draw is
              recorded; no customer data is changed.
            </p>

            {lastDraw ? (
              <div className="mt-4 rounded-md border border-brand-600/30 bg-brand-50 p-3.5" data-testid="giveaway-result">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-[13px] font-semibold text-ink-900">
                    <Icon name="trophy" size={15} /> Winners
                  </span>
                  <Button size="sm" variant="ghost" icon="download" onClick={() => void downloadGiveawayCsv(lastDraw.drawId)}>
                    CSV
                  </Button>
                </div>
                <ul className="mt-2 space-y-1.5">
                  {lastDraw.winners.map((w) => (
                    <li key={w.email} className="flex items-center gap-2 text-[13px]">
                      <Avatar name={w.name} email={w.email} size={22} />
                      <span className="truncate">
                        <span className="font-medium">{w.name || "—"}</span> <span className="text-ink-500">{w.email}</span>
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-[12px] text-ink-600">
                  {fmtNumber(lastDraw.winnerCount)} of {fmtNumber(lastDraw.eligibleCount)} participants · {fmtDateTime(lastDraw.drawnAt)}
                </p>
              </div>
            ) : null}
          </Card>

          <Card padded={false}>
            <div className="p-5 pb-3">
              <CardHeader title="Draw history" />
            </div>
            {history.length === 0 ? (
              <p className="px-5 pb-5 text-[13px] text-ink-500">No draws yet.</p>
            ) : (
              <ul className="divide-y divide-ink-100 border-t border-ink-100">
                {history.map((h) => (
                  <li key={h.id} className="flex items-center gap-3 px-5 py-3">
                    <div className="min-w-0 flex-1 text-[13px]">
                      <div className="font-medium text-ink-900">
                        {h.winnerCount} winner{h.winnerCount === 1 ? "" : "s"} · {fmtNumber(h.eligibleCount)} participants
                      </div>
                      <div className="truncate text-[12px] text-ink-500">
                        {fmtDateTime(h.drawnAt)} · {h.winners.map((w) => w.name || w.email).join(", ")}
                      </div>
                    </div>
                    <Button size="sm" variant="ghost" icon="download" aria-label="Export winners CSV" onClick={() => void downloadGiveawayCsv(h.id)} />
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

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
        <div className="rounded-md bg-ink-50 p-3.5 text-[13px]">
          <div className="flex justify-between">
            <span className="text-ink-500">Participants</span>
            <span className="font-medium tabular">{fmtNumber(participantCount)}</span>
          </div>
          <div className="mt-1 flex justify-between">
            <span className="text-ink-500">Pool</span>
            <span className="font-medium">{allEligibleMode ? "All eligible app users" : "Selected users"}</span>
          </div>
          <div className="mt-1 flex justify-between">
            <span className="text-ink-500">Winners</span>
            <span className="font-medium tabular">{winnerCount}</span>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
