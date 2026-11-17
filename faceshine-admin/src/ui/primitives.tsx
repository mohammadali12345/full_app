import {
  forwardRef,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import { Icon, type IconName } from "./Icon";
import { initials } from "./format";

import { cx } from "./cx";

/* ------------------------------------------------------------------ Button */
type Variant = "primary" | "secondary" | "ghost" | "danger" | "brand";
type Size = "sm" | "md";
const VARIANT: Record<Variant, string> = {
  primary: "bg-ink-900 text-white hover:bg-ink-800 active:bg-ink-950 shadow-xs disabled:bg-ink-300",
  brand: "bg-brand-500 text-ink-950 hover:bg-brand-400 active:bg-brand-600 shadow-xs disabled:bg-ink-150 disabled:text-ink-400",
  secondary:
    "bg-surface text-ink-800 border border-ink-200 hover:bg-ink-50 hover:border-ink-300 active:bg-ink-100 shadow-xs disabled:text-ink-400",
  ghost: "text-ink-700 hover:bg-ink-100 active:bg-ink-150 disabled:text-ink-400",
  danger: "bg-danger-500 text-white hover:bg-danger-700 shadow-xs disabled:bg-ink-300",
};
const SIZE: Record<Size, string> = {
  sm: "h-8 px-3 text-[13px] gap-1.5 rounded-sm",
  md: "h-9 px-3.5 text-[13.5px] gap-2 rounded-sm",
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
  return (
    <button
      ref={ref}
      type="button"
      disabled={disabled || loading}
      className={cx(
        "inline-flex items-center justify-center whitespace-nowrap font-medium transition-colors duration-150 select-none",
        VARIANT[variant],
        SIZE[size],
        className
      )}
      {...rest}
    >
      {loading ? <Spinner size={14} /> : icon ? <Icon name={icon} size={size === "sm" ? 15 : 16} /> : null}
      {children}
      {iconRight && !loading ? <Icon name={iconRight} size={size === "sm" ? 15 : 16} /> : null}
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
        "inline-flex h-8 w-8 items-center justify-center rounded-sm text-ink-500 transition-colors hover:bg-ink-100 hover:text-ink-900 disabled:opacity-40",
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
  neutral: "bg-ink-100 text-ink-700 ring-ink-200",
  success: "bg-success-50 text-success-700 ring-success-500/20",
  warning: "bg-warning-50 text-warning-700 ring-warning-500/25",
  danger: "bg-danger-50 text-danger-700 ring-danger-500/20",
  info: "bg-info-50 text-info-700 ring-info-500/20",
  brand: "bg-brand-100 text-ink-900 ring-brand-600/30",
  dark: "bg-ink-900 text-white ring-ink-900",
};
const DOT: Record<Tone, string> = {
  neutral: "bg-ink-400",
  success: "bg-success-500",
  warning: "bg-warning-500",
  danger: "bg-danger-500",
  info: "bg-info-500",
  brand: "bg-brand-600",
  dark: "bg-brand-500",
};

export function Badge({ tone = "neutral", dot, children, className }: { tone?: Tone; dot?: boolean; children: ReactNode; className?: string }) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[12px] font-medium ring-1 ring-inset",
        TONE[tone],
        className
      )}
    >
      {dot ? <span className={cx("h-1.5 w-1.5 rounded-full", DOT[tone])} /> : null}
      {children}
    </span>
  );
}

/* ------------------------------------------------------------------ Surfaces */
export function Card({ children, className, padded = true }: { children: ReactNode; className?: string; padded?: boolean }) {
  return (
    <section className={cx("rounded-lg border border-ink-200/80 bg-surface shadow-card", padded && "p-5", className)}>
      {children}
    </section>
  );
}

