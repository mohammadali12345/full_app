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
  downloadGiveawayCsv,
  type AppUserRow,
  type GiveawayDrawResult,
  type GiveawayHistoryRow,
} from "../api/appUsers";

const nf = new Intl.NumberFormat();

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

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());

  const [winnerCount, setWinnerCount] = useState(1);
  const [drawing, setDrawing] = useState(false);
  const [lastDraw, setLastDraw] = useState<GiveawayDrawResult | null>(null);
  const [history, setHistory] = useState<GiveawayHistoryRow[]>([]);

  const selectedCount = selectedIds.size;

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

  const onSearch = (e: FormEvent) => {
    e.preventDefault();
    setPage(1);
    setQ(searchInput.trim());
  };

  const totalPages = Math.max(1, Math.ceil(total / limit));

  const pageAllSelected = useMemo(
    () => items.length > 0 && items.every((u) => selectedIds.has(u.id)),
    [items, selectedIds]
  );

  const pageSomeSelected = useMemo(
    () => items.some((u) => selectedIds.has(u.id)) && !pageAllSelected,
    [items, selectedIds, pageAllSelected]
  );

  const toggleUser = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const togglePageSelection = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (pageAllSelected) {
        for (const u of items) next.delete(u.id);
      } else {
        for (const u of items) next.add(u.id);
      }
      return next;
    });
  };

  const clearSelection = () => setSelectedIds(new Set());

  const drawDisabled =
    drawing ||
    selectedCount === 0 ||
    winnerCount < 1 ||
    winnerCount > selectedCount;

  const handleDraw = async () => {
    if (drawDisabled) return;
    setDrawing(true);
    setError("");
    try {
      const result = await runGiveawayDraw([...selectedIds], winnerCount);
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
        <h1 className="text-2xl font-semibold text-gray-900">App Users</h1>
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
          className="flex-1 px-3 py-2 border border-gray-300 rounded-lg"
          placeholder="Search name or email…"
          value={searchInput}
          onChange={(e: ChangeEvent<HTMLInputElement>) => setSearchInput(e.target.value)}
        />
        <button type="submit" className="px-4 py-2 bg-gray-900 text-white rounded-lg text-sm">
          Search
        </button>
      </form>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-sm">
        <p className="text-gray-800 font-medium">
          Selected: {nf.format(selectedCount)} user{selectedCount === 1 ? "" : "s"}
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={selectedCount === 0}
            className="px-3 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-40"
            onClick={clearSelection}
          >
            Clear Selection
          </button>
          <button
            type="button"
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm font-medium"
            onClick={() => downloadAppUsersCsv(q || undefined)}
          >
            Export Users CSV
          </button>
        </div>
      </div>

      <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 text-left text-gray-600">
              <tr>
                <th className="px-4 py-3 w-10">
                  <input
                    type="checkbox"
                    aria-label="Select all on current page"
                    checked={pageAllSelected}
                    ref={(el) => {
                      if (el) el.indeterminate = pageSomeSelected;
                    }}
                    onChange={togglePageSelection}
                    disabled={loading || items.length === 0}
                    className="h-4 w-4 rounded border-gray-300"
                  />
                </th>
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
                        checked={selectedIds.has(u.id)}
                        onChange={() => toggleUser(u.id)}
                        className="h-4 w-4 rounded border-gray-300"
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
        </div>
        <div className="flex items-center justify-between px-4 py-3 border-t border-gray-100 text-sm">
          <span className="text-gray-600">
            Page {page} of {totalPages} ({nf.format(total)} users)
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              className="px-3 py-1 border rounded disabled:opacity-40"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              className="px-3 py-1 border rounded disabled:opacity-40"
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </div>

      <section className="bg-white border border-gray-200 rounded-lg p-6 space-y-4">
        <h2 className="text-lg font-semibold text-gray-900">Giveaway</h2>
        <p className="text-sm text-gray-500">
          Select participants with the checkboxes above. Winners are chosen randomly on the server from your validated selection only; no customer records are modified.
        </p>
        <p className="text-sm font-medium text-gray-800">
          Selected participants: {nf.format(selectedCount)}
        </p>
        <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-end">
          <label className="text-sm">
            <span className="block text-gray-600 mb-1">Winner count</span>
            <input
              type="number"
              min={1}
              max={Math.max(1, selectedCount || 500)}
              value={winnerCount}
              onChange={(e) => setWinnerCount(parseInt(e.target.value, 10) || 1)}
              className="px-3 py-2 border border-gray-300 rounded-lg w-32"
            />
          </label>
          <button
            type="button"
            disabled={drawDisabled}
            onClick={() => void handleDraw()}
            className="px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50 text-sm font-medium"
          >
            {drawing
              ? "Drawing…"
              : selectedCount === 0
                ? "Draw From Selected Users"
                : `Draw From ${nf.format(selectedCount)} Selected User${selectedCount === 1 ? "" : "s"}`}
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
