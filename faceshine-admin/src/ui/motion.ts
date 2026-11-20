/**
 * Motion tokens for framer-motion. Mirrors the CSS tokens in index.css (--dur-*, --ease-*).
 * Everything here is disabled for users who ask for reduced motion: AppShell wraps the app in
 * <MotionConfig reducedMotion="user">, and CSS transitions collapse via the reduced-motion rule.
 */
export const DUR = { micro: 0.09, fast: 0.15, base: 0.24, slow: 0.36 } as const;
export const EASE = {
  out: [0.2, 0.8, 0.2, 1] as [number, number, number, number],
  inOut: [0.65, 0, 0.35, 1] as [number, number, number, number],
};
export const SPRING = {
  /** Indicators that slide between options (nav rail, segmented control). */
  indicator: { type: "spring", stiffness: 520, damping: 42, mass: 0.8 } as const,
  /** Panels and sheets. */
  panel: { type: "spring", stiffness: 380, damping: 38 } as const,
};
/** Staggered entrance for groups of cards: parent + child variants. */
export const stagger = {
  parent: { hidden: {}, show: { transition: { staggerChildren: 0.045, delayChildren: 0.02 } } },
  child: {
    hidden: { opacity: 0, y: 8 },
    show: { opacity: 1, y: 0, transition: { duration: DUR.base, ease: EASE.out } },
  },
};
