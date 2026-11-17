import { useCallback, useState, type ReactNode } from "react";
import { ToastCtx as Ctx, type ToastInput } from "./toastContext";
import { AnimatePresence, motion } from "framer-motion";
import { Icon } from "./Icon";
import { cx } from "./cx";

type Toast = ToastInput & { id: number };

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const push = useCallback((t: ToastInput) => {
    const id = Date.now() + Math.random();
    setToasts((all) => [...all.slice(-3), { ...t, id }]);
    window.setTimeout(() => setToasts((all) => all.filter((x) => x.id !== id)), t.tone === "error" ? 7000 : 4500);
  }, []);
  return (
    <Ctx.Provider value={push}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed bottom-4 right-4 z-[80] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2">
        <AnimatePresence initial={false}>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: 10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: 24 }}
              transition={{ duration: 0.18 }}
              role={t.tone === "error" ? "alert" : "status"}
              className="pointer-events-auto flex gap-3 rounded-md border border-ink-200 bg-surface px-3.5 py-3 shadow-pop"
            >
              <Icon
                name={t.tone === "success" ? "checkCircle" : t.tone === "error" ? "xCircle" : "info"}
                size={18}
                className={cx(t.tone === "success" ? "text-success-500" : t.tone === "error" ? "text-danger-500" : "text-info-500")}
              />
              <div className="min-w-0 text-[13px]">
                <p className="font-medium text-ink-900">{t.title}</p>
                {t.detail ? <p className="mt-0.5 text-ink-500">{t.detail}</p> : null}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  );
}