export function CardHeader({
  title,
  description,
  actions,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx("flex flex-wrap items-start justify-between gap-x-4 gap-y-2", className)}>
      <div className="min-w-0">
        <h2 className="text-[14.5px] font-semibold tracking-[-0.01em] text-ink-900">{title}</h2>
        {description ? <p className="mt-0.5 text-[13px] text-ink-500">{description}</p> : null}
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
    <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow ? <div className="mb-1.5 text-[12px] font-medium text-ink-500">{eyebrow}</div> : null}
        <h1 className="text-[22px] font-semibold leading-tight tracking-[-0.02em] text-ink-950 sm:text-[24px]">{title}</h1>
        {description ? <p className="mt-1.5 max-w-3xl text-[13.5px] leading-relaxed text-ink-500">{description}</p> : null}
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
    neutral: "border-ink-200 bg-ink-50 text-ink-700",
    info: "border-info-500/20 bg-info-50 text-info-700",
    success: "border-success-500/20 bg-success-50 text-success-700",
    warning: "border-warning-500/25 bg-warning-50 text-warning-700",
    danger: "border-danger-500/20 bg-danger-50 text-danger-700",
    brand: "border-brand-600/30 bg-brand-50 text-ink-800",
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
    <div role={tone === "danger" ? "alert" : undefined} className={cx("flex gap-3 rounded-md border px-3.5 py-3 text-[13px]", styles[tone], className)}>
      <Icon name={icon ?? defaultIcon[tone]} size={17} className="mt-[1px]" />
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
    <div className={cx("flex flex-col items-center text-center", compact ? "px-4 py-8" : "px-6 py-14")}>
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-ink-100 text-ink-500">
        <Icon name={icon} size={19} />
      </div>
      <p className="text-[14px] font-semibold text-ink-900">{title}</p>
      {description ? <p className="mt-1 max-w-sm text-[13px] text-ink-500">{description}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function ErrorState({ message, onRetry, compact }: { message: string; onRetry?: () => void; compact?: boolean }) {
  return (
    <div className={cx("flex flex-col items-center text-center", compact ? "px-4 py-8" : "px-6 py-12")} role="alert">
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-danger-50 text-danger-700">
        <Icon name="alert" size={19} />
      </div>
      <p className="text-[14px] font-semibold text-ink-900">Couldn’t load this</p>
      <p className="mt-1 max-w-sm text-[13px] text-ink-500">{message}</p>
      {onRetry ? (
        <Button className="mt-4" size="sm" icon="refresh" onClick={onRetry}>
          Try again
        </Button>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ Forms */
const fieldBase =
  "w-full rounded-sm border border-ink-200 bg-surface px-3 text-[13.5px] text-ink-900 shadow-xs transition-colors " +
  "hover:border-ink-300 focus:border-ink-900 focus:outline-none focus:ring-[3px] focus:ring-ink-900/10 " +
  "disabled:bg-ink-50 disabled:text-ink-400 aria-[invalid=true]:border-danger-500";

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
      <Icon name="chevronDown" size={15} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-400" />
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
        <label htmlFor={htmlFor} className="text-[13px] font-medium text-ink-800">
          {label}
        </label>
        {aside ? <span className="text-[12px] text-ink-400 tabular">{aside}</span> : null}
      </div>
      {children}
      {error ? (
        <p className="mt-1.5 text-[12.5px] text-danger-700">{error}</p>
      ) : hint ? (
        <p className="mt-1.5 text-[12.5px] text-ink-500">{hint}</p>
      ) : null}
    </div>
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
      <Icon name="search" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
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
      className="h-4 w-4 cursor-pointer rounded-[4px] border-ink-300 accent-ink-900 disabled:cursor-not-allowed"
    />
  );
}

/** Segmented control (range pickers, tabs within a card). */
export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  label,
  size = "md",
}: {
  options: Array<{ value: T; label: string }>;
  value: T;
  onChange: (v: T) => void;
  label: string;
  size?: "sm" | "md";
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-sm border border-ink-200 bg-ink-50 p-0.5">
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
              "rounded-[6px] font-medium transition-all duration-150",
              size === "sm" ? "px-2.5 py-1 text-[12.5px]" : "px-3 py-1.5 text-[13px]",
              active ? "bg-surface text-ink-900 shadow-xs ring-1 ring-ink-200" : "text-ink-500 hover:text-ink-800"
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Underlined page-level tabs. */
export function Tabs<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: Array<{ value: T; label: string; count?: number }>;
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div role="tablist" className="mb-5 flex gap-1 overflow-x-auto border-b border-ink-200 scrollbar-thin">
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
              "relative -mb-px flex items-center gap-2 whitespace-nowrap border-b-2 px-3 pb-2.5 pt-1 text-[13.5px] font-medium transition-colors",
              active ? "border-ink-900 text-ink-900" : "border-transparent text-ink-500 hover:text-ink-800"
            )}
          >
            {t.label}
            {t.count != null ? (
              <span className={cx("rounded-full px-1.5 text-[11.5px] tabular", active ? "bg-ink-900 text-white" : "bg-ink-100 text-ink-600")}>
                {t.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ Misc */
export function Avatar({ name, email, size = 32 }: { name?: string | null; email?: string; size?: number }) {
  const seed = (email || name || "?").split("").reduce((a, c) => a + c.charCodeAt(0), 0);
  const palettes = [
    "bg-ink-100 text-ink-700",
    "bg-brand-100 text-ink-800",
    "bg-info-50 text-info-700",
    "bg-success-50 text-success-700",
    "bg-warning-50 text-warning-700",
  ];
  return (
    <span
      className={cx("inline-flex shrink-0 items-center justify-center rounded-full font-semibold ring-1 ring-inset ring-black/5", palettes[seed % palettes.length])}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}
      aria-hidden
    >
      {initials(name, email)}
    </span>
  );
}

export function KeyValue({ items, className }: { items: Array<{ label: ReactNode; value: ReactNode }>; className?: string }) {
  return (
    <dl className={cx("divide-y divide-ink-150", className)}>
      {items.map((it, i) => (
        <div key={i} className="flex items-start justify-between gap-4 py-2.5 text-[13px]">
          <dt className="shrink-0 text-ink-500">{it.label}</dt>
          <dd className="min-w-0 text-right font-medium text-ink-900">{it.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded-[4px] border border-ink-200 bg-surface px-1 font-sans text-[11px] font-medium text-ink-500 shadow-xs">
      {children}
    </kbd>
  );
}

export function Mono({ children, className }: { children: ReactNode; className?: string }) {
  return <code className={cx("rounded-[4px] bg-ink-100 px-1.5 py-0.5 font-mono text-[12px] text-ink-700", className)}>{children}</code>;
}
