import { useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { login, logout } from "../api/auth";
import { IS_PREVIEW, PREVIEW_BLOCKED, PROFILE_KEY, TOKEN_KEY } from "../api/client";
import { apiErrorMessage } from "../lib/useAsync";
import { Icon } from "../ui/Icon";
import { Button, Field, IconButton, Input, Notice } from "../ui/primitives";
import { useTheme } from "../ui/themeContext";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const nav = useNavigate();
  const [params] = useSearchParams();
  const expired = params.get("expired") === "1";
  const { theme, setPref } = useTheme();

  const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErr("");
    setLoading(true);
    try {
      const { token, user } = await login(email.trim(), password);
      localStorage.setItem(TOKEN_KEY, token);
      // The server enforces admin access on every /admin call; this only stops a customer account
      // from landing in an admin UI that would fail everywhere.
      if (user && user.role !== "ADMIN") {
        await logout();
        setErr("This account is not an administrator. Sign in with an admin account.");
        return;
      }
      if (user) localStorage.setItem(PROFILE_KEY, JSON.stringify({ id: user.id, email: user.email, name: user.name, role: user.role }));
      nav("/", { replace: true });
    } catch (error: unknown) {
      setErr(apiErrorMessage(error, "Sign-in failed"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative grid min-h-screen bg-canvas lg:grid-cols-[minmax(0,1fr)_minmax(480px,560px)]">
      {/* Night panel: the brand light rises behind the headline (CSS gradients only). */}
      <div className="relative hidden overflow-hidden border-r border-side-line bg-side lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div
          className="pointer-events-none absolute -right-48 -top-56 h-[640px] w-[640px] rounded-full opacity-[0.16] animate-drift motion-reduce:animate-none"
          style={{ background: "radial-gradient(closest-side, #fcd913, transparent)" }}
          aria-hidden
        />
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage: "linear-gradient(rgb(255 255 255/.5) 1px, transparent 1px), linear-gradient(90deg, rgb(255 255 255/.5) 1px, transparent 1px)",
            backgroundSize: "56px 56px",
            maskImage: "radial-gradient(ellipse at 70% 20%, black, transparent 70%)",
          }}
          aria-hidden
        />
        <div className="relative flex items-center gap-2.5">
          <Mark size={36} />
          <div className="leading-tight">
            <div className="font-display text-[16px] font-semibold tracking-[-0.02em] text-white">FaceShine</div>
            <div className="label-caps mt-0.5 text-side-muted">Admin</div>
          </div>
        </div>
        <div className="relative max-w-lg">
          <div className="label-caps text-brand-400">Operations console</div>
          <h1 className="display mt-3 text-[44px] leading-[1.05] text-white">Run the FaceShine app from one place.</h1>
          <p className="mt-4 max-w-md text-md leading-relaxed text-side-muted">
            Customers, loyalty, app orders and push notifications, with numbers taken straight from the backend.
          </p>
          <ul className="mt-9 space-y-3.5 text-base text-side-fg">
            {["Broadcasts confirmed with the real recipient count", "Loyalty ledgers and app orders per customer", "Catalog read live from Shopify"].map((t) => (
              <li key={t} className="flex items-center gap-3">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-500/15 text-brand-400 ring-1 ring-inset ring-brand-500/30">
                  <Icon name="check" size={12} strokeWidth={2.4} />
                </span>
                {t}
              </li>
            ))}
          </ul>
        </div>
        <p className="label-caps relative text-side-muted">Authorized staff only · sessions are tied to your admin account</p>
      </div>

      <div className="relative flex items-center justify-center overflow-hidden px-5 py-12 sm:px-10">
        <div className="lit-hero pointer-events-none absolute inset-0 lg:hidden" aria-hidden />
        <div className="absolute right-4 top-4">
          <IconButton
            icon={theme === "dark" ? "sun" : "moon"}
            label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            onClick={() => setPref(theme === "dark" ? "light" : "dark")}
          />
        </div>
        <div className="relative w-full max-w-[380px] animate-rise">
          <div className="mb-10 flex items-center gap-2.5 lg:hidden">
            <Mark size={34} />
            <span className="font-display text-[16px] font-semibold tracking-[-0.02em] text-fg">FaceShine Admin</span>
          </div>
          <div className="label-caps text-fg-subtle">Welcome back</div>
          <h2 className="display mt-2 text-3xl text-fg">Sign in</h2>
          <p className="mt-2 text-base text-fg-muted">Use your FaceShine administrator account.</p>

          <div className="mt-6 space-y-3 empty:hidden">
            {IS_PREVIEW ? (
              <Notice tone="brand" title="Local preview">
                Connected to the isolated preview backend with fixture data. Nothing here reaches production.
              </Notice>
            ) : null}
            {PREVIEW_BLOCKED ? <Notice tone="danger">This preview build is pointed at a non-local API and will not send requests.</Notice> : null}
            {expired && !err ? <Notice tone="warning">Your session ended. Sign in again to continue.</Notice> : null}
            {err ? <Notice tone="danger">{err}</Notice> : null}
          </div>

          <form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
            <Field label="Email" htmlFor="login-email">
              <Input
                id="login-email"
                type="email"
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="h-11"
                placeholder="you@faceshine.me"
              />
            </Field>
            <Field label="Password" htmlFor="login-password">
              <div className="relative">
                <Input
                  id="login-password"
                  type={showPw ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="h-11 pr-16"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((s) => !s)}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-sm px-2.5 py-1.5 text-xs font-medium text-fg-subtle transition-colors hover:bg-hover hover:text-fg"
                  aria-pressed={showPw}
                >
                  {showPw ? "Hide" : "Show"}
                </button>
              </div>
            </Field>
            <Button type="submit" variant="primary" size="lg" className="w-full" loading={loading} disabled={!email.trim() || !password}>
              {loading ? "Signing in…" : "Sign in"}
            </Button>
          </form>
          <p className="mt-8 flex items-center gap-1.5 text-xs text-fg-subtle">
            <Icon name="shield" size={13} /> Access is checked by the server on every request.
          </p>
        </div>
      </div>
    </div>
  );
}

function Mark({ size }: { size: number }) {
  return (
    <div
      className="flex items-center justify-center rounded-[10px] bg-brand-500 shadow-[inset_0_1px_0_rgb(255_255_255/0.5),inset_0_-2px_0_rgb(0_0_0/0.1),0_0_22px_rgb(252_217_19/0.4)]"
      style={{ width: size, height: size }}
    >
      <span className="font-display font-extrabold leading-none tracking-[-0.06em] text-on-brand" style={{ fontSize: Math.round(size * 0.42) }}>
        fs
      </span>
    </div>
  );
}
