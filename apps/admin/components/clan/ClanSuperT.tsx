"use client";

import { useMemo, useState } from "react";
import { useMutation } from "convex/react";
import { Clock, UserPlus } from "lucide-react";
import type { FunctionReturnType } from "convex/server";
import { superTErrorMessage, superTWeekLabel } from "@klt-cyber/shared";
import { useAuthQuery } from "@/lib/useAuthQuery";
import { api, type Id } from "@/lib/api";
import { errorMessage } from "@/lib/content-helpers";
import { Heading } from "@/components/ui/Heading";
import { ActionButton } from "@/components/ui/ActionButton";
import { ErrorState } from "@/components/ui/ErrorState";
import { Badge } from "@/components/shadcn/badge";
import { Checkbox } from "@/components/shadcn/checkbox";
import { Input } from "@/components/shadcn/input";
import { Skeleton } from "@/components/shadcn/skeleton";
import { Dialog, DialogHeader, DialogTitle } from "@/components/shadcn/dialog";
import { AnimatedDialogContent } from "@/components/motion/AnimatedDialogContent";
import { churchDateTimeLabel } from "@/lib/churchTime";
import { GATE_STATE_BADGE, GATE_STATE_LABEL } from "@/components/super-t/gateState";
import { useMinuteClock } from "@/components/super-t/useMinuteClock";

/**
 * The clan's two Super T gates for the coming week, and its record
 * (spec 0031, AC-14 to AC-16, AC-23).
 *
 * The elder picks up to two verified members for each gate. Changes are open
 * until the gate starts, the Monday 4PM deadline included; after the deadline
 * the page says so but still lets the elder fill a gap.
 */

type Week = NonNullable<FunctionReturnType<typeof api.superT.getClanWeek>>;
type Gate = Week["gates"][number];

