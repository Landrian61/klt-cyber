"use client";

import type { ReactNode } from "react";
import dynamic from "next/dynamic";
import {
  RADIO_INSIGHTS_HIDDEN_LABEL,
  radioInsightsDuration,
  radioInsightsCityShares,
  radioInsightsHours,
  type RadioInsightsChange,
  type RadioInsightsReport,
  type RadioInsightsRow,
} from "@klt-cyber/shared";

import { Badge } from "@/components/shadcn/badge";
import { Skeleton } from "@/components/shadcn/skeleton";
import { Heading } from "@/components/ui/Heading";
import { StatCard } from "@/components/ui/StatCard";
import { cn } from "@/lib/utils";
import { formatDateKey } from "@/components/hospitality/hospitalityErrors";

// Recharts loads only when a report is on screen (the portal's convention).
const OverTimeChart = dynamic(
  () => import("./RadioInsightsChartBody").then((m) => m.OverTimeChart),
  { ssr: false, loading: () => <Skeleton className="size-full rounded-lg" /> },
);
const ProgramsChart = dynamic(
  () => import("./RadioInsightsChartBody").then((m) => m.ProgramsChart),
  { ssr: false, loading: () => <Skeleton className="size-full rounded-lg" /> },
);

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** The programs chart shows this many; the table under it shows them all. */
const PROGRAM_CHART_LIMIT = 10;
/** Cities listed; the rest are counted in one line. */
const CITY_LIMIT = 20;

function shortDay(key: string): string {
  const [, month, day] = key.split("-").map(Number) as [number, number, number];
  return `${day} ${MONTHS[month - 1]}`;
}

function trendFor(change: RadioInsightsChange) {
  if (change.kind === "new") return { label: "New this period", tone: "neutral" as const };
  if (change.value === 0) return { label: "Same as the period before", tone: "neutral" as const };
  return change.value > 0
    ? { label: `Up ${change.value}% on the period before`, tone: "positive" as const }
    : { label: `Down ${Math.abs(change.value)}% on the period before`, tone: "concern" as const };
}

function Section({
  title,
  note,
  children,
  print,
}: {
  title: string;
  note?: ReactNode;
  children: ReactNode;
  print: boolean;
}) {
  return (
    <section
      className={cn(
        "break-inside-avoid rounded-md border border-border bg-surface-lowest p-5 shadow-e1",
        print && "shadow-none",
      )}
    >
      <Heading as="h2" size="lg">
        {title}
      </Heading>
      {note ? <p className="mb-3 mt-1 font-body text-sm text-on-surface-variant">{note}</p> : <div className="mb-3" />}
      {children}
    </section>
  );
}

function NumberCell({ children }: { children: ReactNode }) {
  return <td className="py-1 pl-3 text-right font-mono text-on-surface">{children}</td>;
}

