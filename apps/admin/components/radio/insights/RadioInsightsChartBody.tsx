"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  ComposedChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

/**
 * The charts on Radio Insights (spec 0032, AC-7, AC-10). Gold and Royal Blue,
 * the brand pair the other portal charts use, with a legend so identity never
 * rests on colour alone. Animation is off on the print page, so the chart is
 * fully drawn when the browser prints it.
 */

const axisTick = {
  fontSize: 12,
  fontFamily: "var(--font-body)",
  fill: "var(--color-on-surface-variant)",
};

const tooltipStyle = {
  contentStyle: {
    borderRadius: 12,
    border: "none",
    backgroundColor: "var(--color-surface-lowest)",
    boxShadow: "0 16px 40px -12px rgba(28, 28, 24, 0.22)",
    fontFamily: "var(--font-body)",
    fontSize: 12,
  },
  labelStyle: { color: "var(--color-on-surface)" },
  itemStyle: { color: "var(--color-on-surface-variant)" },
};

const legendStyle = {
  fontFamily: "var(--font-body)",
  fontSize: 12,
  color: "var(--color-on-surface-variant)",
};

/** Hours per day as bars, unique listeners as a line on its own axis (AC-10). */
export function OverTimeChart({
  data,
  animate = true,
}: {
  data: { label: string; full: string; hours: number; listeners: number }[];
  animate?: boolean;
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        <CartesianGrid horizontal vertical={false} stroke="var(--color-border)" />
        <XAxis dataKey="label" axisLine={false} tickLine={false} tick={axisTick} interval="preserveStartEnd" minTickGap={12} />
        <YAxis yAxisId="hours" axisLine={false} tickLine={false} tick={{ ...axisTick, fontFamily: "var(--font-mono)" }} width={36} />
        <YAxis yAxisId="listeners" orientation="right" allowDecimals={false} axisLine={false} tickLine={false} tick={{ ...axisTick, fontFamily: "var(--font-mono)" }} width={32} />
        <Tooltip
          cursor={{ fill: "var(--color-surface-low)" }}
          labelFormatter={(_l, payload) => payload?.[0]?.payload?.full ?? ""}
          formatter={(value, name) => [typeof value === "number" ? value : 0, name]}
          {...tooltipStyle}
        />
        <Legend verticalAlign="top" align="left" height={28} iconType="circle" iconSize={8} wrapperStyle={legendStyle} />
        <Bar yAxisId="hours" dataKey="hours" name="Hours" fill="var(--color-primary)" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={animate} />
        <Line yAxisId="listeners" dataKey="listeners" name="Listeners" stroke="var(--color-royal)" strokeWidth={2} dot={false} isAnimationActive={animate} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

/** Programs by hours, longest first, as horizontal bars (AC-7). */
export function ProgramsChart({
  data,
  animate = true,
}: {
  data: { name: string; hours: number }[];
  animate?: boolean;
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 16, bottom: 0, left: 0 }}>
        <CartesianGrid horizontal={false} vertical stroke="var(--color-border)" />
        <XAxis type="number" axisLine={false} tickLine={false} tick={{ ...axisTick, fontFamily: "var(--font-mono)" }} />
        <YAxis type="category" dataKey="name" axisLine={false} tickLine={false} tick={axisTick} width={140} />
        <Tooltip cursor={{ fill: "var(--color-surface-low)" }} formatter={(value) => [value, "Hours"]} {...tooltipStyle} />
        <Bar dataKey="hours" name="Hours" fill="var(--color-primary)" radius={[0, 4, 4, 0]} maxBarSize={20} isAnimationActive={animate} />
      </BarChart>
    </ResponsiveContainer>
  );
}
