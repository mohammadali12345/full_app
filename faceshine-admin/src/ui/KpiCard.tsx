import type { ReactNode } from "react";
import { Icon, type IconName } from "./Icon";
import { Skeleton } from "./primitives";
import { cx } from "./cx";
import { Sparkline } from "./charts";

/** Period-over-period change chip. `change` is a real comparison computed by the caller. */
export function ChangeChip({ change, invert }: { change: number; invert?: boolean }) {
  const good = invert ? change < 0 : change > 0;
  return (
    <span
      className={cx(
        "num inline-flex h-5 items-center gap-0.5 rounded-[5px] px-1.5 text-2xs font-semibold",
        change === 0 ? "bg-sunken text-fg-muted" : good ? "bg-success-50 text-success-700" : "bg-danger-50 text-danger-700"
      )}
    >
      {change !== 0 ? <Icon name={change > 0 ? "arrowUp" : "arrowDown"} size={11} strokeWidth={2.4} /> : null}
      {Math.abs(change).toFixed(change !== 0 && Math.abs(change) < 10 ? 1 : 0)}%
    </span>
  );
}

/**
 * Metric tile. Lit surface (pointer highlight); `hero` adds the corner key light for the single
 * most important figure of a view. Nothing here invents trends: `change` null hides the chip.
 */
export function KpiCard({
  label,
  value,
  icon,
  change,
  changeLabel = "vs previous period",
  invertChange,
  footnote,
  spark,
  sparkColor,
  loading,
  onClick,
  hero,
}: {
  label: string;
  value: ReactNode;
  icon?: IconName;
  change?: number | null;
  changeLabel?: string;
  /** For metrics where down is good. */
  invertChange?: boolean;
  footnote?: ReactNode;
  spark?: number[];
  sparkColor?: string;
  loading?: boolean;
  onClick?: () => void;
  hero?: boolean;
}) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={cx(
        "lit group flex h-full w-full min-w-0 flex-col rounded-lg border border-line bg-surface p-4 text-left shadow-card sm:p-[18px]",
        "transition-[transform,box-shadow,border-color] duration-200 ease-out",
        hero && "lit-hero",
        onClick && "hover:-translate-y-0.5 hover:border-line-strong hover:shadow-lift focus-visible:-translate-y-0.5"
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2 text-sm font-medium text-fg-muted">
          {icon ? (
            <span
              className={cx(
                "flex h-6 w-6 shrink-0 items-center justify-center rounded-[7px] ring-1 ring-inset",
                hero ? "bg-brand-500 text-on-brand ring-brand-600/40 shadow-[0_0_14px_rgb(252_217_19/0.45)]" : "bg-sunken text-fg-muted ring-line"
              )}
            >
              <Icon name={icon} size={13} />
            </span>
          ) : null}
          <span className="truncate">{label}</span>
        </span>
        {onClick ? (
          <Icon name="arrowRight" size={14} className="shrink-0 -translate-x-1 text-fg-faint opacity-0 transition-all duration-200 group-hover:translate-x-0 group-hover:text-fg group-hover:opacity-100" />
        ) : null}
      </div>
      {loading ? (
        <>
          <Skeleton className="mt-4 h-8 w-28" />
          <Skeleton className="mt-3 h-3 w-36" />
        </>
      ) : (
        <>
          <div className="mt-3 flex items-end justify-between gap-3">
            <div className={cx("figure truncate leading-none text-fg", hero ? "text-[30px] sm:text-[34px]" : "text-[26px] sm:text-[28px]")}>{value}</div>
            {spark && spark.length > 1 ? (
              <div className="hidden w-[84px] shrink-0 min-[400px]:block sm:w-24">
                <Sparkline data={spark} color={sparkColor} height={32} glow={hero} />
              </div>
            ) : null}
          </div>
          <div className="mt-3 flex min-h-5 flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            {change != null ? <ChangeChip change={change} invert={invertChange} /> : null}
            {change != null ? <span className="text-fg-subtle">{changeLabel}</span> : null}
            {footnote ? <span className="text-fg-subtle">{footnote}</span> : null}
          </div>
        </>
      )}
    </Tag>
  );
}
