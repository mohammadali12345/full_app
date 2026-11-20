import type { KeyboardEvent, ReactNode, ThHTMLAttributes, TdHTMLAttributes } from "react";
import { Icon } from "./Icon";
import { Button, Skeleton } from "./primitives";
import { cx } from "./cx";
import { fmtNumber } from "./format";

import type { SortDir } from "./sort";
export type { SortDir } from "./sort";

/**
 * Data table frame ("Formula" discipline: hairlines, mono figures, dense rows).
 *
 * Responsive contract: pass `mobile` (usually <MobileList>) and the table is shown from md up while
 * phones get the card list instead. Tables never scroll sideways on phones when `mobile` is given.
 */
export function TableFrame({
  children,
  toolbar,
  footer,
  className,
  mobile,
}: {
  children: ReactNode;
  toolbar?: ReactNode;
  footer?: ReactNode;
  className?: string;
  mobile?: ReactNode;
}) {
  return (
    <div className={cx("min-w-0 overflow-hidden rounded-lg border border-line bg-surface shadow-card", className)}>
      {toolbar ? <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-3 sm:px-4">{toolbar}</div> : null}
      <div className={cx("overflow-x-auto scrollbar-thin", mobile != null && "hidden md:block")}>
        <table className="w-full border-collapse text-left text-base">{children}</table>
      </div>
      {mobile != null ? <div className="md:hidden">{mobile}</div> : null}
      {footer ? <div className="border-t border-line px-3 py-2.5 sm:px-4">{footer}</div> : null}
    </div>
  );
}

export function THead({ children }: { children: ReactNode }) {
  return (
    <thead className="sticky top-0 z-[1] bg-sunken/95 backdrop-blur">
      <tr className="border-b border-line">{children}</tr>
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
        "group inline-flex items-center gap-1 rounded-[4px] uppercase hover:text-fg",
        align === "right" && "flex-row-reverse",
        sort ? "text-fg" : ""
      )}
    >
      {children}
      <Icon
        name={sort === "asc" ? "arrowUp" : sort === "desc" ? "arrowDown" : "sort"}
        size={12}
        className={sort ? "text-accent" : "text-fg-faint group-hover:text-fg-subtle"}
      />
    </button>
  ) : (
    children
  );
  return (
    <th
      scope="col"
      aria-sort={sort === "asc" ? "ascending" : sort === "desc" ? "descending" : undefined}
      className={cx("label-caps h-9 whitespace-nowrap px-4 font-medium text-fg-subtle", alignCls, className)}
      {...rest}
    >
      {content}
    </th>
  );
}

/** Row. Clickable rows are focusable and open with Enter or Space, not only the mouse. */
export function Tr({ children, onClick, selected, className, label }: { children: ReactNode; onClick?: () => void; selected?: boolean; className?: string; label?: string }) {
  const onKey = onClick
    ? (e: KeyboardEvent<HTMLTableRowElement>) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onClick();
        }
      }
    : undefined;
  return (
    <tr
      onClick={onClick}
      onKeyDown={onKey}
      tabIndex={onClick ? 0 : undefined}
      aria-label={label}
      className={cx(
        "group/row border-b border-line-soft transition-colors duration-100 last:border-b-0",
        onClick && "cursor-pointer focus-visible:bg-hover focus-visible:outline-none focus-visible:[box-shadow:inset_3px_0_0_var(--color-brand-500)]",
        selected ? "bg-selected" : "hover:bg-hover",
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
        "h-11 px-4 py-2 align-middle text-fg-muted",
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
        <tr key={r} className="border-b border-line-soft">
          {Array.from({ length: cols }).map((__, c) => (
            <td key={c} className="h-11 px-4">
              <Skeleton className={cx("h-3", c === 0 ? "w-36" : "w-14")} />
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

/* ------------------------------------------------------------------ phone layout */

/** Card list used instead of the table on phones. */
export function MobileList({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <ul className="divide-y divide-line-soft" aria-label={label}>
      {children}
    </ul>
  );
}

/**
 * One record on a phone: a primary line (title + figure), a secondary line, and a meta row.
 * Tappable when `onClick` is given (min 44px target).
 */
export function MobileRow({
  title,
  figure,
  subtitle,
  meta,
  onClick,
  leading,
}: {
  title: ReactNode;
  figure?: ReactNode;
  subtitle?: ReactNode;
  meta?: ReactNode;
  onClick?: () => void;
  leading?: ReactNode;
}) {
  const body = (
    <div className="flex min-w-0 flex-1 gap-3">
      {leading ? <div className="shrink-0 pt-0.5">{leading}</div> : null}
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-3">
          <div className="min-w-0 truncate font-medium text-fg">{title}</div>
          {figure != null ? <div className="num shrink-0 font-medium text-fg">{figure}</div> : null}
        </div>
        {subtitle ? <div className="mt-0.5 truncate text-sm text-fg-subtle">{subtitle}</div> : null}
        {meta ? <div className="mt-2 flex flex-wrap items-center gap-1.5">{meta}</div> : null}
      </div>
      {onClick ? <Icon name="chevronRight" size={16} className="mt-0.5 shrink-0 text-fg-faint" /> : null}
    </div>
  );
  return (
    <li>
      {onClick ? (
        <button type="button" onClick={onClick} className="flex w-full px-4 py-3.5 text-left text-base transition-colors active:bg-hover">
          {body}
        </button>
      ) : (
        <div className="flex px-4 py-3.5 text-base">{body}</div>
      )}
    </li>
  );
}

export function MobileSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <ul className="divide-y divide-line-soft" aria-hidden>
      {Array.from({ length: rows }).map((_, i) => (
        <li key={i} className="space-y-2 px-4 py-4">
          <div className="flex justify-between">
            <Skeleton className="h-3.5 w-28" />
            <Skeleton className="h-3.5 w-16" />
          </div>
          <Skeleton className="h-3 w-44" />
        </li>
      ))}
    </ul>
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
    <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-fg-subtle">
      <span className="num">
        {total === 0 ? (
          `No ${label}`
        ) : (
          <>
            <span className="font-medium text-fg">
              {fmtNumber(from)}–{fmtNumber(to)}
            </span>{" "}
            of {fmtNumber(total)} <span className="font-sans">{label}</span>
          </>
        )}
      </span>
      <div className="flex items-center gap-2">
        <span className="num hidden sm:inline">
          {page} / {pages}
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
