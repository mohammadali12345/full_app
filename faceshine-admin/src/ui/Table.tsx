import type { ReactNode, ThHTMLAttributes, TdHTMLAttributes } from "react";
import { Icon } from "./Icon";
import { Button, Skeleton } from "./primitives";
import { cx } from "./cx";
import { fmtNumber } from "./format";

import type { SortDir } from "./sort";
export type { SortDir } from "./sort";

export function TableFrame({ children, toolbar, footer, className }: { children: ReactNode; toolbar?: ReactNode; footer?: ReactNode; className?: string }) {
  return (
    <div className={cx("min-w-0 overflow-hidden rounded-lg border border-ink-200/80 bg-surface shadow-card", className)}>
      {toolbar ? <div className="flex flex-wrap items-center gap-2 border-b border-ink-150 px-4 py-3">{toolbar}</div> : null}
      <div className="overflow-x-auto scrollbar-thin">
        <table className="w-full border-collapse text-left text-[13.5px]">{children}</table>
      </div>
      {footer ? <div className="border-t border-ink-150 px-4 py-2.5">{footer}</div> : null}
    </div>
  );
}

export function THead({ children }: { children: ReactNode }) {
  return (
    <thead className="sticky top-0 z-[1] bg-ink-50/95 backdrop-blur">
      <tr className="border-b border-ink-150">{children}</tr>
    </thead>
  );
}

export function Th({
  children,
  align = "left",
  sort,
  onSort,
  className,
  ...rest
}: ThHTMLAttributes<HTMLTableCellElement> & {
  align?: "left" | "right" | "center";
  /** Current direction when this column is the active sort, null when sortable but inactive. */
  sort?: SortDir | null;
  onSort?: () => void;
}) {
  const alignCls = align === "right" ? "text-right" : align === "center" ? "text-center" : "text-left";
  const content = onSort ? (
    <button
      type="button"
      onClick={onSort}
      className={cx(
        "group inline-flex items-center gap-1 rounded-[4px] hover:text-ink-900",
        align === "right" && "flex-row-reverse",
        sort ? "text-ink-900" : ""
      )}
    >
      {children}
      <Icon
        name={sort === "asc" ? "arrowUp" : sort === "desc" ? "arrowDown" : "sort"}
        size={13}
        className={sort ? "text-ink-900" : "text-ink-300 group-hover:text-ink-500"}
      />
    </button>
  ) : (
    children
  );
  return (
    <th
      scope="col"
      aria-sort={sort === "asc" ? "ascending" : sort === "desc" ? "descending" : undefined}
      className={cx("whitespace-nowrap px-4 py-2.5 text-[12px] font-medium text-ink-500", alignCls, className)}
      {...rest}
    >
      {content}
    </th>
  );
}

export function Tr({ children, onClick, selected, className }: { children: ReactNode; onClick?: () => void; selected?: boolean; className?: string }) {
  return (
    <tr
      onClick={onClick}
      className={cx(
        "border-b border-ink-100 transition-colors last:border-b-0",
        onClick && "cursor-pointer",
        selected ? "bg-brand-50/70" : "hover:bg-ink-50/80",
        className
      )}
    >
      {children}
    </tr>
  );
}

export function Td({ children, align = "left", className, ...rest }: TdHTMLAttributes<HTMLTableCellElement> & { align?: "left" | "right" | "center" }) {
  return (
    <td
      className={cx(
        "px-4 py-3 align-middle text-ink-800",
        align === "right" && "text-right tabular",
        align === "center" && "text-center",
        className
      )}
      {...rest}
    >
      {children}
    </td>
  );
}

export function SkeletonRows({ rows = 6, cols }: { rows?: number; cols: number }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, r) => (
        <tr key={r} className="border-b border-ink-100">
          {Array.from({ length: cols }).map((__, c) => (
            <td key={c} className="px-4 py-3.5">
              <Skeleton className={cx("h-3.5", c === 0 ? "w-40" : "w-16")} />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

export function TableMessage({ cols, children }: { cols: number; children: ReactNode }) {
  return (
    <tr>
      <td colSpan={cols}>{children}</td>
    </tr>
  );
}

export function Pagination({
  page,
  pageSize,
  total,
  onPage,
  label = "results",
}: {
  page: number;
  pageSize: number;
  total: number;
  onPage: (p: number) => void;
  label?: string;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-[13px] text-ink-500">
      <span className="tabular">
        {total === 0 ? `No ${label}` : (
          <>
            <span className="font-medium text-ink-800">{fmtNumber(from)}–{fmtNumber(to)}</span> of {fmtNumber(total)} {label}
          </>
        )}
      </span>
      <div className="flex items-center gap-2">
        <span className="tabular hidden sm:inline">
          Page {page} of {pages}
        </span>
        <Button size="sm" icon="chevronLeft" onClick={() => onPage(page - 1)} disabled={page <= 1} aria-label="Previous page">
          <span className="hidden sm:inline">Prev</span>
        </Button>
        <Button size="sm" iconRight="chevronRight" onClick={() => onPage(page + 1)} disabled={page >= pages} aria-label="Next page">
          <span className="hidden sm:inline">Next</span>
        </Button>
      </div>
    </div>
  );
}

