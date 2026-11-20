import { useCallback, useEffect, useState } from "react";
import api, { API_BASE_URL, IS_PREVIEW } from "../api/client";
import { storedProfile } from "../api/auth";
import { SHOPIFY_STORE_HANDLE } from "../config/shop";
import { apiErrorMessage } from "../lib/useAsync";
import { Icon } from "../ui/Icon";
import { Avatar, Badge, Button, Card, CardHeader, KeyValue, Mono, Notice, PageHeader } from "../ui/primitives";
import { buttonClass } from "../ui/buttonStyles";
import { cx } from "../ui/cx";
import { fmtDateTime } from "../ui/format";

type Health = { ok: boolean; latencyMs: number; time?: string; error?: string; checkedAt: string };

const MANAGED_WHERE: Array<{ area: string; where: string; tone: "dark" | "info" | "neutral" | "warning"; note: string }> = [
  { area: "Push broadcasts and single-customer tests", where: "This admin", tone: "dark", note: "Instant; no app release needed." },
  { area: "Loyalty balances and history (view)", where: "This admin", tone: "dark", note: "Same ledger the app's Rewards screen reads." },
  { area: "App users, giveaways, CSV exports", where: "This admin", tone: "dark", note: "Read from the FaceShine database." },
  { area: "Products, prices, stock, collections, banners", where: "Shopify", tone: "info", note: "The app reads them live; changes appear without an app release." },
  { area: "Orders: fulfilment, refunds, cancellations", where: "Shopify", tone: "info", note: "App orders are mirrored here read-only." },
  { area: "Discounts and checkout", where: "Shopify", tone: "info", note: "The app hands checkout to Shopify." },
  { area: "App screens, texts and logic", where: "Expo OTA update", tone: "warning", note: "JavaScript-only changes; owner approval and staged rollout." },
  { area: "Icons, permissions, native modules, version", where: "Store release", tone: "neutral", note: "New native build through App Store / Google Play review." },
];

