import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { login } from "../api/auth";
import axios from "axios";

// ✅ import the token key from the client so they always match
import { TOKEN_KEY } from "../api/client"; // <-- add this (see below)

export default function Login() {
    const [email, setEmail] = useState<string>("");
    const [password, setPassword] = useState<string>("");
    const [err, setErr] = useState<string>("");
    const [loading, setLoading] = useState<boolean>(false);
    const nav = useNavigate();

    const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setErr("");
        setLoading(true);
        try {
            const { token } = await login(email.trim(), password);

            // ❌ old: localStorage.setItem("token", token);
            // ✅ new: use the same key the axios client reads
            localStorage.setItem(TOKEN_KEY, token);

            nav("/", { replace: true });
        } catch (error: unknown) {
            let message = "Login failed";
            if (axios.isAxiosError(error)) {
                const data = error.response?.data as { error?: string; message?: string } | undefined;
                message = data?.error ?? data?.message ?? error.message ?? message;
            } else if (error instanceof Error) {
                message = error.message;
            }
            setErr(message);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="dv grid place-items-center p-6">
            <form onSubmit={onSubmit} className="card w-full max-w-sm space-y-4">
                <div>
                    <h1 className="text-2xl font-semibold">Admin Login</h1>
                    <p className="muted text-sm">Sign in to manage users, loyalty, and push.</p>
                </div>

                {err && (
                    <div className="rounded-lg border border-red-200 bg-red-50 p-2 text-sm text-red-700">
                        {err}
                    </div>
                )}

                <div className="space-y-2">
                    <label className="text-sm">Email</label>
                    <input
                        className="input h-12 text-base"
                        placeholder="you@example.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        inputMode="email"
                        autoComplete="email"
                        required
                    />
                </div>

                <div className="space-y-2">
                    <label className="text-sm">Password</label>
                    <input
                        className="input h-12 text-base"
                        placeholder="••••••••"
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        autoComplete="current-password"
                        required
                    />
                </div>

                <button className="btn w-full h-14 text-lg" disabled={loading}>
                    {loading ? "Signing in…" : "Sign in"}
                </button>

                <p className="muted text-xs">
                    Tip: for quick UI testing:
                    <code> localStorage.setItem("{TOKEN_KEY}", "dev") </code>
                </p>
            </form>
        </div>
    );
}
