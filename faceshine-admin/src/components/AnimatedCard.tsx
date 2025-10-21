    // src/components/AnimatedCard.tsx
    import { motion } from "framer-motion";
    import type { PropsWithChildren } from "react";

    export default function AnimatedCard({ children }: PropsWithChildren) {
    return (
        <motion.div
        className="card"
        whileHover={{ y: -2 }}
        transition={{ type: "spring", stiffness: 320, damping: 22 }}
        >
        {children}
        </motion.div>
    );
    }
