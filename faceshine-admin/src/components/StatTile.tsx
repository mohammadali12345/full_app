    import type { PropsWithChildren } from "react";
    import { motion } from "framer-motion";

    export default function StatTile({
    label,
    value,
    delta,
    children,
    }: PropsWithChildren<{ label: string; value: string | number; delta?: string }>) {
    return (
        <motion.div
        className="card rounded-[1.25rem]"
        whileHover={{ y: -2 }}
        transition={{ type: "spring", stiffness: 320, damping: 22 }}
        >
        <div className="flex items-start justify-between">
            <div>
            <div className="text-xs uppercase tracking-wide muted">{label}</div>
            <div className="mt-1 text-3xl font-semibold">{value}</div>
            {delta && <div className="text-xs mt-1 text-emerald-600">{delta}</div>}
            </div>
            {/* sparkline / icon slot */}
            <div className="w-28 h-12 text-brand-600">{children}</div>
        </div>
        </motion.div>
    );
    }
