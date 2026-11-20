import {
  forwardRef,
  useId,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { motion } from "framer-motion";
import { Icon, type IconName } from "./Icon";
import { initials } from "./format";
import { SPRING } from "./motion";

import { cx } from "./cx";

/* ------------------------------------------------------------------ Button
 * primary  – the lit action: brand gold, one per view.
 * inverse  – strong neutral (ink in light, warm white in dark).
 * secondary, ghost, danger – as named. "brand" is kept as an alias of primary.
 */
type Variant = "primary" | "brand" | "inverse" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md" | "lg";
const LIT =
  "bg-[linear-gradient(180deg,#ffe24d,#f6c900)] text-on-brand font-semibold " +
  "shadow-[inset_0_1px_0_rgb(255_255_255/0.55),inset_0_-1px_0_rgb(120_90_0/0.18),0_6px_16px_-8px_rgb(229_182_0/0.85)] " +
  "hover:brightness-[1.05] hover:shadow-[inset_0_1px_0_rgb(255_255_255/0.6),inset_0_-1px_0_rgb(120_90_0/0.18),0_0_0_1px_rgb(252_217_19/0.35),0_10px_24px_-8px_rgb(229_182_0/0.9)] " +
  "active:brightness-[0.97]";
const VARIANT: Record<Variant, string> = {
  primary: LIT,
  brand: LIT,
  inverse: "bg-inverse text-on-inverse shadow-xs hover:opacity-90",
  secondary: "border border-line bg-surface text-fg shadow-xs hover:border-line-strong hover:bg-hover",
  ghost: "text-fg-muted hover:bg-hover hover:text-fg",
  danger: "bg-danger-500 text-white font-semibold shadow-xs hover:brightness-110",
};
const SIZE: Record<Size, string> = {
  sm: "h-8 px-3 text-sm gap-1.5 rounded-sm",
  md: "h-9 px-3.5 text-base gap-2 rounded-md",
  lg: "h-11 px-5 text-md gap-2 rounded-md",
};

export const Button = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: Variant;
    size?: Size;
    icon?: IconName;
    iconRight?: IconName;
    loading?: boolean;
  }
>(function Button({ variant = "secondary", size = "md", icon, iconRight, loading, className, children, disabled, ...rest }, ref) {
  const iconSize = size === "sm" ? 15 : 16;
  return (
    <button
      ref={ref}
      type="button"
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cx(
        "relative inline-flex select-none items-center justify-center whitespace-nowrap font-medium",
        "transition-[background-color,border-color,color,box-shadow,filter,transform,opacity] duration-150 ease-out active:translate-y-px",
        "disabled:pointer-events-none disabled:opacity-45 disabled:shadow-none",
        VARIANT[variant],
        SIZE[size],
        className
      )}
      {...rest}
    >
      {loading ? <Spinner size={14} /> : icon ? <Icon name={icon} size={iconSize} /> : null}
      {children}
      {iconRight && !loading ? <Icon name={iconRight} size={iconSize} /> : null}
    </button>
  );
});

export function IconButton({
  icon,
  label,
  className,
  size = 16,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon: IconName; label: string; size?: number }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cx(
        "inline-flex h-8 w-8 items-center justify-center rounded-sm text-fg-subtle transition-colors duration-150 hover:bg-hover hover:text-fg disabled:opacity-40",
        className
      )}
      {...rest}
    >
      <Icon name={icon} size={size} />
    </button>
  );
}

export function Spinner({ size = 16, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={cx("animate-spin", className)} aria-hidden>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.2" strokeWidth="3" fill="none" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" fill="none" />
    </svg>
  );
}

/* ------------------------------------------------------------------ Badge */
export type Tone = "neutral" | "success" | "warning" | "danger" | "info" | "brand" | "dark";
const TONE: Record<Tone, string> = {
  neutral: "bg-sunken text-fg-muted ring-line",
  success: "bg-success-50 text-success-700 ring-success-500/25",
  warning: "bg-warning-50 text-warning-700 ring-warning-500/30",
  danger: "bg-danger-50 text-danger-700 ring-danger-500/25",
  info: "bg-info-50 text-info-700 ring-info-500/25",
  brand: "bg-brand-100 text-fg ring-brand-600/35",
  dark: "bg-inverse text-on-inverse ring-transparent",
};
const DOT: Record<Tone, string> = {
  neutral: "bg-fg-faint",
  success: "bg-success-500",
  warning: "bg-warning-500",
  danger: "bg-danger-500",
  info: "bg-info-500",
  brand: "bg-brand-500",
  dark: "bg-brand-500",
};

