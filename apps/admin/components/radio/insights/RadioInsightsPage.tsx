"use client";

import { useMemo } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Download, Headphones, RefreshCw } from "lucide-react";
import type { FunctionReturnType } from "convex/server";
import {
  AGE_BRACKETS,
  RADIO_INSIGHTS_AGE_LABELS,
  RADIO_INSIGHTS_GENDER_LABELS,
  RADIO_INSIGHTS_MEMBERSHIP_LABELS,
  RADIO_INSIGHTS_RANGE_ERROR_MESSAGES,
  SEX,
  USER_ROLES,
  kampalaToday,
  radioInsightsFiltersFromParams,
  radioInsightsFiltersToParams,
  radioInsightsRangeError,
  type RadioInsightsFilters,
} from "@klt-cyber/shared";

import { api } from "@/lib/api";
import { useAuthQuery } from "@/lib/useAuthQuery";
import { Label } from "@/components/shadcn/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/shadcn/select";
import { Skeleton } from "@/components/shadcn/skeleton";
import { Button } from "@/components/ui/Button";
import { DatePicker } from "@/components/ui/DatePicker";
import { ErrorState } from "@/components/ui/ErrorState";
import { Heading } from "@/components/ui/Heading";
import { formatMoment, keyToMs, msToKey } from "@/components/hospitality/hospitalityErrors";
import { RadioInsightsReportView } from "./RadioInsightsReportView";
import { useRadioInsightsReport } from "./useRadioInsightsReport";

export type RadioInsightsOptions = NonNullable<
  FunctionReturnType<typeof api.radioInsights.getFilterOptions>
>;

const ALL = "all";

/** The filters in words, for the print header and the page's summary (AC-15). */
export function describeFilters(
  filters: RadioInsightsFilters,
  options: RadioInsightsOptions | null | undefined,
): string[] {
  const lines: string[] = [];
  const program = filters.program
    ? options?.programs.find((p) => p.key === filters.program)?.name ?? filters.program.replace(/^\w+:/, "")
    : "All programs";
  lines.push(`Program: ${program}`);
  lines.push(
    `Clan: ${filters.clanId ? options?.clans.find((c) => c.id === filters.clanId)?.name ?? "One clan" : "All clans"}`,
  );
  lines.push(`Gender: ${filters.sex ? RADIO_INSIGHTS_GENDER_LABELS[filters.sex] : "All"}`);
  lines.push(`Age group: ${filters.ageBracket ? RADIO_INSIGHTS_AGE_LABELS[filters.ageBracket] : "All"}`);
  lines.push(
    `Department: ${
      filters.departmentId
        ? options?.departments.find((d) => d.id === filters.departmentId)?.name ?? "One department"
        : "All departments"
    }`,
  );
  lines.push(
    `Membership: ${filters.membership ? RADIO_INSIGHTS_MEMBERSHIP_LABELS[filters.membership] : "Visitors and members"}`,
  );
  return lines;
}

