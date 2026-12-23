"use client";

import { useState } from "react";
import { useMutation } from "convex/react";
import { Clock, Phone } from "lucide-react";
import { superTErrorMessage, superTWeekLabel } from "@klt-cyber/shared";
import { useAuthQuery } from "@/lib/useAuthQuery";
import { api, type Id } from "@/lib/api";
import { errorMessage } from "@/lib/content-helpers";
import { Heading } from "@/components/ui/Heading";
import { ActionButton } from "@/components/ui/ActionButton";
import { ErrorState } from "@/components/ui/ErrorState";
import { SegmentedFilter } from "@/components/ui/FilterBar";
import { Badge } from "@/components/shadcn/badge";
import { Skeleton } from "@/components/shadcn/skeleton";
import { churchDateTimeLabel } from "@/lib/churchTime";
import { GATE_STATE_BADGE, GATE_STATE_LABEL } from "./gateState";
import { useMinuteClock } from "./useMinuteClock";

/**
 * The week's 24 Super T gates for Media (spec 0031, AC-21 to AC-24): clan,
 * hour, who is on it with their phone, and each gate's state. Media marks a
 * gate that was not kept, and can undo that until the week's Super T ends.
 * Marking tells the clan's elder; undoing tells nobody.
 */
export function MediaSuperT() {
  const [tab, setTab] = useState("week");
  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <Heading as="h1" size="xl">
          Super T
        </Heading>
        <p className="font-body text-sm text-on-surface-variant">
          24 hours of prayer, Tuesday 6AM to Wednesday 6AM. Each clan keeps two hours.
        </p>
      </header>
      <SegmentedFilter
        size="sm"
        ariaLabel="Which view"
        value={tab}
        onChange={setTab}
        options={[
          { value: "week", label: "This week" },
          { value: "history", label: "History" },
        ]}
      />
      {tab === "week" ? <Week /> : <History />}
    </div>
  );
}

function Week() {
  const now = useMinuteClock();
  const week = useAuthQuery(api.superT.getMediaWeek, { now });
  const mark = useMutation(api.superT.markNotObserved);
  const unmark = useMutation(api.superT.unmarkNotObserved);
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (week === null) return <ErrorState />;
  if (week === undefined) return <Skeleton className="h-96 w-full rounded-md" />;

  async function toggle(slot: number, marked: boolean) {
    if (!week) return;
    setError(null);
    setBusy(slot);
    try {
      if (marked) await unmark({ weekKey: week.weekKey, slot });
      else await mark({ weekKey: week.weekKey, slot });
    } catch (mutationError) {
      setError(superTErrorMessage(mutationError) ?? errorMessage(mutationError));
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-body text-base font-semibold text-on-surface">
          Week of {superTWeekLabel(week.weekKey)}
        </h2>
        <p className="flex items-center gap-1.5 font-body text-sm text-on-surface-variant">
          <Clock className="size-4" aria-hidden="true" />
          {week.pastDeadline
            ? `${week.emptyCount} of 24 gates have nobody assigned.`
            : `Elders choose by ${churchDateTimeLabel(week.deadline)}.`}
        </p>
      </div>
      {error && (
        <p role="alert" className="font-body text-sm text-error">
          {error}
        </p>
      )}
      <ol className="divide-y divide-border overflow-hidden rounded-md border border-border bg-surface-lowest shadow-e1">
        {week.gates.map((gate) => (
          <li
            key={gate.slot}
            className="grid gap-2 p-4 sm:grid-cols-[12rem_1fr_auto] sm:items-center"
          >
            <div>
              <p className="font-body text-sm font-semibold text-on-surface">{gate.label}</p>
              <p className="font-body text-xs text-on-surface-variant">Clan {gate.clanName}</p>
            </div>
            <div className="min-w-0">
              {gate.empty ? (
                <p
                  className={
                    week.pastDeadline
                      ? "font-body text-sm font-semibold text-warning"
                      : "font-body text-sm text-outline"
                  }
                >
                  {week.pastDeadline ? "Empty" : "Nobody yet"}
                </p>
              ) : (
                <ul className="space-y-0.5">
                  {gate.assignees.map((a) => (
                    <li key={a.userId} className="font-body text-sm text-on-surface">
                      {a.name}
                      {a.phone && (
                        <a
                          href={`tel:${a.phone}`}
                          className="ml-2 inline-flex items-center gap-1 font-mono text-xs text-primary hover:underline"
                        >
                          <Phone className="size-3" aria-hidden="true" />
                          {a.phone}
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="flex items-center gap-2 sm:justify-end">
              <Badge
                variant={
                  gate.markedNotObserved ? "rejected" : GATE_STATE_BADGE[gate.state]
                }
              >
                {gate.markedNotObserved && gate.state !== "not_observed"
                  ? "Marked not observed"
                  : GATE_STATE_LABEL[gate.state]}
              </Badge>
              {gate.canMark && (
                <ActionButton
                  variant={gate.markedNotObserved ? "neutral" : "danger"}
                  loading={busy === gate.slot}
                  onClick={() => toggle(gate.slot, gate.markedNotObserved)}
                >
                  {gate.markedNotObserved ? "Undo" : "Not observed"}
                </ActionButton>
              )}
            </div>
          </li>
        ))}
      </ol>
      <p className="font-body text-xs text-outline">
        Phone numbers show for this week only. Marking a gate not observed tells the
        clan&apos;s elder.
      </p>
    </section>
  );
}

function History() {
  const now = useMinuteClock();
  const [clanId, setClanId] = useState<Id<"clans"> | "all">("all");
  const data = useAuthQuery(api.superT.getMediaHistory, {
    now,
    ...(clanId !== "all" ? { clanId } : {}),
  });

  if (data === null) return <ErrorState />;
  if (data === undefined) return <Skeleton className="h-64 w-full rounded-md" />;

  return (
    <section className="space-y-4">
      <label className="flex items-center gap-2 font-body text-sm text-on-surface-variant">
        Clan
        <select
          value={clanId}
          onChange={(event) => setClanId(event.target.value as Id<"clans"> | "all")}
          className="rounded-md border border-border bg-surface-lowest px-2 py-1.5 font-body text-sm text-on-surface"
        >
          <option value="all">Every clan</option>
          {data.clans.map((c) => (
            <option key={c._id} value={c._id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      {data.rows.length === 0 ? (
        <p className="font-body text-sm text-outline">No gates recorded in the last 12 weeks.</p>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-md border border-border bg-surface-lowest shadow-e1">
          {data.rows.map((row) => (
            <li
              key={`${row.weekKey}-${row.slot}`}
              className="flex flex-wrap items-center justify-between gap-2 p-4"
            >
              <div className="min-w-0">
                <p className="font-body text-sm text-on-surface">
                  {superTWeekLabel(row.weekKey)} · {row.label} · Clan {row.clanName}
                </p>
                <p className="font-body text-xs text-on-surface-variant">
                  {row.assignees.length > 0 ? row.assignees.join(", ") : "Nobody assigned"}
                </p>
              </div>
              <Badge variant={row.outcome === "observed" ? "verified" : "rejected"}>
                {row.outcome === "observed" ? "Observed" : "Not observed"}
              </Badge>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