/** Status pill. `live` pulses the dot for in-progress states (respects reduced motion). */
export function Badge({
  tone = "neutral",
  dot,
  live,
  children,
  className,
}: {
  tone?: Tone;
  dot?: boolean;
  live?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cx(
        "inline-flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded-full px-2 text-xs font-medium ring-1 ring-inset",
        TONE[tone],
        className
      )}
    >
      {dot || live ? (
        <span className={cx("h-1.5 w-1.5 shrink-0 rounded-full", DOT[tone], live && "animate-pulse-dot text-current")} />
      ) : null}
      {children}
    </span>
  );
}

/* ------------------------------------------------------------------ Surfaces */
export function Card({
  children,
  className,
  padded = true,
  lit,
  hero,
  as: Tag = "section",
}: {
  children: ReactNode;
  className?: string;
  padded?: boolean;
  /** Pointer-following highlight (desktop only). */
  lit?: boolean;
  /** Corner key light for the single most important card in a view. */
  hero?: boolean;
  as?: "section" | "div" | "article";
}) {
  return (
    <Tag
      className={cx(
        "min-w-0 rounded-lg border border-line bg-surface shadow-card",
        lit && "lit",
        hero && "lit-hero",
        padded && "p-5",
        className
      )}
    >
      {children}
    </Tag>
  );
}

