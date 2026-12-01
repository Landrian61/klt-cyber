import { internalMutation, internalQuery } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import {
  LEGACY_NOTIFICATION_CHANNELS,
  NOTIFICATION_CATALOGUE,
  type NotificationChannel,
} from "@klt-cyber/shared";

// One time backfill for spec 0027 (notification channels, AC-18). Same
// additive schema then migrate rollout as convex/notificationTargetingMigration.ts.
//
// Deploy order (each deployment and each `convex run` needs the developer's go
// ahead, per AGENTS.md):
//   1. Deploy with the optional `notifications.channels` and `imageUrl`
//      fields and the `notificationPreferences` table, which land with the
//      code that writes them. Readers treat a missing `channels` as push and
//      in app, so old rows behave exactly as before.
//   2. Run `pnpm exec convex run notificationChannelsMigration:backfillChannels`
//      (add `--prod` for production), in the same deploy window.
//   3. Run `…:verify` and confirm `missing` is 0.
// Idempotent: a row that already has `channels` is skipped. Batched: one
// call patches a batch and schedules the next until nothing is left.

const PB: NotificationChannel[] = ["push", "bell"];
const PIB: NotificationChannel[] = ["push", "inApp", "bell"];

/**
 * Channels for a row without a `kind`, by deep link type (spec 0027, *Backfill
 * map*). Anything not listed, including the ambiguous `role_assignment` and
 * `program`, falls back to push and in app: what the phone showed before,
 * never the bell.
 */
const BY_DEEP_LINK: Record<string, NotificationChannel[]> = {
  profile_review: PB,
  department_claim: PB,
  hod_notice: PB,
  library_low_stock: PB,
  radio_inbox: PB,
  hospitality_follow_up: PB,
  costService: PB,
  clan_member: PIB,
};

/** The channels an existing row should carry. Exported for the test. */
export function backfillChannelsFor(
  row: Pick<Doc<"notifications">, "kind" | "deepLink">
): NotificationChannel[] {
  if (row.kind) {
    // N37's elder copy is the one row that overrides the catalogue (AC-2).
    if (row.kind === "N37" && row.deepLink.type === "clan_member") return PIB;
    const fromCatalogue = NOTIFICATION_CATALOGUE[row.kind].channels;
    // A never dispatched code should never be on a row; place it safely.
    if (fromCatalogue.length > 0) return [...fromCatalogue];
  }
  return [...(BY_DEEP_LINK[row.deepLink.type] ?? LEGACY_NOTIFICATION_CHANNELS)];
}

/** Rows patched per transaction, well inside Convex's per mutation limits. */
const BATCH = 200;

/**
 * Patches up to BATCH rows still lacking `channels`, then schedules itself
 * again until none are left, so a large table never exceeds one
 * transaction's read and write limits. `updated` is this batch's count; run
 * `verify` afterwards to confirm `missing` reached 0.
 */
export const backfillChannels = internalMutation({
  args: {},
  handler: async (ctx) => {
    const rows = await ctx.db
      .query("notifications")
      .filter((q) => q.eq(q.field("channels"), undefined))
      .take(BATCH);
    for (const row of rows) {
      await ctx.db.patch(row._id, { channels: backfillChannelsFor(row) });
    }
    const more = rows.length === BATCH;
    if (more) {
      await ctx.scheduler.runAfter(0, internal.notificationChannelsMigration.backfillChannels, {});
    }
    return { updated: rows.length, more };
  },
});

export const verify = internalQuery({
  args: {},
  handler: async (ctx) => {
    let missing = 0;
    for await (const row of ctx.db.query("notifications")) {
      if (row.channels === undefined) missing++;
    }
    return { missing };
  },
});