export function ClanSuperT({ clanId }: { clanId: Id<"clans"> }) {
  const now = useMinuteClock();
  const week = useAuthQuery(api.superT.getClanWeek, { clanId, now });
  const history = useAuthQuery(api.superT.getClanHistory, { clanId, now });
  const [editing, setEditing] = useState<Gate | null>(null);

  if (week === null) return <ErrorState />;

  return (
    <div className="space-y-8">
      <header className="space-y-1">
        <Heading as="h1" size="xl">
          Super T
        </Heading>
        <p className="font-body text-sm text-on-surface-variant">
          Super T runs from Tuesday 6AM to Wednesday 6AM. The clan holds two of the
          24 hours, and you choose up to two people to keep each one.
        </p>
      </header>

      {week === undefined ? (
        <Skeleton className="h-48 w-full rounded-md" />
      ) : (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-body text-base font-semibold text-on-surface">
              Week of {superTWeekLabel(week.weekKey)}
            </h2>
            <p
              className={
                week.pastDeadline
                  ? "flex items-center gap-1.5 font-body text-sm text-warning"
                  : "flex items-center gap-1.5 font-body text-sm text-on-surface-variant"
              }
            >
              <Clock className="size-4" aria-hidden="true" />
              {week.pastDeadline
                ? "The Monday 4PM deadline has passed. You can still fill a gate until it starts."
                : `Choose by ${churchDateTimeLabel(week.deadline)}.`}
            </p>
          </div>

          <ul className="grid gap-4 md:grid-cols-2">
            {week.gates.map((gate) => (
              <li
                key={gate.slot}
                className="space-y-3 rounded-md border border-border bg-surface-lowest p-5 shadow-e1"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="font-body text-sm font-semibold text-on-surface">{gate.label}</p>
                  <Badge variant={GATE_STATE_BADGE[gate.state]}>
                    {GATE_STATE_LABEL[gate.state]}
                  </Badge>
                </div>
                {gate.assignees.length === 0 ? (
                  <p className="font-body text-sm text-warning">Nobody is assigned yet.</p>
                ) : (
                  <ul className="space-y-1 font-body text-sm text-on-surface">
                    {gate.assignees.map((a) => (
                      <li key={a.userId}>{a.name}</li>
                    ))}
                  </ul>
                )}
                {gate.canChange ? (
                  <ActionButton variant="neutral" onClick={() => setEditing(gate)}>
                    <UserPlus className="size-4" aria-hidden="true" />
                    {gate.assignees.length === 0 ? "Assign people" : "Change"}
                  </ActionButton>
                ) : (
                  <p className="font-body text-xs text-outline">
                    This gate has started, so it can no longer be changed.
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="font-body text-sm font-semibold uppercase tracking-[0.12em] text-on-surface-variant">
          The last 12 weeks
        </h2>
        {history === undefined ? (
          <Skeleton className="h-32 w-full rounded-md" />
        ) : history === null || history.length === 0 ? (
          <p className="font-body text-sm text-outline">No gates have been recorded yet.</p>
        ) : (
          <ul className="divide-y divide-border overflow-hidden rounded-md border border-border bg-surface-lowest shadow-e1">
            {history.map((row) => (
              <li
                key={`${row.weekKey}-${row.slot}`}
                className="flex flex-wrap items-center justify-between gap-2 p-4"
              >
                <div className="min-w-0">
                  <p className="font-body text-sm text-on-surface">
                    {superTWeekLabel(row.weekKey)} · {row.label}
                  </p>
                  <p className="font-body text-xs text-on-surface-variant">
                    {row.assignees.length > 0 ? row.assignees.join(", ") : "Nobody assigned"}
                  </p>
                </div>
                <Badge variant={row.outcome === "observed" ? "verified" : "rejected"}>
                  {row.outcome === "observed"
                    ? "Observed"
                    : row.markedByMedia
                      ? "Not observed (Media)"
                      : "Not observed"}
                </Badge>
              </li>
            ))}
          </ul>
        )}
      </section>

      {editing && week && (
        <AssignDialog
          clanId={clanId}
          weekKey={week.weekKey}
          gate={editing}
          candidates={week.candidates}
          capacity={week.capacity}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

function AssignDialog({
  clanId,
  weekKey,
  gate,
  candidates,
  capacity,
  onClose,
}: {
  clanId: Id<"clans">;
  weekKey: string;
  gate: Gate;
  candidates: Week["candidates"];
  capacity: number;
  onClose: () => void;
}) {
  const assignGate = useMutation(api.superT.assignGate);
  const [chosen, setChosen] = useState<Id<"users">[]>(gate.assignees.map((a) => a.userId));
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? candidates.filter((c) => c.name.toLowerCase().includes(q)) : candidates;
  }, [candidates, search]);
  const full = chosen.length >= capacity;

  function toggle(userId: Id<"users">) {
    setChosen((current) =>
      current.includes(userId)
        ? current.filter((id) => id !== userId)
        : current.length >= capacity
          ? current
          : [...current, userId],
    );
  }

  async function handleSave() {
    setError(null);
    setSaving(true);
    try {
      await assignGate({ clanId, weekKey, slot: gate.slot, assigneeIds: chosen });
      onClose();
    } catch (mutationError) {
      setError(superTErrorMessage(mutationError) ?? errorMessage(mutationError));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <AnimatedDialogContent open className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Who keeps {gate.label}?</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 px-1">
          <p className="font-body text-sm text-on-surface-variant">
            Pick up to {capacity} verified members. Anyone newly picked is told the day
            and hour, and reminded an hour before. Taking someone off tells them nothing.
          </p>
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by name"
            aria-label="Search clan members"
          />
          {candidates.length === 0 ? (
            <p className="font-body text-sm text-outline">
              The clan has no verified members yet.
            </p>
          ) : (
            <ul className="subtle-scrollbar max-h-72 space-y-1 overflow-y-auto">
              {shown.map((c) => {
                const checked = chosen.includes(c.userId);
                const id = `gate-${gate.slot}-${c.userId}`;
                return (
                  <li key={c.userId}>
                    <label
                      htmlFor={id}
                      className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 hover:bg-surface-low"
                    >
                      <Checkbox
                        id={id}
                        checked={checked}
                        disabled={!checked && full}
                        onCheckedChange={() => toggle(c.userId)}
                      />
                      <span className="font-body text-sm text-on-surface">{c.name}</span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
          <p className="font-body text-xs text-outline">
            {chosen.length} of {capacity} chosen.
          </p>
          {error && (
            <p role="alert" className="font-body text-sm text-error">
              {error}
            </p>
          )}
          <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
            <ActionButton variant="neutral" onClick={onClose}>
              Cancel
            </ActionButton>
            <ActionButton variant="gold" loading={saving} onClick={handleSave}>
              Save
            </ActionButton>
          </div>
        </div>
      </AnimatedDialogContent>
    </Dialog>
  );
}
