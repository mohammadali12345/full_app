import { cx } from "./cx";

export type Variant = "primary" | "brand" | "inverse" | "secondary" | "ghost" | "danger";
export type Size = "sm" | "md" | "lg";
const LIT =
  "bg-[linear-gradient(180deg,#ffe24d,#f6c900)] text-on-brand font-semibold " +
  "shadow-[inset_0_1px_0_rgb(255_255_255/0.55),inset_0_-1px_0_rgb(120_90_0/0.18),0_6px_16px_-8px_rgb(229_182_0/0.85)] " +
  "hover:brightness-[1.05] hover:shadow-[inset_0_1px_0_rgb(255_255_255/0.6),inset_0_-1px_0_rgb(120_90_0/0.18),0_0_0_1px_rgb(252_217_19/0.35),0_10px_24px_-8px_rgb(229_182_0/0.9)] " +
  "active:brightness-[0.97]";
export const VARIANT: Record<Variant, string> = {
  primary: LIT,
  brand: LIT,
  inverse: "bg-inverse text-on-inverse shadow-xs hover:opacity-90",
  secondary: "border border-line bg-surface text-fg shadow-xs hover:border-line-strong hover:bg-hover",
  ghost: "text-fg-muted hover:bg-hover hover:text-fg",
  danger: "bg-danger-500 text-white font-semibold shadow-xs hover:brightness-110",
};
export const SIZE: Record<Size, string> = {
  sm: "h-8 px-3 text-sm gap-1.5 rounded-sm",
  md: "h-9 px-3.5 text-base gap-2 rounded-md",
  lg: "h-11 px-5 text-md gap-2 rounded-md",
};

/** Button look for links (react-router <Link>, external <a>) so navigation is not a fake button. */
export const buttonClass = (variant: Variant = "secondary", size: Size = "md", className?: string) =>
  cx(
    "inline-flex select-none items-center justify-center whitespace-nowrap font-medium transition-[background-color,border-color,color,box-shadow,filter,opacity] duration-150 ease-out active:translate-y-px",
    VARIANT[variant],
    SIZE[size],
    className
  );

