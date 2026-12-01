import type { MutationCtx } from "../_generated/server";
import type { Id } from "../_generated/dataModel";
import { internal } from "../_generated/api";
import type { NotificationAudience } from "../schema";
import type { NotificationChannel, NotificationKind } from "@klt-cyber/shared";

// Shared helpers for `internal.notifications.dispatch` call sites — the
// dispatch-args shape and the time-tiered "schedule a reminder, skip it if
// it'd land in the past" pattern were previously hand-rolled independently
// in convex/announcements.ts, convex/events.ts, convex/weeklyPrograms.ts,
// convex/roles.ts, and convex/memberProfiles.ts. No behavior change versus
// what each call site did before — this is extraction, not new logic.

/** The dispatch-args shape every notification call site builds by hand. */
export function notificationCommon(params: {
  audience: NotificationAudience;
  deepLink: { type: string; id: string };
  /** Absent only for a notice the website caused (spec 0026). */
  createdBy?: Id<"users">;
  imageUrl?: string;
  /**
   * Optional: the program occurrence this notification is about (spec 0009).
   *
   * Only the weekly-program reminder cron passes it. When present,
   * `notifications.dispatch` re-checks at FIRE time that the occurrence is
   * still on, so a reminder already sitting in the scheduler for an occurrence
   * that gets called off later never goes out (AC-6). Every other call site
   * omits it and behaves exactly as before.
   */
  occurrence?: { programId: Id<"weeklyPrograms">; date: string };
  /**
   * The SRS §5 catalogue code (spec 0013; required since spec 0027, AC-1). It
   * decides the row's channels and the mute category its push obeys, so a
   * call site that forgets it fails typecheck rather than sending a notice
   * nobody can mute.
   */
  kind: NotificationKind;
  /**
   * Overrides the catalogue's channels for this one send. Only N37's elder
   * copy uses it, to add the web bell (spec 0027, AC-2).
   */
  channels?: readonly NotificationChannel[];
}) {
  return {
    audience: params.audience,
    deepLink: params.deepLink,
    ...(params.createdBy ? { createdBy: params.createdBy } : {}),
    ...(params.imageUrl ? { imageUrl: params.imageUrl } : {}),
    ...(params.occurrence ? { occurrence: params.occurrence } : {}),
    kind: params.kind,
    ...(params.channels ? { channels: [...params.channels] } : {}),
  };
}

export type ReminderEntry = { at: number; title: string; body: string } | null;

/**
 * Schedules each non-null entry's dispatch at its `at` instant, concurrently
 * (Convex fires immediately if `at` is already past — the same effect as
 * `runAfter(0, ...)`). Returns one result per input entry, same order —
 * `undefined` for a `null` entry (the caller's own "skip this tier" signal,
 * e.g. a week-before reminder that would already be in the past) or the
 * scheduled job id otherwise, so a caller that persists per-tier job ids
 * (convex/events.ts) can zip the result back onto named fields positionally.
 */
export async function scheduleReminderEntries(
  ctx: MutationCtx,
  entries: ReminderEntry[],
  common: ReturnType<typeof notificationCommon>
): Promise<(Id<"_scheduled_functions"> | undefined)[]> {
  return Promise.all(
    entries.map((entry) =>
      entry
        ? ctx.scheduler.runAt(entry.at, internal.notifications.dispatch, {
            title: entry.title,
            body: entry.body,
            ...common,
          })
        : Promise.resolve(undefined)
    )
  );
}
