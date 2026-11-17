import { useCallback, useEffect, useState } from "react";
import api, { API_BASE_URL, IS_PREVIEW } from "../api/client";
import { storedProfile } from "../api/auth";
import { SHOPIFY_STORE_HANDLE } from "../config/shop";
import { apiErrorMessage } from "../lib/useAsync";
import { Icon } from "../ui/Icon";
import { Badge, Button, Card, CardHeader, KeyValue, Mono, Notice, PageHeader } from "../ui/primitives";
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

  return (
    <div>
      <PageHeader title="System & settings" description="Connection health, environment and where each part of FaceShine is managed." />

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Backend status"
            description="Live check of the FaceShine API"
            actions={<Button size="sm" icon="refresh" loading={checking} onClick={() => void check()}>Check now</Button>}
          />
          <div className="mt-4 flex items-center gap-3 rounded-md bg-ink-50 p-4">
            <span className={`relative flex h-3 w-3`}>
              {health?.ok ? <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success-500 opacity-40" /> : null}
              <span className={`relative inline-flex h-3 w-3 rounded-full ${health == null ? "bg-ink-300" : health.ok ? "bg-success-500" : "bg-danger-500"}`} />
            </span>
            <div className="text-[13px]">
              <div className="font-semibold text-ink-900">{health == null ? "Checking…" : health.ok ? "Operational" : "Unreachable"}</div>
              <div className="text-ink-500">
                {health ? `${health.latencyMs} ms · checked ${fmtDateTime(health.checkedAt)}` : "—"}
              </div>
            </div>
          </div>
          {health?.error ? <Notice tone="danger" className="mt-3">{health.error}</Notice> : null}
          <KeyValue
            className="mt-3"
            items={[
              { label: "API", value: <Mono>{API_BASE_URL}</Mono> },
              { label: "Server time", value: health?.time ? fmtDateTime(health.time) : "—" },
              { label: "Environment", value: IS_PREVIEW ? <Badge tone="brand">Local preview</Badge> : import.meta.env.DEV ? <Badge tone="warning">Development</Badge> : <Badge tone="success">Production</Badge> },
            ]}
          />
        </Card>

        <Card>
          <CardHeader title="Session" description="Your admin sign-in on this browser" />
          <KeyValue
            className="mt-3"
            items={[
              { label: "Signed in as", value: profile?.email ?? "—" },
              { label: "Role", value: <Badge tone="dark">Admin</Badge> },
              { label: "Session length", value: "30 days, ended by Sign out" },
              { label: "Access control", value: "Checked by the server on every request" },
            ]}
          />
          <Notice className="mt-4" tone="neutral">
            Signing out now also ends the session on the server. Before, it only removed the token from this browser, so a copied token kept
            working until it expired.
          </Notice>
        </Card>

        <Card className="lg:col-span-2" padded={false}>
          <div className="p-5 pb-3">
            <CardHeader
              title="Where things are managed"
              description="What can change without republishing the app, and what needs an update or a store release."
              actions={
                <a
                  href={`https://admin.shopify.com/store/${SHOPIFY_STORE_HANDLE}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-8 items-center gap-1.5 rounded-sm border border-ink-200 px-3 text-[13px] font-medium hover:bg-ink-50"
                >
                  <Icon name="store" size={15} /> Shopify admin <Icon name="external" size={13} />
                </a>
              }
            />
          </div>
          <ul className="divide-y divide-ink-100 border-t border-ink-100">
            {MANAGED_WHERE.map((m) => (
              <li key={m.area} className="grid gap-1 px-5 py-3 text-[13px] sm:grid-cols-[minmax(0,1.3fr)_150px_minmax(0,1.5fr)] sm:items-center sm:gap-4">
                <span className="font-medium text-ink-900">{m.area}</span>
                <span><Badge tone={m.tone}>{m.where}</Badge></span>
                <span className="text-ink-500">{m.note}</span>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title="About the old settings screen" />
          <p className="mt-2 text-[13px] leading-relaxed text-ink-600">
            The previous Settings page offered store, theme, notification, two-factor and session-timeout options, but the backend has no
            settings endpoint: nothing was ever loaded or saved, and none of those switches had any effect. It was replaced by this page so
            the admin does not show controls that do nothing. Real settings (for example a minimum app version or maintenance message)
            would need a backend setting store and app support; see the audit recommendations.
          </p>
        </Card>
      </div>
    </div>
  );
}
