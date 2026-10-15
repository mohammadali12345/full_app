import type { ReactNode } from "react";

type DataTableScrollProps = {
  children: ReactNode;
  hint?: boolean;
};

/** Horizontal scroll container for wide tables (keeps page from overflowing). */
export default function DataTableScroll({ children, hint = true }: DataTableScrollProps) {
  return (
    <div className="overflow-x-auto">
      {hint ? (
        <p className="lg:hidden text-xs text-gray-500 px-4 py-2 border-b border-gray-100 bg-gray-50/80">
          Swipe horizontally to see all columns
        </p>
      ) : null}
      {children}
    </div>
  );
}
