import { v } from "convex/values";
import { PASTORAL_DASHBOARD_WINDOW_DAYS, PAUSED_DEPARTMENTS } from "@klt-cyber/shared";
import { query, type QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { getChurchOverviewReaderOrNull, getPastoralAuthorityOrNull } from "./lib/authz";
import { resolvePhotoUrl } from "./lib/identity";
import { displayName } from "./lib/roleNotices";
import { currentForScope, nextMonthThemeGap } from "./themes";

/**
 * Pastoral's own reads (spec 0029): the church overview's roster and clan
 * views (AC-17) and the Pastoral dashboard (AC-20).
 *
 * Every function here is a query and none writes. The overview views return
 * only what AC-17 names (name, photo, position, phone, email), not the full
 * profile Administration's roster read carries, so Pastoral's read-only view
 * of the church never sees a next of kin, an address or a date of birth.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const PAUSED: readonly string[] = PAUSED_DEPARTMENTS;

type ContactRow = {
  userId: Id<"users">;
  name: string;
  photoUrl: string | null;
  phone: string | null;
  email: string | null;
};

async function contactRow(
  ctx: QueryCtx,
  userId: Id<"users">,
  profile: Doc<"memberProfiles"> | null
): Promise<ContactRow | null> {
  const user = await ctx.db.get(userId);
  // A deleted account keeps an anonymised row; it has no contact to show.
  if (!user || user.deletedAt !== undefined) return null;
  const name = profile
    ? [profile.firstName, profile.lastName].filter(Boolean).join(" ")
    : displayName(user);
  return {
    userId,
    name,
    photoUrl: (await resolvePhotoUrl(profile?.photoUrl, user.profilePictureUrl)) ?? null,
    phone: profile?.phone ?? null,
    email: user.email ?? null,
  };
}

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);

/**
 * One department's active roster, read only (spec 0029, AC-17). Null for a
 * caller who is neither Pastoral nor Administration, and for an unknown id.
 */
export const getDepartmentRoster = query({
  args: { departmentId: v.id("departments") },
  handler: async (ctx, { departmentId }) => {
    if (!(await getChurchOverviewReaderOrNull(ctx))) return null;
    const department = await ctx.db.get(departmentId);
    if (!department) return null;

    const seats = await ctx.db
      .query("departmentMemberships")
      .withIndex("by_departmentId_status", (q) =>
        q.eq("departmentId", departmentId).eq("status", "active")
      )
      .collect();
    // One row per person: Convex has no unique index, so a person can hold two.
    const firstSeat = new Map<Id<"users">, Doc<"departmentMemberships">>();
    for (const seat of seats) if (!firstSeat.has(seat.userId)) firstSeat.set(seat.userId, seat);

    const members = (
      await Promise.all(
        [...firstSeat.values()].map(async (seat) => {
          const profile = await ctx.db
            .query("memberProfiles")
            .withIndex("by_userId", (q) => q.eq("userId", seat.userId))
            .unique();
          const row = await contactRow(ctx, seat.userId, profile);
          return row ? { ...row, positionTitle: seat.positionTitle ?? null } : null;
        })
      )
    )
      .filter((row) => row !== null)
      .sort(byName);

    return { department: { _id: department._id, name: department.name }, members };
  },
});

/**
 * One clan's verified and pending members, read only (spec 0029, AC-17).
 * A profile sent back is not listed: it is not in the clan until it is
 * resubmitted.
 */
export const getClanMembers = query({
  args: { clanId: v.id("clans") },
  handler: async (ctx, { clanId }) => {
    if (!(await getChurchOverviewReaderOrNull(ctx))) return null;
    const clan = await ctx.db.get(clanId);
    if (!clan) return null;

    const read = async (status: "verified" | "pending_verification") => {
      const profiles = await ctx.db
        .query("memberProfiles")
        .withIndex("by_clanId_profileStatus", (q) =>
          q.eq("clanId", clanId).eq("profileStatus", status)
        )
        .collect();
      return (await Promise.all(profiles.map((p) => contactRow(ctx, p.userId, p))))
        .filter((row) => row !== null)
        .sort(byName);
    };

    return {
      clan: { _id: clan._id, name: clan.name },
      verified: await read("verified"),
      pending: await read("pending_verification"),
    };
  },
});

/**
 * Pastoral's dashboard (spec 0029, AC-20; SRS 4.12.3): five cards. Each card
 * is null when it has nothing to say, so the page shows an empty state
 * rather than zeros. Null without Pastoral authority.
 */
export const getPastoralDashboard = query({
  args: {},
  handler: async (ctx) => {
    if (!(await getPastoralAuthorityOrNull(ctx))) return null;
    const now = Date.now();
    const since = now - PASTORAL_DASHBOARD_WINDOW_DAYS * DAY_MS;

    // 1. The inbox: the last seven days, hidden items left out.
    const items = (
      await ctx.db
        .query("radioInboxItems")
        .withIndex("by_createdAt", (q) => q.gte("createdAt", since))
        .collect()
    ).filter((item) => item.hiddenAt === undefined);
    const prayerRequests = items.filter((i) => i.type === "prayer_request").length;
    const inbox =
      items.length === 0
        ? null
        : {
            prayerRequests,
            testimonies: items.length - prayerRequests,
            awaitingPrayer: items.filter(
              (i) => i.type === "prayer_request" && i.prayedForAt === undefined
            ).length,
          };

    // 2. The themes on Home now, and the next month warning (AC-5).
    const [annual, monthly, gap] = await Promise.all([
      currentForScope(ctx, "annual", now),
      currentForScope(ctx, "monthly", now),
      nextMonthThemeGap(ctx, now),
    ]);
    const themes = {
      annual: annual ? { title: annual.title, scriptureReference: annual.scriptureReference } : null,
      monthly: monthly
        ? { title: monthly.title, scriptureReference: monthly.scriptureReference }
        : null,
      nextMonthMissing: gap.missing ? gap.label : null,
    };

    // 3. Departments and clans without leaders. Paused departments don't count.
    const departments = await ctx.db.query("departments").withIndex("by_order").collect();
    const departmentsWithoutHod: string[] = [];
    for (const department of departments) {
      if (PAUSED.includes(department.name)) continue;
      const hod = await ctx.db
        .query("roleAssignments")
        .withIndex("by_departmentId", (q) => q.eq("departmentId", department._id))
        .filter((q) =>
          q.and(q.eq(q.field("roleType"), "hod"), q.eq(q.field("status"), "active"))
        )
        .first();
      if (!hod) departmentsWithoutHod.push(department.name);
    }
    const clans = await ctx.db.query("clans").withIndex("by_order").collect();
    const clansWithoutElder: string[] = [];
    for (const clan of clans) {
      const elder = await ctx.db
        .query("roleAssignments")
        .withIndex("by_clanId", (q) => q.eq("clanId", clan._id))
        .filter((q) =>
          q.and(q.eq(q.field("roleType"), "clan_elder"), q.eq(q.field("status"), "active"))
        )
        .first();
      if (!elder) clansWithoutElder.push(clan.name);
    }
    const leaderless =
      departmentsWithoutHod.length === 0 && clansWithoutElder.length === 0
        ? null
        : { departments: departmentsWithoutHod, clans: clansWithoutElder };

    // 4. Membership totals.
    const count = async (status: Doc<"memberProfiles">["profileStatus"]) =>
      (
        await ctx.db
          .query("memberProfiles")
          .withIndex("by_profileStatus", (q) => q.eq("profileStatus", status))
          .collect()
      ).length;
    const totals = {
      verified: await count("verified"),
      pending: await count("pending_verification"),
      sentBack: await count("sent_back"),
    };
    const membership = totals.verified + totals.pending + totals.sentBack === 0 ? null : totals;

    // 5. Last week's listening: broadcasts that started in the window.
    const broadcasts = await ctx.db
      .query("radioBroadcasts")
      .withIndex("by_startsAt", (q) => q.gte("startsAt", since).lte("startsAt", now))
      .collect();
    const listeners = new Set<Id<"users">>();
    let seconds = 0;
    for (const broadcast of broadcasts) {
      const stretches = await ctx.db
        .query("listeningSessions")
        .withIndex("by_broadcastId", (q) => q.eq("broadcastId", broadcast._id))
        .collect();
      for (const stretch of stretches) {
        listeners.add(stretch.userId);
        seconds += stretch.seconds;
      }
    }
    const listening =
      listeners.size === 0
        ? null
        : { uniqueListeners: listeners.size, hours: Math.round((seconds / 3600) * 10) / 10 };

    return { inbox, themes, leaderless, membership, listening };
  },
});
