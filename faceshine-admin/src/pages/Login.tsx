import { useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { login, logout } from "../api/auth";
import { IS_PREVIEW, PREVIEW_BLOCKED, PROFILE_KEY, TOKEN_KEY } from "../api/client";
import { apiErrorMessage } from "../lib/useAsync";
import { Icon } from "../ui/Icon";
import { Button, Field, Input, Notice } from "../ui/primitives";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);
  const nav = useNavigate();
  const [params] = useSearchParams();
  const expired = params.get("expired") === "1";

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
    <div className="grid min-h-screen bg-canvas lg:grid-cols-[1fr_minmax(480px,560px)]">
      <div className="relative hidden overflow-hidden bg-ink-900 lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div
          className="pointer-events-none absolute -right-40 -top-40 h-[520px] w-[520px] rounded-full opacity-[0.12]"
          style={{ background: "radial-gradient(closest-side, #fcd913, transparent)" }}
        />
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-brand-500">
            <span className="text-[16px] font-black tracking-[-0.06em] text-ink-950">fs</span>
          </div>
          <span className="text-[15px] font-semibold text-white">FaceShine</span>
        </div>
        <div className="max-w-md">
          <h1 className="text-[34px] font-semibold leading-[1.15] tracking-[-0.03em] text-white">
            Run the FaceShine app from one place.
          </h1>
          <p className="mt-4 text-[15px] leading-relaxed text-ink-300">
            Customers, loyalty, app orders and push notifications — with numbers taken straight from the backend.
          </p>
          <ul className="mt-8 space-y-3 text-[14px] text-ink-300">
            {["Broadcasts confirmed with the real recipient count", "Loyalty ledgers and app orders per customer", "Catalog read live from Shopify"].map(
              (t) => (
                <li key={t} className="flex items-center gap-3">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-brand-500/15 text-brand-400">
                    <Icon name="check" size={13} strokeWidth={2.25} />
                  </span>
                  {t}
                </li>
              )
            )}
          </ul>
        </div>
        <p className="text-[12px] text-ink-500">Authorized staff only. Sessions are tied to your admin account.</p>
      </div>

      <div className="flex items-center justify-center px-5 py-12 sm:px-10">
        <div className="w-full max-w-[380px]">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <div className="flex h-9 w-9 items-center justify-center rounded-[9px] bg-brand-500">
              <span className="text-[14px] font-black tracking-[-0.06em] text-ink-950">fs</span>
            </div>
            <span className="text-[15px] font-semibold">FaceShine Admin</span>
          </div>
          <h2 className="text-[24px] font-semibold tracking-[-0.02em] text-ink-950">Sign in</h2>
          <p className="mt-1.5 text-[14px] text-ink-500">Use your FaceShine administrator account.</p>

          <div className="mt-6 space-y-3">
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
                className="h-10"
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
                  className="h-10 pr-16"
                />
                <button
                  type="button"
                  onClick={() => setShowPw((s) => !s)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded px-2 py-1 text-[12px] font-medium text-ink-500 hover:text-ink-900"
                  aria-pressed={showPw}
                >
                  {showPw ? "Hide" : "Show"}
                </button>
              </div>
            </Field>
            <Button type="submit" variant="primary" className="h-10 w-full" loading={loading} disabled={!email.trim() || !password}>
              {loading ? "Signing in…" : "Sign in"}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}
