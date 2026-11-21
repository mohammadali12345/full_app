import { useId, type ReactNode } from "react";
import { Area, AreaChart, ResponsiveContainer } from "recharts";

import { useChartTheme } from "./chartTheme";
import { cx } from "./cx";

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
    <div className="min-w-[168px] rounded-md border border-line bg-raised/95 px-3 py-2.5 text-sm shadow-pop backdrop-blur-md">
      {label ? <div className="label-caps mb-2 text-fg-subtle">{label}</div> : null}
      {rows.map((r) => (
        <div key={r.name} className="flex items-center justify-between gap-4 py-0.5">
          <span className="flex items-center gap-2 text-fg-muted">
            <span className="h-2 w-2 rounded-[2px]" style={{ background: r.color }} />
            {r.name}
          </span>
          <span className="num font-medium text-fg">{r.value}</span>
        </div>
      ))}
    </div>
  );
}

export function Sparkline({ data, color, height = 36, glow }: { data: number[]; color?: string; height?: number; glow?: boolean }) {
  const c = useChartTheme();
  const stroke = color ?? c.primary;
  const points = data.map((y, i) => ({ i, y }));
  const id = `sp-${useId().replace(/:/g, "")}`;
  if (points.length < 2) return <div style={{ height }} />;
  return (
    <div style={{ height }} aria-hidden className={cx(glow && "chart-glow")}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={points} margin={{ top: 3, right: 1, bottom: 1, left: 1 }} accessibilityLayer={false} tabIndex={-1}>
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={stroke} stopOpacity={0.22} />
              <stop offset="100%" stopColor={stroke} stopOpacity={0} />
            </linearGradient>
          </defs>
          <Area type="monotone" dataKey="y" stroke={stroke} strokeWidth={1.6} fill={`url(#${id})`} isAnimationActive={false} dot={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function Legend({ items }: { items: Array<{ label: string; color: string; dashed?: boolean }> }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-fg-subtle">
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
