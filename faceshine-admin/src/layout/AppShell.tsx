import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { ADMIN_NAV, ADMIN_NAV_GROUPS, groupForPath, titleForPath } from "../config/adminNav";
import { logout, storedProfile } from "../api/auth";
import { API_BASE_URL, IS_PREVIEW } from "../api/client";
import { Icon, type IconName } from "../ui/Icon";
import { Avatar, IconButton, Kbd, Skeleton } from "../ui/primitives";
import { cx } from "../ui/cx";
import { DUR, EASE, SPRING } from "../ui/motion";
import { useTheme } from "../ui/themeContext";
import type { ThemePref } from "../ui/theme";
import { useSpotlight } from "../ui/useSpotlight";

function BrandMark({ compact }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="relative flex h-8 w-8 items-center justify-center rounded-[9px] bg-brand-500 shadow-[inset_0_1px_0_rgb(255_255_255/0.5),inset_0_-2px_0_rgb(0_0_0/0.1),0_0_18px_rgb(252_217_19/0.35)]">
        <span className="font-display text-[13px] font-extrabold leading-none tracking-[-0.06em] text-on-brand">fs</span>
      </div>
      {compact ? null : (
        <div className="leading-tight">
          <div className="font-display text-[15px] font-semibold tracking-[-0.02em] text-white">FaceShine</div>
          <div className="label-caps mt-0.5 text-side-muted">Admin</div>
        </div>
      )}
    </div>
  );
}

