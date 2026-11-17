import type { ReactNode } from "react";
import { Icon, type IconName } from "./Icon";
import { Skeleton } from "./primitives";
import { cx } from "./cx";
import { Sparkline } from "./charts";

/**
 * Metric tile. `change` is a real period-over-period comparison computed by the caller (null hides it);
 * nothing here invents trends.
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
}) {
  const good = change == null ? null : invertChange ? change < 0 : change > 0;
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={cx(
        "group flex min-w-0 flex-col rounded-lg border border-ink-200/80 bg-surface p-4 text-left shadow-card transition-all",
        onClick && "hover:-translate-y-px hover:border-ink-300 hover:shadow-pop"
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-[12.5px] font-medium text-ink-500">
          {icon ? (
            <span className="flex h-6 w-6 items-center justify-center rounded-[6px] bg-ink-100 text-ink-700">
              <Icon name={icon} size={14} />
            </span>
          ) : null}
          {label}
        </span>
        {onClick ? <Icon name="arrowRight" size={14} className="text-ink-300 transition-colors group-hover:text-ink-700" /> : null}
      </div>
      {loading ? (
        <>
          <Skeleton className="mt-3 h-7 w-24" />
          <Skeleton className="mt-3 h-3 w-32" />
        </>
      ) : (
        <>
          <div className="mt-2.5 flex items-end justify-between gap-3">
            <div className="text-[26px] font-semibold leading-none tracking-[-0.025em] text-ink-950 tabular">{value}</div>
            {spark && spark.length > 1 ? (
              <div className="w-20 shrink-0 sm:w-24">
                <Sparkline data={spark} color={sparkColor} height={30} />
              </div>
            ) : null}
          </div>
          <div className="mt-2.5 flex min-h-[18px] flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px]">
            {change != null ? (
              <span
                className={cx(
                  "inline-flex items-center gap-0.5 rounded-[4px] px-1 font-medium tabular",
                  good ? "bg-success-50 text-success-700" : change === 0 ? "bg-ink-100 text-ink-600" : "bg-danger-50 text-danger-700"
                )}
              >
                {change !== 0 ? <Icon name={change > 0 ? "arrowUp" : "arrowDown"} size={11} strokeWidth={2.25} /> : null}
                {Math.abs(change).toFixed(change !== 0 && Math.abs(change) < 10 ? 1 : 0)}%
              </span>
            ) : null}
            {change != null ? <span className="text-ink-400">{changeLabel}</span> : null}
            {footnote ? <span className="text-ink-500">{footnote}</span> : null}
          </div>
        </>
      )}
    </Tag>
  );
}
