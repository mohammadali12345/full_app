import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { ADMIN_NAV, ADMIN_NAV_GROUPS, groupForPath, titleForPath } from "../config/adminNav";
import { logout, storedProfile } from "../api/auth";
import { API_BASE_URL, IS_PREVIEW } from "../api/client";
import { Icon } from "../ui/Icon";
import { Avatar, IconButton, Kbd } from "../ui/primitives";
import { cx } from "../ui/cx";

function BrandMark({ compact }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-brand-500 shadow-[inset_0_-2px_0_rgb(0_0_0/0.08)]">
        <span className="text-[13px] font-black leading-none tracking-[-0.06em] text-ink-950">fs</span>
      </div>
      {compact ? null : (
        <div className="leading-tight">
          <div className="text-[14px] font-semibold tracking-[-0.01em] text-white">FaceShine</div>
          <div className="text-[11.5px] text-ink-400">Admin console</div>
        </div>
      )}
    </div>
  );
}

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav aria-label="Main" className="flex flex-col gap-5">
      {ADMIN_NAV_GROUPS.map((g) => (
        <div key={g.label}>
          <div className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-500">{g.label}</div>
          <ul className="flex flex-col gap-0.5">
            {g.items.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.end}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    cx(
                      "group relative flex h-9 items-center gap-3 rounded-[8px] px-3 text-[13.5px] font-medium transition-colors",
                      isActive ? "bg-white/[0.08] text-white" : "text-ink-300 hover:bg-white/[0.05] hover:text-white"
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive ? (
                        <motion.span
                          layoutId="nav-indicator"
                          className="absolute left-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-r-full bg-brand-500"
                          transition={{ type: "spring", stiffness: 500, damping: 40 }}
                        />
                      ) : null}
                      <Icon name={item.icon} size={17} className={isActive ? "text-brand-400" : "text-ink-400 group-hover:text-ink-200"} />
                      <span className="truncate">{item.label}</span>
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function AccountBox({ onLogout }: { onLogout: () => void }) {
  const profile = storedProfile();
  return (
    <div className="flex items-center gap-3 rounded-[10px] px-2 py-2">
      <Avatar name={profile?.name} email={profile?.email ?? "admin"} size={30} />
      <div className="min-w-0 flex-1 leading-tight">
        <div className="truncate text-[13px] font-medium text-white">{profile?.name || "Administrator"}</div>
        <div className="truncate text-[11.5px] text-ink-400">{profile?.email ?? "Signed in"}</div>
      </div>
      <button
        type="button"
        onClick={onLogout}
        className="rounded-[6px] p-1.5 text-ink-400 transition-colors hover:bg-white/10 hover:text-white"
        aria-label="Sign out"
        title="Sign out"
      >
        <Icon name="logout" size={16} />
      </button>
    </div>
  );
}

function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const nav = useNavigate();
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const results = useMemo(() => {
    const term = q.trim().toLowerCase();
    return ADMIN_NAV.filter((i) => !term || `${i.label} ${i.keywords ?? ""}`.toLowerCase().includes(term));
  }, [q]);
  useEffect(() => {
    if (open) {
      setQ("");
      setActive(0);
      window.setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);
  useEffect(() => setActive(0), [q]);
  const go = (to: string) => {
    nav(to);
    onClose();
  };
  return (
    <AnimatePresence>
      {open ? (
        <div className="fixed inset-0 z-[70] flex items-start justify-center p-4 pt-[12vh]">
          <motion.div className="absolute inset-0 bg-ink-950/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Go to page"
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.15 }}
            className="relative w-full max-w-md overflow-hidden rounded-lg border border-ink-200 bg-surface shadow-dialog"
          >
            <div className="flex items-center gap-2.5 border-b border-ink-150 px-4">
              <Icon name="search" size={17} className="text-ink-400" />
              <input
                ref={inputRef}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") onClose();
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setActive((a) => Math.min(a + 1, results.length - 1));
                  }
                  if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setActive((a) => Math.max(a - 1, 0));
                  }
                  if (e.key === "Enter" && results[active]) go(results[active].to);
                }}
                placeholder="Jump to a page…"
                className="h-12 w-full bg-transparent text-[14px] outline-none"
                aria-label="Search pages"
              />
              <Kbd>Esc</Kbd>
            </div>
            <ul className="max-h-80 overflow-y-auto p-1.5 scrollbar-thin" role="listbox">
              {results.length === 0 ? <li className="px-3 py-6 text-center text-[13px] text-ink-500">No matching page</li> : null}
              {results.map((r, i) => (
                <li key={r.to} role="option" aria-selected={i === active}>
                  <button
                    type="button"
                    onMouseEnter={() => setActive(i)}
                    onClick={() => go(r.to)}
                    className={cx(
                      "flex w-full items-center gap-3 rounded-[8px] px-3 py-2 text-left text-[13.5px]",
                      i === active ? "bg-ink-100 text-ink-950" : "text-ink-700"
                    )}
                  >
                    <Icon name={r.icon} size={16} className="text-ink-500" />
                    <span className="flex-1">{r.label}</span>
                    {i === active ? <Icon name="arrowRight" size={14} className="text-ink-400" /> : null}
                  </button>
                </li>
              ))}
            </ul>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}

export default function AppShell() {
  const location = useLocation();
  const nav = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const menuBtn = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);

  useEffect(() => setMobileOpen(false), [location.pathname]);
  useEffect(() => {
    document.title = `${titleForPath(location.pathname)} · FaceShine Admin`;
    window.scrollTo({ top: 0 });
  }, [location.pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
      if (e.key === "Escape" && mobileOpen) setMobileOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileOpen]);

  useEffect(() => {
    if (mobileOpen) drawerRef.current?.querySelector<HTMLElement>("a,button")?.focus();
    else menuBtn.current?.focus({ preventScroll: true });
  }, [mobileOpen]);

  const doLogout = useCallback(async () => {
    await logout();
    nav("/login", { replace: true });
  }, [nav]);

  const group = groupForPath(location.pathname);
  const title = titleForPath(location.pathname);

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-canvas">
        <a href="#main" className="sr-only z-[90] rounded bg-white px-3 py-2 focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
          Skip to content
        </a>

        {/* Desktop sidebar */}
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-[248px] flex-col bg-ink-900 lg:flex">
          <div className="flex h-16 shrink-0 items-center px-5">
            <BrandMark />
          </div>
          <div className="px-3 pb-3">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="flex h-9 w-full items-center gap-2.5 rounded-[8px] border border-white/[0.08] bg-white/[0.04] px-3 text-[13px] text-ink-400 transition-colors hover:border-white/15 hover:text-ink-200"
            >
              <Icon name="search" size={15} />
              <span className="flex-1 text-left">Jump to…</span>
              <span className="rounded-[4px] border border-white/10 px-1.5 text-[10.5px] font-medium text-ink-400">Ctrl K</span>
            </button>
          </div>
          <div className="sidebar-scroll min-h-0 flex-1 overflow-y-auto px-3 py-2">
            <NavList />
          </div>
          <div className="border-t border-white/[0.06] p-2.5">
            <AccountBox onLogout={() => void doLogout()} />
          </div>
        </aside>

        {/* Mobile drawer */}
        <AnimatePresence>
          {mobileOpen ? (
            <div className="fixed inset-0 z-50 lg:hidden">
              <motion.div className="absolute inset-0 bg-ink-950/50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMobileOpen(false)} />
              <motion.div
                ref={drawerRef}
                id="admin-mobile-nav"
                role="dialog"
                aria-modal="true"
                aria-label="Navigation"
                initial={{ x: -280 }}
                animate={{ x: 0 }}
                exit={{ x: -280 }}
                transition={{ type: "spring", stiffness: 420, damping: 42 }}
                className="absolute inset-y-0 left-0 flex w-[272px] max-w-[85vw] flex-col bg-ink-900"
              >
                <div className="flex h-16 items-center justify-between px-5">
                  <BrandMark />
                  <button type="button" onClick={() => setMobileOpen(false)} className="rounded-[6px] p-1.5 text-ink-300 hover:bg-white/10" aria-label="Close navigation">
                    <Icon name="close" size={18} />
                  </button>
                </div>
                <div className="sidebar-scroll min-h-0 flex-1 overflow-y-auto px-3 py-2">
                  <NavList onNavigate={() => setMobileOpen(false)} />
                </div>
                <div className="border-t border-white/[0.06] p-2.5">
                  <AccountBox onLogout={() => void doLogout()} />
                </div>
              </motion.div>
            </div>
          ) : null}
        </AnimatePresence>

        <div className="min-w-0 lg:pl-[248px]">
          {IS_PREVIEW ? (
            <div className="flex items-center justify-center gap-2 bg-brand-500 px-4 py-1.5 text-center text-[12px] font-medium text-ink-950">
              <Icon name="shield" size={14} />
              <span>
                Local preview · fixture data at {API_BASE_URL.replace(/^https?:\/\//, "")} · push delivery and Shopify writes are disabled
              </span>
            </div>
          ) : null}
          <header className="sticky top-0 z-20 border-b border-ink-200/70 bg-canvas/85 backdrop-blur-md">
            <div className="mx-auto flex h-14 max-w-[1440px] items-center gap-3 px-4 sm:px-6 lg:px-8">
              <button
                ref={menuBtn}
                type="button"
                onClick={() => setMobileOpen(true)}
                className="-ml-1.5 flex h-9 w-9 items-center justify-center rounded-[8px] text-ink-700 hover:bg-ink-100 lg:hidden"
                aria-label="Open navigation menu"
                aria-expanded={mobileOpen}
                aria-controls="admin-mobile-nav"
              >
                <Icon name="menu" size={19} />
              </button>
              <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[13px]">
                {group ? (
                  <>
                    <span className="hidden text-ink-400 sm:inline">{group}</span>
                    <Icon name="chevronRight" size={13} className="hidden text-ink-300 sm:inline" />
                  </>
                ) : null}
                <span className="truncate font-medium text-ink-900">{title}</span>
              </nav>
              <div className="ml-auto flex items-center gap-1">
                <IconButton icon="search" label="Jump to page (Ctrl K)" onClick={() => setPaletteOpen(true)} className="lg:hidden" />
                <a
                  href={`https://admin.shopify.com/store/${import.meta.env.VITE_SHOPIFY_STORE_HANDLE || "face-shine1"}`}
                  target="_blank"
                  rel="noreferrer"
                  className="hidden h-8 items-center gap-1.5 rounded-sm px-2.5 text-[13px] font-medium text-ink-600 hover:bg-ink-100 hover:text-ink-900 sm:inline-flex"
                >
                  <Icon name="store" size={15} />
                  Shopify admin
                  <Icon name="external" size={13} className="text-ink-400" />
                </a>
              </div>
            </div>
          </header>

          <main id="main" className="mx-auto w-full max-w-[1440px] px-4 pb-16 pt-6 sm:px-6 lg:px-8 lg:pt-8">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={location.pathname}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.14, ease: "easeOut" }}
              >
                <Outlet />
              </motion.div>
            </AnimatePresence>
          </main>
        </div>

        <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
      </div>
    </MotionConfig>
  );
}
