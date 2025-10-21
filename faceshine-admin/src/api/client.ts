    import axios from "axios";

    export const TOKEN_KEY = "faceshine_admin_token"; // unify everywhere

    const baseURL =
    (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, "") ||
    "http://localhost:4000";

    export const api = axios.create({
    baseURL,
    timeout: 20000,
    headers: { "Content-Type": "application/json" },
    });

    // Attach bearer token if present
    api.interceptors.request.use((cfg) => {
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
        typeof url === "string" &&
        (/\/auth\/login\b/.test(url) || /\/auth\/signup\b/.test(url));

        if (status === 401 && !isAuthEndpoint) {
        if (localStorage.getItem(TOKEN_KEY)) {
            localStorage.removeItem(TOKEN_KEY);
        }
        if (!location.pathname.includes("/login")) {
            location.href = "/login";
        }
        }

        // log for debugging
        const data = err?.response?.data;
        console.error(
        "[API ERROR]",
        err?.config?.method?.toUpperCase(),
        url,
        data || err.message
        );

        return Promise.reject(err);
    }
    );

    export default api;