export function CardHeader({
  title,
  description,
  actions,
  className,
  eyebrow,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
  eyebrow?: ReactNode;
}) {
  return (
    <div className={cx("flex flex-wrap items-start justify-between gap-x-4 gap-y-2", className)}>
      <div className="min-w-0">
        {eyebrow ? <div className="label-caps mb-1 text-fg-subtle">{eyebrow}</div> : null}
        <h2 className="font-display text-md font-semibold tracking-[-0.015em] text-fg">{title}</h2>
        {description ? <p className="mt-0.5 text-sm text-fg-subtle">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
  eyebrow,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  eyebrow?: ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between lg:mb-8">
      <div className="min-w-0">
        {eyebrow ? <div className="label-caps mb-2 flex items-center gap-2 text-fg-subtle">{eyebrow}</div> : null}
        <h1 className="display text-2xl text-fg sm:text-3xl">{title}</h1>
        {description ? <p className="mt-2 max-w-2xl text-base leading-relaxed text-fg-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

/** Callout for explanations, warnings and errors. */
export function Notice({
  tone = "neutral",
  title,
  children,
  icon,
  action,
  className,
}: {
  tone?: Exclude<Tone, "dark" | "brand"> | "brand";
  title?: ReactNode;
  children?: ReactNode;
  icon?: IconName;
  action?: ReactNode;
  className?: string;
}) {
  const styles: Record<string, string> = {
    neutral: "border-line bg-sunken text-fg-muted",
    info: "border-info-500/25 bg-info-50 text-info-700",
    success: "border-success-500/25 bg-success-50 text-success-700",
    warning: "border-warning-500/30 bg-warning-50 text-warning-700",
    danger: "border-danger-500/25 bg-danger-50 text-danger-700",
    brand: "border-brand-600/35 bg-brand-50 text-fg",
  };
  const defaultIcon: Record<string, IconName> = {
    neutral: "info",
    info: "info",
    success: "checkCircle",
    warning: "alert",
    danger: "xCircle",
    brand: "sparkle",
  };
  return (
    <div
      role={tone === "danger" ? "alert" : undefined}
      className={cx("flex gap-3 rounded-md border px-3.5 py-3 text-base animate-rise", styles[tone], className)}
    >
      <Icon name={icon ?? defaultIcon[tone]} size={17} className="mt-[1.5px]" />
      <div className="min-w-0 flex-1 leading-relaxed">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? <div className={title ? "mt-0.5 opacity-95" : ""}>{children}</div> : null}
      </div>
      {action ? <div className="shrink-0 self-center">{action}</div> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ States */
export function Skeleton({ className }: { className?: string }) {
  return <div className={cx("skeleton", className)} aria-hidden />;
}

export function EmptyState({
  icon = "search",
  title,
  description,
  action,
  compact,
}: {
  icon?: IconName;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div className={cx("flex flex-col items-center text-center", compact ? "px-4 py-9" : "px-6 py-14")}>
      <div className="relative mb-3.5 flex h-11 w-11 items-center justify-center rounded-full border border-line bg-sunken text-fg-subtle">
        <span className="absolute inset-0 rounded-full bg-[radial-gradient(closest-side,rgb(252_217_19/0.22),transparent)]" aria-hidden />
        <Icon name={icon} size={19} className="relative" />
      </div>
      <p className="font-display text-md font-semibold text-fg">{title}</p>
      {description ? <p className="mt-1 max-w-sm text-base text-fg-subtle">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function ErrorState({ message, onRetry, compact }: { message: string; onRetry?: () => void; compact?: boolean }) {
  return (
    <div className={cx("flex flex-col items-center text-center", compact ? "px-4 py-9" : "px-6 py-12")} role="alert">
      <div className="mb-3.5 flex h-11 w-11 items-center justify-center rounded-full bg-danger-50 text-danger-700 ring-1 ring-inset ring-danger-500/25">
        <Icon name="alert" size={19} />
      </div>
      <p className="font-display text-md font-semibold text-fg">Couldn’t load this</p>
      <p className="mt-1 max-w-sm text-base text-fg-subtle">{message}</p>
      {onRetry ? (
        <Button className="mt-4" size="sm" icon="refresh" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ Forms
 * States: rest → hover (stronger hairline) → focus (lit ring) → invalid (aria-invalid) → disabled.
 */
const fieldBase =
  "w-full rounded-md border border-line bg-raised px-3 text-base text-fg shadow-xs transition-[border-color,box-shadow,background-color] duration-150 " +
  "hover:border-line-strong focus:border-brand-600 focus:outline-none focus:ring-[3px] focus:ring-brand-500/25 " +
  "disabled:cursor-not-allowed disabled:bg-sunken disabled:text-fg-faint " +
  "aria-[invalid=true]:border-danger-500 aria-[invalid=true]:focus:ring-danger-500/20";

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...rest }, ref) {
  return <input ref={ref} className={cx(fieldBase, "h-9", className)} {...rest} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea(
  { className, ...rest },
  ref
) {
  return <textarea ref={ref} className={cx(fieldBase, "py-2 leading-relaxed", className)} {...rest} />;
});

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative">
      <select className={cx(fieldBase, "h-9 appearance-none pr-8", className)} {...rest}>
        {children}
      </select>
      <Icon name="chevronDown" size={15} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-fg-subtle" />
    </div>
  );
}

export function Field({
  label,
  hint,
  error,
  htmlFor,
  children,
  aside,
  className,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  htmlFor?: string;
  children: ReactNode;
  aside?: ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <label htmlFor={htmlFor} className="text-sm font-medium text-fg">
          {label}
        </label>
        {aside ? <span className="num text-2xs text-fg-subtle">{aside}</span> : null}
      </div>
      {children}
      {error ? (
        <p className="mt-1.5 flex items-center gap-1 text-sm text-danger-700">
          <Icon name="alert" size={13} />
          {error}
        </p>
      ) : hint ? (
        <p className="mt-1.5 text-sm text-fg-subtle">{hint}</p>
      ) : null}
    </div>
  );
}

/** Character counter that warms up as the limit approaches. */
export function Counter({ value, max }: { value: number; max: number }) {
  const ratio = value / max;
  return (
    <span className={cx("num", ratio >= 1 ? "text-danger-700" : ratio >= 0.85 ? "text-warning-700" : "text-fg-subtle")}>
      {value}/{max}
    </span>
  );
}

export function SearchInput({
  value,
  onChange,
  placeholder = "Search…",
  className,
  ...rest
}: Omit<InputHTMLAttributes<HTMLInputElement>, "onChange"> & { value: string; onChange: (v: string) => void }) {
  return (
    <div className={cx("relative", className)}>
      <Icon name="search" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fg-subtle" />
      <Input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="pl-9"
        {...rest}
      />
    </div>
  );
}

export function Checkbox({
  checked,
  indeterminate,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  indeterminate?: boolean;
  onChange: () => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <input
      type="checkbox"
      aria-label={label}
      checked={checked}
      disabled={disabled}
      ref={(el) => {
        if (el) el.indeterminate = Boolean(indeterminate);
      }}
      onChange={onChange}
      className="h-4 w-4 cursor-pointer rounded-[4px] border-line-strong accent-[#e6b800] disabled:cursor-not-allowed"
    />
  );
}

/** Segmented control (range pickers, in-card tabs). The active pill slides between options. */
export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  label,
  size = "md",
  mono,
  className,
}: {
  options: Array<{ value: T; label: string }>;
  value: T;
  onChange: (v: T) => void;
  label: string;
  size?: "sm" | "md";
  /** Mono labels for numeric options (7D, 30D …). */
  mono?: boolean;
  className?: string;
}) {
  const id = useId();
  return (
    <div role="radiogroup" aria-label={label} className={cx("inline-flex rounded-md border border-line bg-sunken p-0.5", className)}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={String(o.value)}
            role="radio"
            aria-checked={active}
            type="button"
            onClick={() => onChange(o.value)}
            className={cx(
              "relative flex-1 whitespace-nowrap rounded-sm font-medium transition-colors duration-150",
              size === "sm" ? "px-2.5 py-1 text-sm" : "px-3 py-1.5 text-sm",
              mono && "num",
              active ? "text-fg" : "text-fg-subtle hover:text-fg"
            )}
          >
            {active ? (
              <motion.span
                layoutId={`seg-${id}`}
                transition={SPRING.indicator}
                className="absolute inset-0 rounded-sm bg-raised shadow-xs ring-1 ring-line"
                aria-hidden
              />
            ) : null}
            <span className="relative">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Underlined page-level tabs; the indicator is a lit bar that slides. */
export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: Array<{ value: T; label: string; count?: number }>;
  value: T;
  onChange: (v: T) => void;
}) {
  const id = useId();
  return (
    <div role="tablist" className="mb-5 flex gap-1 overflow-x-auto border-b border-line scrollbar-thin">
      {tabs.map((t) => {
        const active = t.value === value;
        return (
          <button
            key={t.value}
            role="tab"
            aria-selected={active}
            type="button"
            onClick={() => onChange(t.value)}
            className={cx(
              "relative flex items-center gap-2 whitespace-nowrap px-3 pb-2.5 pt-1 text-base font-medium transition-colors",
              active ? "text-fg" : "text-fg-subtle hover:text-fg"
            )}
          >
            {t.label}
            {t.count != null ? (
              <span className={cx("num rounded-full px-1.5 text-2xs", active ? "bg-inverse text-on-inverse" : "bg-sunken text-fg-muted")}>
                {t.count}
              </span>
            ) : null}
            {active ? (
              <motion.span
                layoutId={`tab-${id}`}
                transition={SPRING.indicator}
                className="absolute inset-x-2 -bottom-px h-[2px] rounded-full bg-brand-500 shadow-[0_0_10px_rgb(252_217_19/0.7)]"
                aria-hidden
              />
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ Data display */

/** Horizontal meter. `lit` uses the brand light; otherwise strong neutral. */
export function Meter({ value, max, lit, label }: { value: number; max: number; lit?: boolean; label?: string }) {
  const pct = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-sunken ring-1 ring-inset ring-line-soft" role={label ? "img" : undefined} aria-label={label}>
      <motion.div
        className={cx(
          "h-full rounded-full",
          lit ? "bg-[linear-gradient(90deg,#f6c900,#ffe24d)] shadow-[0_0_8px_rgb(252_217_19/0.6)]" : "bg-inverse"
        )}
        initial={{ width: 0 }}
        animate={{ width: `${pct}%` }}
        transition={{ duration: 0.6, ease: [0.2, 0.8, 0.2, 1] }}
      />
    </div>
  );
}

/** One figure with a label, for stat strips (hairline-separated, not boxed). */
export function Stat({
  label,
  value,
  hint,
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx("min-w-0", className)}>
      <div className="label-caps text-fg-subtle">{label}</div>
      <div className="figure mt-2 truncate text-2xl leading-none text-fg sm:text-[26px]">{value}</div>
      {hint ? <div className="mt-2 truncate text-sm text-fg-subtle">{hint}</div> : null}
    </div>
  );
}

/* ------------------------------------------------------------------ Misc */
export function Avatar({ name, email, size = 32 }: { name?: string | null; email?: string; size?: number }) {
  const seed = (email || name || "?").split("").reduce((a, c) => a + c.charCodeAt(0), 0);
  const palettes = [
    "bg-sunken text-fg-muted",
    "bg-brand-100 text-fg",
    "bg-info-50 text-info-700",
    "bg-success-50 text-success-700",
    "bg-warning-50 text-warning-700",
  ];
  return (
    <span
      className={cx(
        "inline-flex shrink-0 items-center justify-center rounded-full font-semibold ring-1 ring-inset ring-line",
        palettes[seed % palettes.length]
      )}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}
      aria-hidden
    >
      {initials(name, email)}
    </span>
  );
}

export function KeyValue({ items, className }: { items: Array<{ label: ReactNode; value: ReactNode }>; className?: string }) {
  return (
    <dl className={cx("divide-y divide-line-soft", className)}>
      {items.map((it, i) => (
        <div key={i} className="flex items-start justify-between gap-4 py-2.5 text-base">
          <dt className="shrink-0 text-fg-subtle">{it.label}</dt>
          <dd className="min-w-0 text-right font-medium text-fg">{it.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="num inline-flex h-5 min-w-5 items-center justify-center rounded-[4px] border border-line bg-raised px-1 text-2xs font-medium text-fg-subtle shadow-xs">
      {children}
    </kbd>
  );
}

export function Mono({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <code className={cx("rounded-[4px] bg-sunken px-1.5 py-0.5 font-mono text-xs text-fg-muted ring-1 ring-inset ring-line-soft", className)}>
      {children}
    </code>
  );
}
