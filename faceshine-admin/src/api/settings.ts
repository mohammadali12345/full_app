    import api from "./client";

    export type Settings = {
    shopifyStore?: string;
    storefrontTokenMasked?: string;
    earnRate?: number; // points per $1
    logoUrl?: string;
    theme?: "light" | "dark" | "system";
    pushImageDefault?: string;
    };

    export const getSettings = () =>
    api.get<Settings>("/admin/settings").then(r => r.data);

    export const updateSettings = (patch: Partial<Settings>) =>
    api.put<{ ok: true }>("/admin/settings", patch).then(r => r.data);