function FilterSelect({
  id,
  label,
  value,
  allLabel,
  items,
  onChange,
}: {
  id: string;
  label: string;
  value: string | undefined;
  allLabel: string;
  items: { value: string; label: string }[];
  onChange: (value: string | undefined) => void;
}) {
  return (
    <div className="min-w-0 space-y-1">
      <Label htmlFor={id} className="font-body text-xs text-on-surface-variant">
        {label}
      </Label>
      <Select value={value ?? ALL} onValueChange={(v) => onChange(v === ALL ? undefined : v)}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{allLabel}</SelectItem>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

/** Listeners in the app now and what is on air (AC-5). Updates by itself. */
function LiveCard() {
  const live = useAuthQuery(api.radioInsights.getLive, {});
  if (live === undefined) return <Skeleton className="h-20 w-full rounded-md" />;
  if (live === null) return null;
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-md border border-border bg-surface-lowest p-5 shadow-e1">
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-light text-primary">
        <Headphones className="h-5 w-5" aria-hidden />
      </span>
      <div className="min-w-0">
        <p className="font-body text-sm text-on-surface-variant">Listening in the app right now</p>
        <p className="font-mono text-2xl text-on-surface">{live.listenersNow}</p>
      </div>
      <div className="min-w-0 sm:ml-6">
        <p className="font-body text-sm text-on-surface-variant">On air</p>
        <p className="font-body text-base text-on-surface">{live.onAir ?? "Nothing on air"}</p>
      </div>
    </div>
  );
}

/**
 * Radio Insights (spec 0032, SRS RI1). Mounted by Media and by Pastoral, each
 * behind its own capability; `basePath` is the page's own address, so the
 * print view opens beside it. The filters live in the address (AC-3).
 */
export function RadioInsightsPage({ basePath }: { basePath: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const today = kampalaToday();
  const filters = useMemo(
    () => radioInsightsFiltersFromParams(search, today),
    [search, today],
  );
  const rangeError = radioInsightsRangeError(filters.from, filters.to, today);
  const options = useAuthQuery(
    api.radioInsights.getFilterOptions,
    rangeError ? "skip" : { from: filters.from, to: filters.to },
  );
  const { state, refresh } = useRadioInsightsReport(rangeError ? null : filters);

  function update(change: Partial<RadioInsightsFilters>) {
    const next = { ...filters, ...change };
    router.replace(`${pathname}?${radioInsightsFiltersToParams(next).toString()}`, { scroll: false });
  }

  const printHref = `${basePath}/print?${radioInsightsFiltersToParams(filters).toString()}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <Heading as="h1" size="xl">
            Radio Insights
          </Heading>
          <p className="font-body text-sm text-on-surface-variant">
            Totals only. Nobody is ever named.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" onClick={refresh} disabled={Boolean(rangeError)}>
            <RefreshCw className="h-4 w-4" aria-hidden />
            Refresh
          </Button>
          {!rangeError ? (
            <Link
              href={printHref}
              target="_blank"
              rel="noopener"
              className="inline-flex h-9 items-center justify-center gap-2 rounded-full bg-[image:linear-gradient(135deg,var(--color-primary),var(--color-primary-container))] px-4 font-body text-sm font-semibold text-on-primary"
            >
              <Download className="h-4 w-4" aria-hidden />
              Download PDF
            </Link>
          ) : null}
        </div>
      </div>

      <LiveCard />

      <div className="grid grid-cols-1 gap-3 rounded-md bg-surface-low p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="min-w-0 space-y-1">
          <Label htmlFor="insights-from" className="font-body text-xs text-on-surface-variant">
            From
          </Label>
          <DatePicker
            id="insights-from"
            value={keyToMs(filters.from)}
            onChange={(ms) => ms !== undefined && update({ from: msToKey(ms) })}
          />
        </div>
        <div className="min-w-0 space-y-1">
          <Label htmlFor="insights-to" className="font-body text-xs text-on-surface-variant">
            To
          </Label>
          <DatePicker
            id="insights-to"
            value={keyToMs(filters.to)}
            onChange={(ms) => ms !== undefined && update({ to: msToKey(ms) })}
          />
        </div>
        <FilterSelect
          id="insights-program"
          label="Program"
          value={filters.program}
          allLabel="All programs"
          items={(options?.programs ?? []).map((p) => ({
            value: p.key,
            label: p.oneOff ? `${p.name} (one-off)` : p.name,
          }))}
          onChange={(program) => update({ program })}
        />
        <FilterSelect
          id="insights-clan"
          label="Clan"
          value={filters.clanId}
          allLabel="All clans"
          items={(options?.clans ?? []).map((c) => ({ value: c.id, label: c.name }))}
          onChange={(clanId) => update({ clanId })}
        />
        <FilterSelect
          id="insights-gender"
          label="Gender"
          value={filters.sex}
          allLabel="All"
          items={SEX.map((s) => ({ value: s, label: RADIO_INSIGHTS_GENDER_LABELS[s] }))}
          onChange={(sex) => update({ sex: sex as RadioInsightsFilters["sex"] })}
        />
        <FilterSelect
          id="insights-age"
          label="Age group"
          value={filters.ageBracket}
          allLabel="All"
          items={AGE_BRACKETS.map((a) => ({ value: a, label: RADIO_INSIGHTS_AGE_LABELS[a] }))}
          onChange={(ageBracket) => update({ ageBracket: ageBracket as RadioInsightsFilters["ageBracket"] })}
        />
        <FilterSelect
          id="insights-department"
          label="Department"
          value={filters.departmentId}
          allLabel="All departments"
          items={(options?.departments ?? []).map((d) => ({ value: d.id, label: d.name }))}
          onChange={(departmentId) => update({ departmentId })}
        />
        <FilterSelect
          id="insights-membership"
          label="Membership"
          value={filters.membership}
          allLabel="Visitors and members"
          items={USER_ROLES.map((r) => ({ value: r, label: RADIO_INSIGHTS_MEMBERSHIP_LABELS[r] }))}
          onChange={(membership) => update({ membership: membership as RadioInsightsFilters["membership"] })}
        />
      </div>

      {rangeError ? (
        <p role="alert" className="font-body text-sm text-error">
          {RADIO_INSIGHTS_RANGE_ERROR_MESSAGES[rangeError]}
        </p>
      ) : state.status === "loading" ? (
        <div className="space-y-4" aria-busy="true">
          <p className="font-body text-sm text-on-surface-variant">Working out the report…</p>
          <Skeleton className="h-24 w-full rounded-md" />
          <Skeleton className="h-72 w-full rounded-md" />
        </div>
      ) : state.status === "error" ? (
        <div className="space-y-2">
          <p role="alert" className="font-body text-sm text-error">
            {state.message}
          </p>
          <ErrorState retry={refresh} />
        </div>
      ) : (
        <div className="space-y-2">
          <p className="font-body text-xs text-on-surface-variant">
            Worked out at {formatMoment(state.madeAt)}.
          </p>
          <RadioInsightsReportView report={state.report} />
        </div>
      )}
    </div>
  );
}
