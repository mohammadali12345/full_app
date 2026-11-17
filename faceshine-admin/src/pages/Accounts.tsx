import { useMemo, useState } from "react";
import { listUsers, deleteUser, type AdminUserRow } from "../api/admin";
import { storedProfile } from "../api/auth";
import { apiErrorMessage, useAsync } from "../lib/useAsync";
import { Dialog } from "../ui/Dialog";
import { Avatar, Badge, Button, EmptyState, ErrorState, Field, IconButton, Input, Notice, PageHeader, SearchInput, Segmented } from "../ui/primitives";
import { Pagination, SkeletonRows, TableFrame, TableMessage, THead, Td, Th, Tr, type SortDir } from "../ui/Table";
import { sortRows } from "../ui/sort";
import { useToast } from "../ui/toastContext";
import { fmtDate, fmtDateTime, fmtNumber } from "../ui/format";

const GUEST_EMAIL = "guest@faceshine.app";
type Filter = "all" | "customers" | "admins";
type SortKey = "email" | "name" | "createdAt";
const PAGE = 25;

/** Every row in the User table: app customers, website-only customers, admins and the shared guest account. */
export default function Accounts() {
  const toast = useToast();
  const me = storedProfile();
  const { data, error, loading, reload, setData } = useAsync(listUsers, []);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({ key: "createdAt", dir: "desc" });
  const [page, setPage] = useState(1);
  const [target, setTarget] = useState<AdminUserRow | null>(null);
  const [typed, setTyped] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const rows = useMemo(() => data ?? [], [data]);
  const counts = useMemo(
    () => ({ all: rows.length, admins: rows.filter((u) => u.role === "ADMIN").length, customers: rows.filter((u) => u.role !== "ADMIN").length }),
    [rows]
  );
  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    const r = rows.filter((u) => {
      if (filter === "admins" && u.role !== "ADMIN") return false;
      if (filter === "customers" && u.role === "ADMIN") return false;
      return !term || u.email.toLowerCase().includes(term) || (u.name ?? "").toLowerCase().includes(term);
    });
    return sortRows(r, (u) => (sort.key === "createdAt" ? new Date(u.createdAt).getTime() : (u[sort.key] ?? "").toLowerCase()), sort.dir);
  }, [rows, q, filter, sort]);
  const pageRows = filtered.slice((page - 1) * PAGE, page * PAGE);

  const toggleSort = (key: SortKey) => {
    setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: key === "createdAt" ? "desc" : "asc" }));
    setPage(1);
  };
  const sortOf = (key: SortKey) => (sort.key === key ? sort.dir : null);

  const protectedReason = (u: AdminUserRow) =>
    u.id === me?.id ? "This is your account" : u.role === "ADMIN" ? "Admin accounts can’t be deleted here" : u.email === GUEST_EMAIL ? "Shared guest account (holds signed-out devices)" : null;

  const confirmDelete = async () => {
    if (!target) return;
    setDeleting(true);
    setDeleteError("");
    try {
      await deleteUser(target.id);
      setData((prev) => (prev ?? []).filter((u) => u.id !== target.id));
      toast({ tone: "success", title: "Account deleted", detail: target.email });
      setTarget(null);
    } catch (e) {
      setDeleteError(apiErrorMessage(e, "Failed to delete user"));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="All accounts"
        description="Every account record in the FaceShine database — app customers, website customers created by order webhooks, admins and the shared guest account."
        actions={<Button icon="refresh" onClick={() => void reload()} loading={loading && !!data}>Refresh</Button>}
      />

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
              aria-label="Search accounts"
            />
            <div className="sm:ml-auto">
              <Segmented
                size="sm"
                label="Account type"
                value={filter}
                onChange={(v) => {
                  setFilter(v);
                  setPage(1);
                }}
                options={[
                  { value: "all", label: `All ${fmtNumber(counts.all)}` },
                  { value: "customers", label: `Customers ${fmtNumber(counts.customers)}` },
                  { value: "admins", label: `Admins ${fmtNumber(counts.admins)}` },
                ]}
              />
            </div>
          </>
        }
        footer={<Pagination page={page} pageSize={PAGE} total={filtered.length} onPage={setPage} label="accounts" />}
      >
        <THead>
          <Th sort={sortOf("email")} onSort={() => toggleSort("email")}>Account</Th>
          <Th sort={sortOf("name")} onSort={() => toggleSort("name")} className="hidden md:table-cell">Name</Th>
          <Th>Role</Th>
          <Th sort={sortOf("createdAt")} onSort={() => toggleSort("createdAt")}>Created</Th>
          <Th align="right"><span className="sr-only">Actions</span></Th>
        </THead>
        <tbody>
          {loading && !data ? (
            <SkeletonRows cols={5} />
          ) : error ? (
            <TableMessage cols={5}>
              <ErrorState compact message={error} onRetry={() => void reload()} />
            </TableMessage>
          ) : pageRows.length === 0 ? (
            <TableMessage cols={5}>
              <EmptyState compact title="No accounts found" description="Try another search or filter." />
            </TableMessage>
          ) : (
            pageRows.map((u) => {
              const locked = protectedReason(u);
              return (
                <Tr key={u.id}>
                  <Td>
                    <div className="flex items-center gap-3">
                      <Avatar name={u.name} email={u.email} />
                      <div className="min-w-0">
                        <div className="truncate font-medium text-ink-900">{u.email}</div>
                        <div className="font-mono text-[11.5px] text-ink-400">{u.id.slice(-10)}</div>
                      </div>
                    </div>
                  </Td>
                  <Td className="hidden text-ink-700 md:table-cell">{u.name === "__DELETED_ACCOUNT_BLOCKED__" ? <Badge tone="danger">Deleted in app</Badge> : u.name || "—"}</Td>
                  <Td>
                    {u.role === "ADMIN" ? <Badge tone="dark">Admin</Badge> : u.email === GUEST_EMAIL ? <Badge tone="info">Guest pool</Badge> : <Badge>Customer</Badge>}
                  </Td>
                  <Td className="whitespace-nowrap text-ink-600" title={fmtDateTime(u.createdAt)}>{fmtDate(u.createdAt)}</Td>
                  <Td align="right">
                    <IconButton
                      icon="trash"
                      label={locked ?? `Delete ${u.email}`}
                      disabled={Boolean(locked)}
                      onClick={() => {
                        setTarget(u);
                        setTyped("");
                        setDeleteError("");
                      }}
                      className="hover:bg-danger-50 hover:text-danger-700"
                    />
                  </Td>
                </Tr>
              );
            })
          )}
        </tbody>
      </TableFrame>

      <Dialog
        open={Boolean(target)}
        onClose={() => !deleting && setTarget(null)}
        dismissable={!deleting}
        size="sm"
        title="Delete this account permanently?"
        description={target?.email}
        footer={
          <>
            <Button onClick={() => setTarget(null)} disabled={deleting}>Cancel</Button>
            <Button variant="danger" icon="trash" loading={deleting} disabled={typed.trim().toLowerCase() !== target?.email.toLowerCase()} onClick={() => void confirmDelete()}>
              Delete account
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Notice tone="danger" title="This cannot be undone">
            The account and everything attached to it are removed from the database: sessions, loyalty points history, registered devices
            and wishlist. It does not delete the Shopify customer or their Shopify orders. For a customer’s own request, the in-app “Delete
            account” flow is preferred.
          </Notice>
          {deleteError ? <Notice tone="danger">{deleteError}</Notice> : null}
          <Field label={<>Type <span className="font-mono">{target?.email}</span> to confirm</>} htmlFor="confirm-email">
            <Input id="confirm-email" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" data-autofocus />
          </Field>
        </div>
      </Dialog>
    </div>
  );
}
