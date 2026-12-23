import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { internal } from "../_generated/api";
import {
  DAY_MS,
  KAMPALA_OFFSET_MS,
  kampalaParts,
  occurrenceInstant,
  ymd,
} from "../calendar";

// Date, time and reminder helpers shared by every author of `groupActivities`
// rows: departments (spec 0012) and clans (spec 0031). Moved here from
// convex/departmentActivities.ts unchanged, so both write the same instants and
// queue the same day-before reminder.

/**
 * The instant a wall-clock date and time in Kampala actually falls on (AC-22).
 *
 * The portal sends what the HOD typed — "2026-11-03", "18:00" — and this reads
 * it as church local time, which is fixed UTC+3 with no DST. An HOD travelling,
 * or a browser left on another timezone, therefore cannot shift a service by
 * three hours: the typed time means the same instant whoever types it.
 */
export function churchLocalInstant(date: string, time: string): number {
  const [year, month, day] = date.split("-").map((n) => Number.parseInt(n, 10));
  if (!year || !month || !day) {
    throw new Error("A date is needed, as YYYY-MM-DD");
  }
  return occurrenceInstant(year, month - 1, day, time);
}

/**
 * The start and end instants for one typed date and a pair of wall-clock times.
 *
 * An end time at or before the start time means the activity runs past
 * midnight, so the end rolls to the next day: a 22:00 vigil ending 01:00 is an
 * ordinary thing for a church to hold, and the form only asks for one date.
 * Without this, entering it is impossible — the end would land three hours
 * before the start and the mutation would refuse it with no way for the HOD to
 * express what they meant.
 *
 * Equal times are treated as crossing rather than as a zero-length activity,
 * since nobody schedules something that takes no time, and 18:00 to 18:00 far
 * more likely means a full day.
 */
export function churchLocalRange(date: string, startTime: string, endTime: string) {
  const startDateTime = churchLocalInstant(date, startTime);
  let endDateTime = churchLocalInstant(date, endTime);
  if (endDateTime <= startDateTime) endDateTime += DAY_MS;
  return { startDateTime, endDateTime };
}

/** The Kampala-local date an instant falls on, as "YYYY-MM-DD". */
export function churchLocalDate(ts: number): string {
  const parts = kampalaParts(ts);
  return ymd(parts.year, parts.month, parts.day);
}

/** The Kampala-local wall-clock time of an instant, as "HH:MM". */
export function churchLocalTime(ts: number): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const d = new Date(ts + KAMPALA_OFFSET_MS);
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

export function requireWithin(value: string | undefined, cap: number, what: string) {
  const trimmed = value?.trim();
  if (trimmed && trimmed.length > cap) {
    throw new Error(`The ${what} can be at most ${cap} characters`);
  }
  return trimmed ? trimmed : undefined;
}

/**
 * Schedule the one reminder tier spec 0012 decided on: about 24 hours before the
 * start (N23).
 *
 * The job calls `deliverDayBeforeReminder` below rather than `dispatch`
 * directly, which is what makes a stale job harmless: the activity is re-read at
 * fire time and a reminder for one that has moved, been cancelled or been
 * deleted delivers nothing. Returns undefined when the start is already less
 * than a day away, in which case there is no reminder to schedule rather than
 * one to send in the past.
 */
export async function scheduleDayBeforeReminder(
  ctx: MutationCtx,
  activityId: Id<"groupActivities">,
  startDateTime: number
): Promise<Id<"_scheduled_functions"> | undefined> {
  const at = startDateTime - DAY_MS;
  if (at <= Date.now()) return undefined;
  return await ctx.scheduler.runAt(
    at,
    internal.departmentActivities.deliverDayBeforeReminder,
    { activityId, expectedStart: startDateTime }
  );
}

/** Stop a scheduled reminder, if there is one. Cancelling a finished job is safe. */
export async function cancelDayBeforeReminder(
  ctx: MutationCtx,
  activity: Doc<"groupActivities">
) {
  if (activity.dayBeforeReminderJobId) {
    await ctx.scheduler.cancel(activity.dayBeforeReminderJobId);
  }
}
