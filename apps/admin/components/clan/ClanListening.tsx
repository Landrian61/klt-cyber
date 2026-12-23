"use client";

import { useEffect, useState } from "react";
import { Headphones } from "lucide-react";
import { useAuthQuery } from "@/lib/useAuthQuery";
import { api, type Id } from "@/lib/api";
import { Heading } from "@/components/ui/Heading";
import { EmptyState } from "@/components/ui/EmptyState";
import { ErrorState } from "@/components/ui/ErrorState";
import { Skeleton } from "@/components/shadcn/skeleton";
import { cn } from "@/lib/utils";
import { churchDateLabel, churchTimeLabel } from "@/lib/churchTime";

/**
 * Who in the clan listened to each radio broadcast in the app, over the last
 * 30 days (spec 0031, AC-12). Only in-app listening is ever recorded, so the
 * page says so rather than implying it covers FM listeners.
 */

/** Rounded to the quarter hour, so the query's args stay put. */
function useQuarterHourClock(): number {
  const STEP = 15 * 60_000;
  const [now, setNow] = useState(() => Math.floor(Date.now() / STEP) * STEP);
  useEffect(() => {
    const id = setInterval(() => setNow(Math.floor(Date.now() / STEP) * STEP), 60_000);
    return () => clearInterval(id);
  }, [STEP]);
  return now;
}

export function ClanListening({ clanId }: { clanId: Id<"clans"> }) {
  const now = useQuarterHourClock();
  const broadcasts = useAuthQuery(api.clanPortal.listRecentBroadcasts, { clanId, now });
  const [picked, setPicked] = useState<Id<"radioBroadcasts"> | null>(null);
  const selected = picked ?? broadcasts?.[0]?._id ?? null;

  if (broadcasts === null) return <ErrorState />;

  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <Heading as="h1" size="xl">
          Listening
        </Heading>
        <p className="font-body text-sm text-on-surface-variant">
          Which clan members listened to KLT radio in the app, for broadcasts of the
          last 30 days. Listening on FM is not counted.
        </p>
      </header>

      {broadcasts === undefined ? (
        <Skeleton className="h-64 w-full rounded-md" />
      ) : broadcasts.length === 0 ? (
        <EmptyState
          title="No broadcasts in the last 30 days"
          message="Once the radio goes on air, each broadcast shows up here."
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,18rem)_1fr]">
          <ul className="subtle-scrollbar max-h-[70vh] space-y-1 overflow-y-auto rounded-md border border-border bg-surface-lowest p-2 shadow-e1">
            {broadcasts.map((b) => (
              <li key={b._id}>
                <button
                  type="button"
                  onClick={() => setPicked(b._id)}
                  aria-pressed={selected === b._id}
                  className={cn(
                    "w-full rounded-md px-3 py-2 text-left transition-colors hover:bg-surface-low",
                    selected === b._id && "bg-primary-light",
                  )}
                >
                  <span className="block truncate font-body text-sm font-semibold text-on-surface">
                    {b.name}
                  </span>
                  <span className="font-mono text-xs text-on-surface-variant">
                    {churchDateLabel(b.startsAt)} · {churchTimeLabel(b.startsAt)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {selected && <BroadcastListeners clanId={clanId} broadcastId={selected} />}
        </div>
      )}
    </div>
  );
}

function BroadcastListeners({
  clanId,
  broadcastId,
}: {
  clanId: Id<"clans">;
  broadcastId: Id<"radioBroadcasts">;
}) {
  const data = useAuthQuery(api.clanPortal.getBroadcastListening, { clanId, broadcastId });
  if (data === undefined) return <Skeleton className="h-64 w-full rounded-md" />;
  if (data === null) return <ErrorState />;

  return (
    <section className="space-y-4 rounded-md border border-border bg-surface-lowest p-5 shadow-e1">
      <div className="space-y-1">
        <h2 className="font-body text-base font-semibold text-on-surface">
          {data.broadcast.name}
        </h2>
        <p className="font-body text-sm text-on-surface-variant">
          {data.listeners.length} of {data.memberCount} verified{" "}
          {data.memberCount === 1 ? "member" : "members"} listened in the app.
        </p>
      </div>
      {data.listeners.length === 0 ? (
        <p className="flex items-center gap-2 font-body text-sm text-outline">
          <Headphones className="size-4" aria-hidden="true" />
          Nobody from the clan listened in the app.
        </p>
      ) : (
        <ol className="divide-y divide-border">
          {data.listeners.map((l) => (
            <li key={l.userId} className="flex items-center justify-between gap-3 py-2">
              <span className="font-body text-sm text-on-surface">{l.name}</span>
              <span className="font-mono text-xs text-on-surface-variant">
                {l.minutes} min
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
