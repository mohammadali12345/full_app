import { createContext, useContext } from "react";

export type ToastInput = { tone: "success" | "error" | "info"; title: string; detail?: string };
export const ToastCtx = createContext<(t: ToastInput) => void>(() => undefined);
export const useToast = () => useContext(ToastCtx);