function NavList({ onNavigate, railId }: { onNavigate?: () => void; railId: string }) {
  return (
    <nav aria-label="Main" className="flex flex-col gap-5">
      {ADMIN_NAV_GROUPS.map((g) => (
        <div key={g.label}>
          <div className="label-caps mb-1.5 px-3 text-side-muted">{g.label}</div>
          <ul className="flex flex-col gap-0.5">
            {g.items.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.end}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    cx(
                      "group relative flex h-9 items-center gap-3 rounded-md px-3 text-base font-medium transition-colors duration-150",
                      "focus-visible:outline-brand-500",
                      isActive ? "text-side-active-fg" : "text-side-fg/80 hover:bg-white/[0.045] hover:text-white"
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive ? (
                        <motion.span
                          layoutId={railId}
                          transition={SPRING.indicator}
                          className="absolute inset-0 rounded-md bg-brand-500/[0.11] ring-1 ring-inset ring-brand-500/25"
                          aria-hidden
                        >
                          <span className="absolute -left-3 top-2 bottom-2 w-[3px] rounded-r-full bg-brand-500 shadow-[0_0_12px_2px_rgb(252_217_19/0.65)]" />
                        </motion.span>
                      ) : null}
                      <Icon
                        name={item.icon}
                        size={17}
                        className={cx("relative transition-colors", isActive ? "text-brand-400 drop-shadow-[0_0_6px_rgb(252_217_19/0.55)]" : "text-side-muted group-hover:text-side-fg")}
                      />
                      <span className="relative truncate">{item.label}</span>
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

const THEME_OPTIONS: Array<{ value: ThemePref; icon: IconName; label: string }> = [
  { value: "light", icon: "sun", label: "Light" },
  { value: "dark", icon: "moon", label: "Dark" },
  { value: "system", icon: "monitor", label: "System" },
];

/** Three-way theme choice (light, dark, follow the device), on the dark sidebar surface. */
function ThemeSwitch() {
  const { pref, setPref } = useTheme();
  return (
    <div role="radiogroup" aria-label="Colour theme" className="grid grid-cols-3 gap-0.5 rounded-md border border-white/[0.07] bg-white/[0.03] p-0.5">
      {THEME_OPTIONS.map((o) => {
        const active = pref === o.value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => setPref(o.value)}
            title={`${o.label} theme`}
            className={cx(
              "relative flex h-7 items-center justify-center gap-1.5 rounded-sm text-xs font-medium transition-colors",
              active ? "text-side-active-fg" : "text-side-muted hover:text-side-fg"
            )}
          >
            {active ? (
              <motion.span layoutId="theme-pill" transition={SPRING.indicator} className="absolute inset-0 rounded-sm bg-white/[0.08] ring-1 ring-inset ring-white/10" aria-hidden />
            ) : null}
            <Icon name={o.icon} size={13} className="relative" />
            <span className="relative">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

function AccountBox({ onLogout }: { onLogout: () => void }) {
  const profile = storedProfile();
  return (
    <div className="flex items-center gap-3 rounded-lg px-2 py-2">
      <Avatar name={profile?.name} email={profile?.email ?? "admin"} size={30} />
      <div className="min-w-0 flex-1 leading-tight">
        <div className="truncate text-base font-medium text-white">{profile?.name || "Administrator"}</div>
        <div className="truncate text-xs text-side-muted">{profile?.email ?? "Signed in"}</div>
      </div>
      <button
        type="button"
        onClick={onLogout}
        className="rounded-sm p-1.5 text-side-muted transition-colors hover:bg-white/10 hover:text-white"
        aria-label="Sign out"
        title="Sign out"
      >
        <Icon name="logout" size={16} />
      </button>
    </div>
  );
}

function SidebarBody({ onLogout, onNavigate, railId }: { onLogout: () => void; onNavigate?: () => void; railId: string }) {
  return (
    <>
      <div className="sidebar-scroll min-h-0 flex-1 overflow-y-auto px-3 py-2">
        <NavList onNavigate={onNavigate} railId={railId} />
      </div>
      <div className="space-y-2 border-t border-side-line p-2.5">
        <ThemeSwitch />
        <AccountBox onLogout={onLogout} />
      </div>
    </>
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
          <motion.div
            className="absolute inset-0 bg-[rgb(12_10_5/0.45)] backdrop-blur-[3px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Go to page"
            initial={{ opacity: 0, y: -10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, transition: { duration: DUR.fast } }}
            transition={SPRING.panel}
            className="relative w-full max-w-md overflow-hidden rounded-xl border border-line bg-raised shadow-dialog"
          >
            <div className="flex items-center gap-2.5 border-b border-line px-4">
              <Icon name="search" size={17} className="text-fg-subtle" />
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
                className="h-12 w-full bg-transparent text-md text-fg outline-none placeholder:text-fg-faint"
                aria-label="Search pages"
              />
              <Kbd>Esc</Kbd>
            </div>
            <ul className="max-h-80 overflow-y-auto p-1.5 scrollbar-thin" role="listbox">
              {results.length === 0 ? <li className="px-3 py-6 text-center text-base text-fg-subtle">No matching page</li> : null}
              {results.map((r, i) => (
                <li key={r.to} role="option" aria-selected={i === active}>
                  <button
                    type="button"
                    onMouseEnter={() => setActive(i)}
                    onClick={() => go(r.to)}
                    className={cx(
                      "relative flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-base",
                      i === active ? "text-fg" : "text-fg-muted"
                    )}
                  >
                    {i === active ? (
                      <motion.span layoutId="palette-hl" transition={SPRING.indicator} className="absolute inset-0 rounded-md bg-hover ring-1 ring-inset ring-line" aria-hidden />
                    ) : null}
                    <Icon name={r.icon} size={16} className={cx("relative", i === active ? "text-accent" : "text-fg-subtle")} />
                    <span className="relative flex-1">{r.label}</span>
                    {i === active ? <Icon name="arrowRight" size={14} className="relative text-fg-subtle" /> : null}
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

/** Phone tab bar: the four most-used destinations plus search, within thumb reach. */
const TAB_BAR: Array<{ to: string; label: string; icon: IconName; end?: boolean }> = [
  { to: "/", label: "Home", icon: "dashboard", end: true },
  { to: "/app-sales", label: "Orders", icon: "orders" },
  { to: "/push", label: "Push", icon: "push" },
  { to: "/app-users", label: "Users", icon: "users" },
];

function TabBar({ onSearch }: { onSearch: () => void }) {
  return (
    <nav
      aria-label="Quick navigation"
      className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+0.75rem)] z-40 grid grid-cols-5 rounded-2xl border border-side-line bg-side/95 p-1.5 shadow-[0_18px_40px_-12px_rgb(0_0_0/0.55)] backdrop-blur-xl lg:hidden"
    >
      {TAB_BAR.map((t) => (
        <NavLink
          key={t.to}
          to={t.to}
          end={t.end}
          className={({ isActive }) =>
            cx(
              "relative flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10.5px] font-medium transition-colors",
              isActive ? "text-side-active-fg" : "text-side-muted"
            )
          }
        >
          {({ isActive }) => (
            <>
              {isActive ? (
                <motion.span layoutId="tabbar-pill" transition={SPRING.indicator} className="absolute inset-0 rounded-xl bg-brand-500/[0.12] ring-1 ring-inset ring-brand-500/25" aria-hidden />
              ) : null}
              <Icon name={t.icon} size={19} className={cx("relative", isActive && "text-brand-400 drop-shadow-[0_0_6px_rgb(252_217_19/0.6)]")} />
              <span className="relative">{t.label}</span>
            </>
          )}
        </NavLink>
      ))}
      <button type="button" onClick={onSearch} className="flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10.5px] font-medium text-side-muted" aria-label="Search pages">
        <Icon name="search" size={19} />
        <span>Search</span>
      </button>
    </nav>
  );
}

export default function AppShell() {
  const location = useLocation();
  const nav = useNavigate();
  const { theme, setPref } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const menuBtn = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLDivElement>(null);
  useSpotlight();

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
        <a href="#main" className="sr-only z-[90] rounded bg-raised px-3 py-2 text-fg focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
          Skip to content
        </a>

        {/* Desktop sidebar: the warm night "studio" the content is lit from. */}
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-[252px] flex-col border-r border-side-line bg-side lg:flex">
          <div
            className="pointer-events-none absolute inset-x-0 top-0 h-48 bg-[radial-gradient(80%_100%_at_20%_0%,rgb(252_217_19/0.09),transparent_70%)]"
            aria-hidden
          />
          <div className="relative flex h-16 shrink-0 items-center px-5">
            <BrandMark />
          </div>
          <div className="relative px-3 pb-3">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="flex h-9 w-full items-center gap-2.5 rounded-md border border-white/[0.07] bg-white/[0.03] px-3 text-base text-side-muted transition-colors hover:border-white/15 hover:text-side-fg"
            >
              <Icon name="search" size={15} />
              <span className="flex-1 text-left">Jump to…</span>
              <span className="num rounded-[4px] border border-white/10 px-1.5 text-2xs text-side-muted">Ctrl K</span>
            </button>
          </div>
          <SidebarBody railId="rail-desktop" onLogout={() => void doLogout()} />
        </aside>

        {/* Phone / tablet drawer */}
        <AnimatePresence>
          {mobileOpen ? (
            <div className="fixed inset-0 z-50 lg:hidden">
              <motion.div
                className="absolute inset-0 bg-[rgb(12_10_5/0.5)] backdrop-blur-[2px]"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setMobileOpen(false)}
              />
              <motion.div
                ref={drawerRef}
                id="admin-mobile-nav"
                role="dialog"
                aria-modal="true"
                aria-label="Navigation"
                initial={{ x: -290 }}
                animate={{ x: 0 }}
                exit={{ x: -290, transition: { duration: DUR.base, ease: EASE.out } }}
                transition={SPRING.panel}
                className="absolute inset-y-0 left-0 flex w-[280px] max-w-[86vw] flex-col border-r border-side-line bg-side"
              >
                <div className="flex h-16 items-center justify-between px-5">
                  <BrandMark />
                  <button type="button" onClick={() => setMobileOpen(false)} className="rounded-sm p-1.5 text-side-fg hover:bg-white/10" aria-label="Close navigation">
                    <Icon name="close" size={18} />
                  </button>
                </div>
                <SidebarBody railId="rail-mobile" onNavigate={() => setMobileOpen(false)} onLogout={() => void doLogout()} />
              </motion.div>
            </div>
          ) : null}
        </AnimatePresence>

        <div className="relative isolate min-w-0 overflow-x-clip lg:pl-[252px]">
          <div className="ambient" aria-hidden />
          {IS_PREVIEW ? (
            <div className="relative z-[1] flex items-center justify-center gap-2 border-b border-brand-600/30 bg-brand-500 px-4 py-1.5 text-center text-xs font-medium text-on-brand">
              <Icon name="shield" size={13} />
              <span>
                Local preview · fixture data at {API_BASE_URL.replace(/^https?:\/\//, "")} · push delivery and Shopify writes are disabled
              </span>
            </div>
          ) : null}
          <header className="sticky top-0 z-20 border-b border-line/70 bg-canvas/75 backdrop-blur-xl backdrop-saturate-150">
            <div className="mx-auto flex h-14 max-w-[1440px] items-center gap-3 px-4 sm:px-6 lg:px-8">
              <button
                ref={menuBtn}
                type="button"
                onClick={() => setMobileOpen(true)}
                className="-ml-1.5 flex h-9 w-9 items-center justify-center rounded-md text-fg-muted hover:bg-hover hover:text-fg lg:hidden"
                aria-label="Open navigation menu"
                aria-expanded={mobileOpen}
                aria-controls="admin-mobile-nav"
              >
                <Icon name="menu" size={19} />
              </button>
              <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-base">
                {group ? (
                  <>
                    <span className="label-caps hidden text-fg-subtle sm:inline">{group}</span>
                    <Icon name="chevronRight" size={13} className="hidden text-fg-faint sm:inline" />
                  </>
                ) : null}
                <span className="truncate font-medium text-fg">{title}</span>
              </nav>
              <div className="ml-auto flex items-center gap-1">
                <IconButton
                  icon={theme === "dark" ? "sun" : "moon"}
                  label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
                  onClick={() => setPref(theme === "dark" ? "light" : "dark")}
                />
                <a
                  href={`https://admin.shopify.com/store/${import.meta.env.VITE_SHOPIFY_STORE_HANDLE || "face-shine1"}`}
                  target="_blank"
                  rel="noreferrer"
                  className="hidden h-8 items-center gap-1.5 rounded-sm px-2.5 text-base font-medium text-fg-muted transition-colors hover:bg-hover hover:text-fg sm:inline-flex"
                >
                  <Icon name="store" size={15} />
                  Shopify admin
                  <Icon name="external" size={13} className="text-fg-faint" />
                </a>
              </div>
            </div>
          </header>

          <main id="main" className="relative z-[1] mx-auto w-full max-w-[1440px] px-4 pb-32 pt-6 sm:px-6 lg:px-8 lg:pb-16 lg:pt-9">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={location.pathname}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, transition: { duration: DUR.micro } }}
                transition={{ duration: DUR.base, ease: EASE.out }}
              >
                {/* Pages load per route; the fallback mirrors a page header + content block. */}
                <Suspense
                  fallback={
                    <div aria-busy="true" aria-label="Loading page">
                      <Skeleton className="h-3 w-32" />
                      <Skeleton className="mt-3 h-8 w-56" />
                      <Skeleton className="mt-8 h-[320px]" />
                    </div>
                  }
                >
                  <Outlet />
                </Suspense>
              </motion.div>
            </AnimatePresence>
          </main>
        </div>

        <TabBar onSearch={() => setPaletteOpen(true)} />
        <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
      </div>
    </MotionConfig>
  );
}
