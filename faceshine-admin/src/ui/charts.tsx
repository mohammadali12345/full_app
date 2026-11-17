import type { ReactNode } from "react";
import { Area, AreaChart, ResponsiveContainer } from "recharts";

import { CHART } from "./chartTheme";

/** Tooltip body used by every chart. */
export function ChartTooltip({
  active,
  label,
  rows,
}: {
  active?: boolean;
  label?: ReactNode;
  rows: Array<{ name: string; value: ReactNode; color: string }>;
}) {
  if (!active) return null;
  return (
    <div className="min-w-[160px] rounded-md border border-ink-200 bg-surface px-3 py-2.5 text-[12.5px] shadow-pop">
      {label ? <div className="mb-1.5 font-medium text-ink-900">{label}</div> : null}
      {rows.map((r) => (
        <div key={r.name} className="flex items-center justify-between gap-4 py-0.5">
          <span className="flex items-center gap-2 text-ink-500">
            <span className="h-2 w-2 rounded-full" style={{ background: r.color }} />
            {r.name}
          </span>
          <span className="font-medium tabular text-ink-900">{r.value}</span>
        </div>
      ))}
    </div>
  );
}

export function Sparkline({ data, color = CHART.primary, height = 36 }: { data: number[]; color?: string; height?: number }) {
  const points = data.map((y, i) => ({ i, y }));
  const id = `sp-${color.replace("#", "")}`;
  if (points.length < 2) return <div style={{ height }} />;
  return (
    <div style={{ height }} aria-hidden>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={points} margin={{ top: 2, right: 0, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.16} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <Area type="monotone" dataKey="y" stroke={color} strokeWidth={1.5} fill={`url(#${id})`} isAnimationActive={false} dot={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function Legend({ items }: { items: Array<{ label: string; color: string; dashed?: boolean }> }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-ink-500">
      {items.map((i) => (
        <span key={i.label} className="inline-flex items-center gap-1.5">
          <span
            className="inline-block h-[3px] w-3.5 rounded-full"
            style={{ background: i.dashed ? `repeating-linear-gradient(90deg, ${i.color} 0 4px, transparent 4px 6px)` : i.color }}
          />
          {i.label}
        </span>
      ))}
    </div>
  );
}
