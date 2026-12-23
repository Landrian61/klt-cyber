"use client";

import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import type { FunctionReturnType } from "convex/server";
import { useAuthQuery } from "@/lib/useAuthQuery";
import { api, type Id } from "@/lib/api";
import { Heading } from "@/components/ui/Heading";
import { ActionButton } from "@/components/ui/ActionButton";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { Badge } from "@/components/shadcn/badge";
import { Skeleton } from "@/components/shadcn/skeleton";
import { Reveal } from "@/components/motion/Reveal";
import { churchDateLabel, churchTimeLabel } from "@/lib/churchTime";
import { ActivityDialog } from "@/components/department/ActivityDialog";

/**
 * The clan's activities, from today to a year ahead (spec 0031, AC-8 to
 * AC-10). The same form as a department's, so the limits and the "who is
 * told" rules stay the same; the server decides what notifies.
 */

type Activity = NonNullable<
  FunctionReturnType<typeof api.clanPortal.listActivities>
>[number];

const YEAR_MS = 366 * 24 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** The clock, advanced once a minute, so the query args stay stable. */
function useMinuteClock(): number {
  const [now, setNow] = useState(() => Math.floor(Date.now() / 60_000) * 60_000);
  useEffect(() => {
    const id = setInterval(() => setNow(Math.floor(Date.now() / 60_000) * 60_000), 30_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

export function ClanActivities({ clanId }: { clanId: Id<"clans"> }) {
  const now = useMinuteClock();
  // From the start of today, so something on this morning still shows. Kept
  // to a whole day so the window does not move every minute.
  const from = Math.floor(now / DAY_MS) * DAY_MS - DAY_MS;
  const activities = useAuthQuery(api.clanPortal.listActivities, {
    clanId,
    from,
    to: from + YEAR_MS,
    now,
  });
  const [editing, setEditing] = useState<Activity | null>(null);
  const [creating, setCreating] = useState(false);

  if (activities === null) return <ErrorState />;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <Heading as="h1" size="xl">
            Activities
          </Heading>
          <p className="font-body text-sm text-on-surface-variant">
            What the clan has on. It also shows on the church Year Planner.
          </p>
        </div>
        <ActionButton variant="gold" onClick={() => setCreating(true)}>
          <Plus className="size-4" aria-hidden="true" />
          Schedule an activity
        </ActionButton>
      </header>

      {activities === undefined ? (
        <div className="space-y-3" aria-busy="true">
          <Skeleton className="h-20 w-full rounded-md" />
          <Skeleton className="h-20 w-full rounded-md" />
        </div>
      ) : activities.length === 0 ? (
        <EmptyState
          title="Nothing scheduled"
          message="When you schedule an activity, the clan's verified members hear about it on their phones."
        />
      ) : (
        <Reveal as="ul" className="space-y-3">
          {activities.map((activity) => (
            <li key={activity._id}>
              <button
                type="button"
                onClick={() => setEditing(activity)}
                className="w-full rounded-md border border-border bg-surface-lowest p-4 text-left shadow-e1 transition-colors hover:bg-surface-low"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="min-w-0 font-body text-sm font-semibold text-on-surface">
                    {activity.title}
                  </p>
                  <div className="flex shrink-0 gap-1.5">
                    {activity.cancelled && <Badge variant="rejected">Cancelled</Badge>}
                    {activity.past && !activity.cancelled && (
                      <Badge variant="neutral">Done</Badge>
                    )}
                  </div>
                </div>
                <p className="mt-1 font-body text-xs text-on-surface-variant">
                  <span className="font-mono">{churchDateLabel(activity.startDateTime)}</span>
                  {" · "}
                  <span className="font-mono">
                    {churchTimeLabel(activity.startDateTime)}–
                    {churchTimeLabel(activity.endDateTime)}
                  </span>
                  {activity.location ? ` · ${activity.location}` : ""}
                </p>
                {activity.cancelled && activity.cancellationReason && (
                  <p className="mt-2 font-body text-xs text-crimson">
                    {activity.cancellationReason}
                  </p>
                )}
                {activity.description && (
                  <p className="mt-2 line-clamp-2 font-body text-xs text-on-surface-variant">
                    {activity.description}
                  </p>
                )}
              </button>
            </li>
          ))}
        </Reveal>
      )}

      {(creating || editing) && (
        <ActivityDialog
          owner={{ kind: "clan", clanId }}
          activity={editing}
          canCancel
          onClose={() => {
            setCreating(false);
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}
