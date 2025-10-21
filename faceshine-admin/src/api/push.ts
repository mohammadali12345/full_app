    import api from "./client";

    export type PushBody = { title: string; message: string; image?: string; segment?: string };
    export type PushLog = { id: string; title: string; sentAt: string; audience: string; delivered?: number; opened?: number };

    export const sendPush = (body: PushBody) =>
    api.post<{ id: string }>("/admin/push", body).then(r => r.data);

    export const pushHistory = () =>
    api.get<PushLog[]>("/admin/push/history").then(r => r.data);
