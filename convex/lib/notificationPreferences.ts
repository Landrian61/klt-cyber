import type { MuteCategory } from "@klt-cyber/shared";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { Id } from "../_generated/dataModel";

/**
 * Everyone who has muted `category` (spec 0027, *Mute filter*). Serves both
 * push paths, `dispatch` and `sendPushOnly`, so "who is muted" is decided once.
 *
 * Reads the whole `notificationPreferences` table in one go. That is cheap on
 * purpose: the table holds a row only for someone who muted something (the
 * setter deletes an emptied row), so it is far smaller than `users`. A `null`
 * category (a code the SRS keeps always on) skips the read entirely.
 */
export async function mutedUserIds(
  ctx: QueryCtx | MutationCtx,
  category: MuteCategory | null
): Promise<Set<Id<"users">>> {
  if (category === null) return new Set();
  const rows = await ctx.db.query("notificationPreferences").collect();
  return new Set(
    rows.filter((r) => r.mutedCategories.includes(category)).map((r) => r.userId)
  );
}
