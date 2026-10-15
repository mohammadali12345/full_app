import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import axios from "axios";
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
import DataTableScroll from "../components/DataTableScroll";

const nf = new Intl.NumberFormat();

type SelectionMode = "selected" | "allEligible";

export default function AppUsers() {
  const [items, setItems] = useState<AppUserRow[]>([]);
  const [total, setTotal] = useState(0);
  const [totalEligible, setTotalEligible] = useState(0);
  const [page, setPage] = useState(1);
  const [limit] = useState(25);
  const [q, setQ] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [selectionMode, setSelectionMode] = useState<SelectionMode>("selected");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  /** Row snapshot for each selected id (persists across pagination/search). */
  const [selectedUsersById, setSelectedUsersById] = useState<
    Record<string, AppUserRow>
  >({});

  const [winnerCount, setWinnerCount] = useState(1);
  const [drawing, setDrawing] = useState(false);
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
      setError("");
    } catch {
      setError("Failed to load app users");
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

  const onSearch = (e: FormEvent) => {
    e.preventDefault();
    setPage(1);
    setQ(searchInput.trim());
  };

  const totalPages = Math.max(1, Math.ceil(total / limit));

  const pageAllSelected = useMemo(
    () =>
      !allEligibleMode &&
      items.length > 0 &&
      items.every((u) => selectedIds.has(u.id)),
    [items, selectedIds, allEligibleMode]
  );

  const pageSomeSelected = useMemo(
    () =>
      !allEligibleMode &&
      items.some((u) => selectedIds.has(u.id)) &&
      !pageAllSelected,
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
    if (pageAllSelected) {
      for (const u of items) removeSelectedUser(u.id);
    } else {
      for (const u of items) addSelectedUser(u);
    }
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
    if (allEligibleMode) {
      await downloadAppUsersCsv();
      return;
    }
    const rows = [...selectedIds]
      .map((id) => selectedUsersById[id])
      .filter((u): u is AppUserRow => Boolean(u));
    downloadSelectedAppUsersCsv(rows);
  };

  const exportButtonLabel = allEligibleMode
    ? `Export All Eligible CSV (${nf.format(totalEligible)})`
    : selectedIds.size > 0
      ? `Export Selected CSV (${nf.format(selectedIds.size)})`
      : "Export Selected CSV";

  const drawDisabled =
    drawing ||
    participantCount === 0 ||
    winnerCount < 1 ||
    winnerCount > participantCount;

  const handleDraw = async () => {
    if (drawDisabled) return;
    setDrawing(true);
    setError("");
    try {
      const result =
        selectionMode === "allEligible"
          ? await runGiveawayDraw({ selectionMode: "allEligible", winnerCount })
          : await runGiveawayDraw({
              selectionMode: "selected",
              selectedUserIds: [...selectedIds],
              winnerCount,
            });
      setLastDraw(result);
      await load();
    } catch (err: unknown) {
      let message = "Giveaway draw failed";
      if (axios.isAxiosError(err)) {
        const data = err.response?.data as { error?: string } | undefined;
        message = data?.error ?? message;
      }
      setError(message);
    } finally {
      setDrawing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-semibold text-gray-900">App Users</h1>
        <p className="text-sm text-gray-500 mt-1">
          Customers who signed up or logged in through the FaceShine mobile app (not website-only webhook accounts).
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <p className="text-sm text-gray-500">Eligible app users</p>
          <p className="text-2xl font-bold text-gray-900">{nf.format(totalEligible)}</p>
        </div>
      </div>

      {error ? (
        <div className="bg-red-50 text-red-700 px-4 py-3 rounded-lg text-sm">{error}</div>
      ) : null}

      <form onSubmit={onSearch} className="flex flex-col sm:flex-row gap-3">
        <input
          className="flex-1 min-h-[44px] px-3 py-2 border border-gray-300 rounded-lg"
          placeholder="Search name or email…"
          value={searchInput}
          onChange={(e: ChangeEvent<HTMLInputElement>) => setSearchInput(e.target.value)}
        />
        <button
          type="submit"
          className="min-h-[44px] px-4 py-2 bg-gray-900 text-white rounded-lg text-sm font-medium"
        >
          Search
        </button>
      </form>

      <div className="flex flex-col gap-3 text-sm">
        {allEligibleMode ? (
          <p className="text-gray-900 font-semibold">
            All eligible users selected: {nf.format(totalEligible)}
          </p>
        ) : (
          <p className="text-gray-800 font-medium">
            Selected: {nf.format(selectedIds.size)} user{selectedIds.size === 1 ? "" : "s"}
          </p>
        )}

        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3">
          <label
            className={`inline-flex items-center gap-2 min-h-[44px] ${allEligibleMode ? "opacity-50" : ""}`}
            title={
              allEligibleMode
                ? "Clear selection first to select individual users or the current page"
                : undefined
            }
          >
            <input
              type="checkbox"
              aria-label="Select current page"
              checked={allEligibleMode ? false : pageAllSelected}
              ref={(el) => {
                if (el) el.indeterminate = pageSomeSelected;
              }}
              onChange={togglePageSelection}
              disabled={loading || items.length === 0 || allEligibleMode}
              className="h-5 w-5 rounded border-gray-300"
            />
            <span>Select current page</span>
          </label>

          <button
            type="button"
            disabled={totalEligible === 0}
            className="min-h-[44px] px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-40 font-medium text-left sm:text-center"
            onClick={selectAllEligible}
          >
            Select all {nf.format(totalEligible)} eligible users
          </button>

          <button
            type="button"
            disabled={participantCount === 0}
            className="min-h-[44px] px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-40"
            onClick={clearSelection}
          >
            Clear Selection
          </button>

          <button
            type="button"
            disabled={exportDisabled}
            className="min-h-[44px] px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-40 text-sm font-medium"
            onClick={() => void handleExportCsv()}
          >
            {exportButtonLabel}
          </button>
        </div>

        {allEligibleMode ? (
          <p className="text-xs text-gray-500">
            Row checkboxes show all eligible users. Use Clear Selection before picking individuals or a single page.
          </p>
        ) : null}
      </div>

      <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
        <DataTableScroll>
          <table className="w-full min-w-[800px] text-sm">
            <thead className="bg-gray-50 text-left text-gray-600">
              <tr>
                <th className="px-4 py-3 w-10" aria-hidden="true" />
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Email</th>
                <th className="px-4 py-3 font-medium">Created</th>
                <th className="px-4 py-3 font-medium">Updated</th>
                <th className="px-4 py-3 font-medium">Shopify</th>
                <th className="px-4 py-3 font-medium">Device</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-gray-500">
                    Loading…
                  </td>
                </tr>
              ) : items.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-gray-500">
                    No app users found
                  </td>
                </tr>
              ) : (
                items.map((u) => (
                  <tr key={u.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        aria-label={`Select ${u.email}`}
                        checked={isRowChecked(u.id)}
                        onChange={() => toggleUser(u)}
                        disabled={allEligibleMode}
                        className="h-5 w-5 rounded border-gray-300 disabled:opacity-70"
                      />
                    </td>
                    <td className="px-4 py-3 text-gray-900">{u.name || "—"}</td>
                    <td className="px-4 py-3 text-gray-700">{u.email}</td>
                    <td className="px-4 py-3 text-gray-600">
                      {new Date(u.createdAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-gray-600">
                      {new Date(u.updatedAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-3">{u.shopifyLinked ? "Linked" : "—"}</td>
                    <td className="px-4 py-3 text-gray-600">
                      {u.devicePlatforms.length ? u.devicePlatforms.join(", ") : "—"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </DataTableScroll>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between px-4 py-3 border-t border-gray-100 text-sm">
          <span className="text-gray-600">
            Page {page} of {totalPages} ({nf.format(total)} users)
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              className="flex-1 sm:flex-none min-h-[44px] px-3 py-2 border rounded disabled:opacity-40"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              className="flex-1 sm:flex-none min-h-[44px] px-3 py-2 border rounded disabled:opacity-40"
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </div>

      <section className="bg-white border border-gray-200 rounded-lg p-4 sm:p-6 space-y-4">
        <h2 className="text-lg font-semibold text-gray-900">Giveaway</h2>
        <p className="text-sm text-gray-500">
          Choose participants with the controls above. Winners are picked randomly on the server from the validated pool only; no customer records are modified.
        </p>
        <p className="text-sm font-medium text-gray-800">
          Participants: {nf.format(participantCount)}
          {allEligibleMode ? (
            <span className="text-gray-500 font-normal">
              {" "}
              (all eligible — server confirms count at draw time)
            </span>
          ) : null}
        </p>
        <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-end">
          <label className="text-sm">
            <span className="block text-gray-600 mb-1">Winner count</span>
            <input
              type="number"
              min={1}
              max={Math.max(1, participantCount || 500)}
              value={winnerCount}
              onChange={(e) => setWinnerCount(parseInt(e.target.value, 10) || 1)}
              className="min-h-[44px] px-3 py-2 border border-gray-300 rounded-lg w-full sm:w-32"
            />
          </label>
          <button
            type="button"
            disabled={drawDisabled}
            onClick={() => void handleDraw()}
            className="w-full sm:w-auto min-h-[44px] px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50 text-sm font-medium"
          >
            {drawing
              ? "Drawing…"
              : participantCount === 0
                ? "Draw From Participants"
                : `Draw From ${nf.format(participantCount)} Participant${participantCount === 1 ? "" : "s"}`}
          </button>
        </div>

        {lastDraw ? (
          <div className="border border-emerald-100 bg-emerald-50 rounded-lg p-4 space-y-2">
            <p className="text-sm font-medium text-emerald-900">
              Draw {lastDraw.drawId} · {new Date(lastDraw.drawnAt).toLocaleString()} ·{" "}
              {lastDraw.winnerCount} winner(s) from {lastDraw.eligibleCount} participant(s)
            </p>
            <ul className="space-y-1">
              {lastDraw.winners.map((w) => (
                <li key={w.userId ?? w.email} className="text-sm text-gray-800">
                  <span className="font-medium">{w.name || "—"}</span> — {w.email}
                  {w.userId ? (
                    <span className="text-gray-500"> ({w.userId})</span>
                  ) : null}
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="text-sm text-blue-700 underline"
              onClick={() => downloadGiveawayCsv(lastDraw.drawId)}
            >
              Export winners CSV
            </button>
          </div>
        ) : null}

        {history.length > 0 ? (
          <div>
            <h3 className="text-sm font-semibold text-gray-800 mb-2">Recent draws</h3>
            <ul className="space-y-2 text-sm text-gray-600">
              {history.slice(0, 5).map((h) => (
                <li key={h.id} className="flex flex-wrap items-center gap-2">
                  <span>
                    {new Date(h.drawnAt).toLocaleString()} — {h.winnerCount} winner(s) /{" "}
                    {h.eligibleCount} participant(s)
                  </span>
                  <button
                    type="button"
                    className="text-blue-600 underline"
                    onClick={() => downloadGiveawayCsv(h.id)}
                  >
                    CSV
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>
    </div>
  );
}
