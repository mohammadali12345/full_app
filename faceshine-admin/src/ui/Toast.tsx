import { useCallback, useState, type ReactNode } from "react";
import { ToastCtx as Ctx, type ToastInput } from "./toastContext";
import { AnimatePresence, motion } from "framer-motion";
import { Icon } from "./Icon";
import { cx } from "./cx";
import { SPRING } from "./motion";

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
      <div
        aria-live="polite"
        className="pointer-events-none fixed bottom-[calc(env(safe-area-inset-bottom)+5rem)] right-4 z-[80] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2 lg:bottom-5 lg:right-5"
      >
        <AnimatePresence initial={false}>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: 12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: 24, transition: { duration: 0.15 } }}
              transition={SPRING.panel}
              role={t.tone === "error" ? "alert" : "status"}
              className="pointer-events-auto flex gap-3 overflow-hidden rounded-lg border border-line bg-raised/95 px-3.5 py-3 shadow-pop backdrop-blur-md"
            >
              <span
                className={cx(
                  "mt-px flex h-6 w-6 shrink-0 items-center justify-center rounded-full",
                  t.tone === "success" ? "bg-success-50 text-success-700" : t.tone === "error" ? "bg-danger-50 text-danger-700" : "bg-info-50 text-info-700"
                )}
              >
                <Icon name={t.tone === "success" ? "check" : t.tone === "error" ? "alert" : "info"} size={14} strokeWidth={2.2} />
              </span>
              <div className="min-w-0 text-base">
                <p className="font-medium text-fg">{t.title}</p>
                {t.detail ? <p className="mt-0.5 text-sm text-fg-subtle">{t.detail}</p> : null}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  );
}
