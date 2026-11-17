import axios from "axios";

export const TOKEN_KEY = "faceshine_admin_token"; // unify everywhere
export const PROFILE_KEY = "faceshine_admin_profile";

const baseURL =
  (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "") || "http://localhost:4000";

/** True for the isolated local preview build (`vite --mode preview`). */
export const IS_PREVIEW = import.meta.env.MODE === "preview";

// Preview safety: the preview build may only talk to a loopback backend. If it is ever started with a
// production URL, every request is refused before it leaves the browser.
const previewTargetOk = (() => {
  try {
    const h = new URL(baseURL).hostname;
    return h === "127.0.0.1" || h === "localhost" || h === "[::1]";
  } catch {
    return false;
  }
})();
export const PREVIEW_BLOCKED = IS_PREVIEW && !previewTargetOk;

export const API_BASE_URL = baseURL;

export const api = axios.create({
  baseURL,
  timeout: 20000,
  headers: { "Content-Type": "application/json" },
});

// Attach bearer token if present
api.interceptors.request.use((cfg) => {
  if (PREVIEW_BLOCKED) {
    return Promise.reject(new Error(`Preview build refused a request to non-local API ${baseURL}`));
  }
  const t = localStorage.getItem(TOKEN_KEY);
  if (t) cfg.headers.Authorization = `Bearer ${t}`;
  return cfg;
});

// Handle 401s — but don't redirect on /auth/login or /auth/signup
api.interceptors.response.use(
  (r) => r,
  (err) => {
    const status = err?.response?.status;
    const url: string | undefined = err?.config?.url;

    const isAuthEndpoint =
      typeof url === "string" && (/\/auth\/login\b/.test(url) || /\/auth\/signup\b/.test(url) || /\/auth\/logout\b/.test(url));

    if (status === 401 && !isAuthEndpoint) {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(PROFILE_KEY);
      if (!location.pathname.includes("/login")) {
        location.href = "/login?expired=1";
      }
    }

    if (import.meta.env.DEV || IS_PREVIEW) {
      console.error("[API ERROR]", err?.config?.method?.toUpperCase(), url, err?.response?.status ?? err.message);
    }

    return Promise.reject(err);
  }
);

export default api;
