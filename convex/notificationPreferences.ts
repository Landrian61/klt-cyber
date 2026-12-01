import { v } from "convex/values";
import { query, mutation } from "./_generated/server";
import { getCurrentUser, requireUser } from "./lib/authz";
import { vMuteCategory } from "./lib/notificationValidators";
import { MUTE_CATEGORIES } from "@klt-cyber/shared";

// Per user push mutes (spec 0027, F4-19, M6-05). A user reads and writes only
// their own row, keyed by `ctx.auth`, never by an argument. No activityLogs
// entry: a personal display choice is not a consequential state change.

/** The caller's muted categories; an empty list when nothing is muted. */
export const getMine = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (!user) return null;
    const row = await ctx.db
      .query("notificationPreferences")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .unique();
    return { mutedCategories: row?.mutedCategories ?? [] };
  },
});

/**
 * Mute or unmute one category for the caller. Idempotent both ways. Inserts
 * the row on the first mute, patches it after, and deletes it when the last
 * mute is lifted, so a row is never left with an empty list (invariant 6).
 * `vMuteCategory` accepts the seven mutable categories and nothing else
 * (AC-7).
 */
export const setCategoryMuted = mutation({
  args: { category: vMuteCategory, muted: v.boolean() },
  handler: async (ctx, { category, muted }) => {
    const user = await requireUser(ctx);
    const row = await ctx.db
      .query("notificationPreferences")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .unique();

    const current = new Set(row?.mutedCategories ?? []);
    if (muted) current.add(category);
    else current.delete(category);
    // Stored in the SRS order, so the list never depends on toggle history.
    const next = MUTE_CATEGORIES.filter((c) => current.has(c));

    if (next.length === 0) {
      if (row) await ctx.db.delete(row._id);
      return null;
    }
    if (row) {
      await ctx.db.patch(row._id, { mutedCategories: next, updatedAt: Date.now() });
    } else {
      await ctx.db.insert("notificationPreferences", {
        userId: user._id,
        mutedCategories: next,
        updatedAt: Date.now(),
      });
    }
    return null;
  },
});