function BreakdownTable({ title, rows }: { title: string; rows: RadioInsightsRow[] }) {
  return (
    <div className="min-w-0">
      <h3 className="mb-2 font-body text-sm font-semibold text-on-surface">
        {title}
      </h3>
      {rows.length === 0 ? (
        <p className="font-body text-sm text-on-surface-variant">No listening.</p>
      ) : (
        <table className="w-full font-body text-sm">
          <caption className="sr-only">Listening by {title.toLowerCase()}</caption>
          <thead>
            <tr className="text-left text-xs text-on-surface-variant">
              <th scope="col" className="py-1 font-medium">{title}</th>
              <th scope="col" className="py-1 pl-3 text-right font-medium">Hours</th>
              <th scope="col" className="py-1 pl-3 text-right font-medium">Listeners</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key} className="even:bg-surface-low">
                <td className="py-1 text-on-surface">{row.label}</td>
                {row.hidden ? (
                  <td colSpan={2} className="py-1 pl-3 text-right text-xs text-on-surface-variant">
                    {RADIO_INSIGHTS_HIDDEN_LABEL}
                  </td>
                ) : (
                  <>
                    <NumberCell>{radioInsightsHours(row.seconds)}</NumberCell>
                    <NumberCell>{row.listeners}</NumberCell>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

/** Weekday by hour, darker where more was heard (AC-11). Plain grid, prints as is. */
function Heatmap({ heatmap }: { heatmap: number[][] }) {
  const max = Math.max(0, ...heatmap.flat());
  if (max === 0) {
    return <p className="font-body text-sm text-on-surface-variant">No listening in this range.</p>;
  }
  // Monday first, the way the church plans its week.
  const order = [1, 2, 3, 4, 5, 6, 0];
  let busiest = { day: 0, hour: 0, seconds: 0 };
  for (const day of order) {
    heatmap[day]!.forEach((seconds, hour) => {
      if (seconds > busiest.seconds) busiest = { day, hour, seconds };
    });
  }
  return (
    <div className="overflow-x-auto">
      <p className="mb-3 font-body text-sm text-on-surface-variant">
        Busiest: {WEEKDAYS[busiest.day]} at {String(busiest.hour).padStart(2, "0")}:00, with{" "}
        <span className="font-mono">{radioInsightsHours(busiest.seconds)}</span> hours.
      </p>
      <table className="border-separate border-spacing-0.5 font-body text-xs [print-color-adjust:exact]">
        <caption className="sr-only">Listening hours by weekday and hour, Kampala time</caption>
        <thead>
          <tr>
            <th scope="col" className="w-10" />
            {Array.from({ length: 24 }, (_, hour) => (
              <th key={hour} scope="col" className="w-6 text-center font-mono font-normal text-on-surface-variant">
                {hour % 3 === 0 ? String(hour).padStart(2, "0") : ""}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {order.map((day) => (
            <tr key={day}>
              <th scope="row" className="pr-2 text-left font-medium text-on-surface-variant">
                {WEEKDAYS[day]}
              </th>
              {heatmap[day]!.map((seconds, hour) => (
                <td
                  key={hour}
                  title={`${WEEKDAYS[day]} ${String(hour).padStart(2, "0")}:00, ${radioInsightsHours(seconds)} hours`}
                  className="h-6 w-6 rounded-sm bg-surface-low"
                  style={
                    seconds > 0
                      ? {
                          backgroundColor: `color-mix(in srgb, var(--color-primary) ${Math.round(
                            15 + (seconds / max) * 85,
                          )}%, var(--color-surface-low))`,
                        }
                      : undefined
                  }
                >
                  <span className="sr-only">{radioInsightsHours(seconds)} hours</span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Everything the filters show (spec 0032, AC-6 to AC-13), shared by the page
 * and its print view so the PDF says exactly what the screen says.
 */
export function RadioInsightsReportView({
  report,
  print = false,
}: {
  report: RadioInsightsReport;
  print?: boolean;
}) {
  const card = print ? "break-inside-avoid shadow-none" : undefined;
  const animate = !print;
  const days = report.days.map((d) => ({
    label: shortDay(d.dateKey),
    full: formatDateKey(d.dateKey),
    hours: Number((d.seconds / 3600).toFixed(1)),
    listeners: d.listeners,
  }));
  const programChart = report.programs.slice(0, PROGRAM_CHART_LIMIT).map((p) => ({
    name: p.name,
    hours: Number((p.seconds / 3600).toFixed(1)),
  }));
  const cities = report.cities.slice(0, CITY_LIMIT);
  const moreCities = report.cities.length - cities.length;
  const cityShares = radioInsightsCityShares(report.cities);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          className={card}
          label="Listening hours"
          value={radioInsightsHours(report.totals.seconds)}
          trend={trendFor(report.change.seconds)}
        />
        <StatCard
          className={card}
          label="Unique listeners"
          value={report.totals.listeners}
          trend={trendFor(report.change.listeners)}
        />
        <StatCard
          className={card}
          label="Average per listener"
          value={radioInsightsDuration(report.totals.averageSeconds)}
          trend={trendFor(report.change.averageSeconds)}
        />
      </div>
      <p className="-mt-3 font-body text-xs text-on-surface-variant">
        Compared with {formatDateKey(report.previous.from)} to {formatDateKey(report.previous.to)}.
      </p>

      <Section title="Programs" note="Ranked by listening hours." print={print}>
        {report.programs.length === 0 ? (
          <p className="font-body text-sm text-on-surface-variant">No listening in this range.</p>
        ) : (
          <>
            <div className="w-full" style={{ height: Math.max(120, programChart.length * 32) }}>
              <ProgramsChart data={programChart} animate={animate} />
            </div>
            <table className="mt-4 w-full font-body text-sm">
              <caption className="sr-only">Programs by listening hours</caption>
              <thead>
                <tr className="text-left text-xs text-on-surface-variant">
                  <th scope="col" className="py-1 font-medium">Program</th>
                  <th scope="col" className="py-1 pl-3 text-right font-medium">Hours</th>
                  <th scope="col" className="py-1 pl-3 text-right font-medium">Listeners</th>
                </tr>
              </thead>
              <tbody>
                {report.programs.map((p) => (
                  <tr key={p.key} className="even:bg-surface-low">
                    <td className="py-1 text-on-surface">
                      {p.name}
                      {p.oneOff ? (
                        <Badge variant="neutral" className="ml-2">
                          One-off
                        </Badge>
                      ) : null}
                    </td>
                    <NumberCell>{radioInsightsHours(p.seconds)}</NumberCell>
                    <NumberCell>{p.listeners}</NumberCell>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </Section>

      <Section
        title="Who listens"
        note={`Someone in two departments counts in both. A row with ${RADIO_INSIGHTS_HIDDEN_LABEL.toLowerCase()} shows no numbers, so no row stands for one person.`}
        print={print}
      >
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <BreakdownTable title="Clan" rows={report.byClan} />
          <BreakdownTable title="Gender" rows={report.byGender} />
          <BreakdownTable title="Age group" rows={report.byAge} />
          <BreakdownTable title="Department" rows={report.byDepartment} />
        </div>
      </Section>

      <Section title="Listening over time" note="Hours and listeners for each day." print={print}>
        {report.totals.seconds === 0 ? (
          <p className="font-body text-sm text-on-surface-variant">No listening in this range.</p>
        ) : (
          <div className="h-64 w-full">
            <OverTimeChart data={days} animate={animate} />
          </div>
        )}
      </Section>

      <Section title="Busiest days and hours" note="Listening hours by weekday and hour, Kampala time." print={print}>
        <Heatmap heatmap={report.heatmap} />
      </Section>

      <Section
        title="Super T"
        note={
          report.superT.weekKeys.length === 0
            ? "There was no Super T Tuesday in this range."
            : `${report.superT.weekKeys.length} Tuesday${report.superT.weekKeys.length === 1 ? "" : "s"} in this range. Listening counts the Super T broadcast during each clan's own gates.`
        }
        print={print}
      >
        {report.superT.weekKeys.length > 0 && (
          <table className="w-full font-body text-sm">
            <caption className="sr-only">Super T by clan</caption>
            <thead>
              <tr className="text-left text-xs text-on-surface-variant">
                <th scope="col" className="py-1 font-medium">Clan</th>
                <th scope="col" className="py-1 pl-3 text-right font-medium">Gates</th>
                <th scope="col" className="py-1 pl-3 text-right font-medium">Observed</th>
                <th scope="col" className="py-1 pl-3 text-right font-medium">Not observed</th>
                <th scope="col" className="py-1 pl-3 text-right font-medium">Hours</th>
                <th scope="col" className="py-1 pl-3 text-right font-medium">Listeners</th>
              </tr>
            </thead>
            <tbody>
              {report.superT.clans.map((c) => (
                <tr key={c.clanId} className="even:bg-surface-low">
                  <td className="py-1 text-on-surface">{c.name}</td>
                  <NumberCell>{c.gates}</NumberCell>
                  <NumberCell>{c.observed}</NumberCell>
                  <NumberCell>{c.notObserved}</NumberCell>
                  <NumberCell>{radioInsightsHours(c.seconds)}</NumberCell>
                  <NumberCell>{c.listeners}</NumberCell>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>

      <Section
        title="Where people listen"
        note="City totals come from each phone's internet connection, never a person's location. They cover the dates only: program and person filters do not apply to them."
        print={print}
      >
        {cities.length === 0 ? (
          <p className="font-body text-sm text-on-surface-variant">No city totals in this range.</p>
        ) : (
          <>
            <table className="w-full font-body text-sm sm:max-w-md">
              <caption className="sr-only">Listening hours by city</caption>
              <thead>
                <tr className="text-left text-xs text-on-surface-variant">
                  <th scope="col" className="py-1 font-medium">City</th>
                  <th scope="col" className="py-1 pl-3 text-right font-medium">Hours</th>
                  <th scope="col" className="py-1 pl-3 text-right font-medium">Share</th>
                </tr>
              </thead>
              <tbody>
                {cities.map((c) => (
                  <tr key={c.city} className="even:bg-surface-low">
                    <td className="py-1 text-on-surface">{c.city}</td>
                    <NumberCell>{radioInsightsHours(c.seconds)}</NumberCell>
                    <NumberCell>{cityShares.get(c.city)}</NumberCell>
                  </tr>
                ))}
              </tbody>
            </table>
            {moreCities > 0 ? (
              <p className="mt-2 font-body text-xs text-on-surface-variant">
                And {moreCities} more {moreCities === 1 ? "city" : "cities"}.
              </p>
            ) : null}
          </>
        )}
      </Section>
    </div>
  );
}