export default function SystemSettings() {
  const profile = storedProfile();
  const [health, setHealth] = useState<Health | null>(null);
  const [checking, setChecking] = useState(false);

  const check = useCallback(async () => {
    setChecking(true);
    const t0 = performance.now();
    try {
      const res = await api.get<{ ok: boolean; time: string }>("/health", { timeout: 10000 });
      setHealth({ ok: Boolean(res.data?.ok), time: res.data?.time, latencyMs: Math.round(performance.now() - t0), checkedAt: new Date().toISOString() });
    } catch (e) {
      setHealth({ ok: false, latencyMs: Math.round(performance.now() - t0), error: apiErrorMessage(e), checkedAt: new Date().toISOString() });
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void check();
  }, [check]);

  const state = health == null ? "checking" : health.ok ? "ok" : "down";

  return (
    <div>
      <PageHeader
        eyebrow="System · this browser and the API"
        title="System & settings"
        description="Connection health, environment and where each part of FaceShine is managed."
      />

      <div className="grid gap-4 sm:gap-5 lg:grid-cols-2">
        <Card lit hero padded={false}>
          <div className="p-4 sm:p-5">
            <CardHeader
              eyebrow="Backend"
              title="API status"
              description="Live check of the FaceShine API"
              actions={
                <Button size="sm" icon="refresh" loading={checking} onClick={() => void check()}>
                  Check now
                </Button>
              }
            />
            <div className="mt-4 flex items-center gap-4 rounded-md border border-line-soft bg-sunken px-4 py-3.5" aria-live="polite">
              <span className="relative flex h-3 w-3 shrink-0">
                {state === "ok" ? <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success-500 opacity-40 motion-reduce:hidden" /> : null}
                <span
                  className={cx(
                    "relative inline-flex h-3 w-3 rounded-full",
                    state === "checking" ? "bg-fg-faint" : state === "ok" ? "bg-success-500 shadow-[0_0_10px_rgb(34_197_94/0.6)]" : "bg-danger-500"
                  )}
                />
              </span>
              <div className="min-w-0 flex-1">
                <div className="font-display text-lg font-semibold leading-tight text-fg">
                  {state === "checking" ? "Checking…" : state === "ok" ? "Operational" : "Unreachable"}
                </div>
                <div className="mt-0.5 text-sm text-fg-subtle">{health ? <span className="num">checked {fmtDateTime(health.checkedAt)}</span> : "—"}</div>
              </div>
              {health ? (
                <div className="shrink-0 text-right">
                  <div className="figure text-2xl leading-none text-fg">
                    {health.latencyMs}
                    <span className="ml-0.5 font-sans text-sm font-normal text-fg-subtle">ms</span>
                  </div>
                  <div className="label-caps mt-1 text-fg-subtle">Round trip</div>
                </div>
              ) : null}
            </div>
            {health?.error ? (
              <Notice tone="danger" className="mt-3">
                {health.error}
              </Notice>
            ) : null}
            <KeyValue
              className="mt-3"
              items={[
                { label: "API", value: <Mono className="break-all">{API_BASE_URL}</Mono> },
                { label: "Server time", value: health?.time ? <span className="num">{fmtDateTime(health.time)}</span> : "—" },
                {
                  label: "Environment",
                  value: IS_PREVIEW ? (
                    <Badge tone="brand" dot>
                      Local preview
                    </Badge>
                  ) : import.meta.env.DEV ? (
                    <Badge tone="warning">Development</Badge>
                  ) : (
                    <Badge tone="success">Production</Badge>
                  ),
                },
              ]}
            />
          </div>
        </Card>

        <Card padded={false}>
          <div className="p-4 sm:p-5">
            <CardHeader eyebrow="You" title="Session" description="Your admin sign-in on this browser" />
            <div className="mt-4 flex items-center gap-3 rounded-md border border-line-soft bg-sunken px-4 py-3">
              <Avatar name={profile?.name} email={profile?.email} size={36} />
              <div className="min-w-0">
                <div className="truncate font-medium text-fg">{profile?.name || profile?.email || "—"}</div>
                {profile?.name ? <div className="truncate text-sm text-fg-subtle">{profile.email}</div> : null}
              </div>
              <Badge tone="dark" className="ml-auto">
                Admin
              </Badge>
            </div>
            <KeyValue
              className="mt-3"
              items={[
                { label: "Signed in as", value: profile?.email ?? "—" },
                { label: "Session length", value: "30 days, ended by Sign out" },
                { label: "Access control", value: "Checked by the server on every request" },
              ]}
            />
            <Notice className="mt-4" tone="neutral">
              Signing out now also ends the session on the server. Before, it only removed the token from this browser, so a copied token kept working
              until it expired.
            </Notice>
          </div>
        </Card>

        <Card className="lg:col-span-2" padded={false}>
          <div className="p-4 pb-3 sm:p-5 sm:pb-3">
            <CardHeader
              eyebrow="Ownership"
              title="Where things are managed"
              description="What can change without republishing the app, and what needs an update or a store release."
              actions={
                <a href={`https://admin.shopify.com/store/${SHOPIFY_STORE_HANDLE}`} target="_blank" rel="noreferrer" className={buttonClass("secondary", "sm")}>
                  <Icon name="store" size={15} /> Shopify admin <Icon name="external" size={13} />
                </a>
              }
            />
          </div>
          <div className="hidden grid-cols-[minmax(0,1.3fr)_160px_minmax(0,1.5fr)] gap-4 border-y border-line bg-sunken/70 px-5 py-2 md:grid">
            <span className="label-caps text-fg-subtle">Area</span>
            <span className="label-caps text-fg-subtle">Managed in</span>
            <span className="label-caps text-fg-subtle">How changes reach customers</span>
          </div>
          <ul className="divide-y divide-line-soft border-t border-line-soft md:border-t-0">
            {MANAGED_WHERE.map((m) => (
              <li key={m.area} className="grid gap-1.5 px-4 py-3 text-base sm:px-5 md:grid-cols-[minmax(0,1.3fr)_160px_minmax(0,1.5fr)] md:items-center md:gap-4">
                <span className="font-medium text-fg">{m.area}</span>
                <span>
                  <Badge tone={m.tone}>{m.where}</Badge>
                </span>
                <span className="text-sm text-fg-subtle">{m.note}</span>
              </li>
            ))}
          </ul>
        </Card>

        <section className="rounded-lg border border-dashed border-line-strong/70 px-4 py-4 sm:px-5 lg:col-span-2">
          <h2 className="label-caps text-fg-subtle">About the old settings screen</h2>
          <p className="mt-2 text-sm leading-relaxed text-fg-muted">
            The previous Settings page offered store, theme, notification, two-factor and session-timeout options, but the backend has no settings
            endpoint: nothing was ever loaded or saved, and none of those switches had any effect. It was replaced by this page so the admin does not
            show controls that do nothing. Real settings (for example a minimum app version or maintenance message) would need a backend setting
            store and app support; see the audit recommendations.
          </p>
        </section>
      </div>
    </div>
  );
}
