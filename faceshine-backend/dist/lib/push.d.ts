/** Expo Push API ticket for one recipient */
export type ExpoPushTicket = {
    status: "ok";
    id: string;
} | {
    status: "error";
    message: string;
    details?: {
        error?: string;
        [k: string]: unknown;
    };
};
export type ExpoPushResponse = {
    data?: ExpoPushTicket[];
    errors?: unknown;
};
export declare function sendPush(expoTokens: string[], payload: {
    title: string;
    body: string;
    data?: unknown;
}): Promise<ExpoPushResponse>;
//# sourceMappingURL=push.d.ts.map