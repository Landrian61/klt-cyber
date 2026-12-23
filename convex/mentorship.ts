import { internalMutation, mutation, query } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { ConvexError, v } from "convex/values";
import {
  MENTORSHIP_COPY,
  MENTORSHIP_ERRORS,
  MENTORSHIP_NOTE_MAX,
  MENTORSHIP_REMINDER_MIN_GAP_DAYS,
  needsMentorshipNudge,
} from "@klt-cyber/shared";
import {
  getAdministrationCallerOrNull,
  logActivity,
  requireAdministrationAuthority,
} from "./lib/authz";
import { resolvePhotoUrl } from "./lib/identity";
import { resolveMediaUrl } from "./lib/media";
import { notificationCommon } from "./lib/reminders";
import { displayName } from "./lib/roleNotices";

// Mentorship confirmation and reminders (spec 0030, feature 29). A verified
// member asks from Edit profile (`profile.updateMyProfile`); Administration
// answers here; the monthly reminder runs from `crons.ts`.

const DAY_MS = 24 * 60 * 60 * 1000;

/** Every profile with a request waiting, oldest first (AC-6). */
async function waitingRequests(ctx: Parameters<typeof getAdministrationCallerOrNull>[0]) {
  return await ctx.db
    .query("memberProfiles")
    .withIndex("by_mentorshipRequestedAt", (q) => q.gt("mentorshipRequestedAt", 0))
    .collect();
}

/**
 * The Mentorship page's list (spec 0030, AC-6). Null for anyone without
 * Administration authority, so a live subscription survives sign out and no
 * other department can read it (AC-10).
 */
export const listMentorshipRequests = query({
  args: {},
  handler: async (ctx) => {
    if (!(await getAdministrationCallerOrNull(ctx))) return null;
    const profiles = await waitingRequests(ctx);
    const rows = await Promise.all(
      profiles.map(async (profile) => {
        const [user, clan] = await Promise.all([
          ctx.db.get(profile.userId),
          profile.clanId ? ctx.db.get(profile.clanId) : null,
        ]);
        if (!user || user.deletedAt) return null;
        return {
          profileId: profile._id,
          userId: profile.userId,
          name: displayName(user),
          photoUrl: (await resolvePhotoUrl(profile.photoUrl, user.profilePictureUrl)) ?? null,
          clanName: clan?.name ?? null,
          mentorshipStatus: profile.mentorshipStatus,
          requestedAt: profile.mentorshipRequestedAt!,
          proofUrl: (await resolveMediaUrl(profile.mentorshipProofUrl)) ?? null,
        };
      })
    );
    return rows.filter((row) => row !== null);
  },
});

/** How many requests wait, for the sidebar (AC-6). */
export const countMentorshipRequests = query({
  args: {},
  handler: async (ctx) => {
    if (!(await getAdministrationCallerOrNull(ctx))) return null;
    return (await waitingRequests(ctx)).length;
  },
});

/**
 * The request the reviewer saw, or a refusal when it changed since (AC-9):
 * withdrawn, already answered, or asked again with a new time.
 */
async function requestAsSeen(
  ctx: MutationCtx,
  profileId: Id<"memberProfiles">,
  seenRequestedAt: number
): Promise<Doc<"memberProfiles">> {
  const profile = await ctx.db.get(profileId);
  if (
    !profile ||
    profile.mentorshipRequestedAt === undefined ||
    profile.mentorshipRequestedAt !== seenRequestedAt
  ) {
    throw new ConvexError({ code: MENTORSHIP_ERRORS.REQUEST_CHANGED });
  }
  return profile;
}

/** N08 to the member (AC-7, AC-8). */
async function tellMember(
  ctx: MutationCtx,
  profile: Doc<"memberProfiles">,
  actorId: Id<"users">,
  copy: { title: string; body: string }
) {
  const member = await ctx.db.get(profile.userId);
  if (!member || member.deletedAt) return;
  await ctx.scheduler.runAfter(0, internal.notifications.dispatch, {
    title: copy.title,
    body: copy.body,
    ...notificationCommon({
      audience: { type: "users", userIds: [profile.userId] },
      // The member's own profile, where the status or the note now shows.
      deepLink: { type: "profile", id: profile.userId },
      createdBy: actorId,
      kind: "N08",
    }),
  });
}

/** Confirm a member's completion (spec 0030, AC-7). */
export const confirmMentorship = mutation({
  args: { profileId: v.id("memberProfiles"), seenRequestedAt: v.number() },
  handler: async (ctx, { profileId, seenRequestedAt }) => {
    const actor = await requireAdministrationAuthority(ctx);
    const profile = await requestAsSeen(ctx, profileId, seenRequestedAt);
    const now = Date.now();
    await ctx.db.patch(profile._id, {
      mentorshipStatus: "completed",
      mentorshipRequestedAt: undefined,
      mentorshipReviewNote: undefined,
      mentorshipReviewedAt: now,
      mentorshipReviewedBy: actor._id,
      updatedAt: now,
    });
    await logActivity(ctx, {
      actorUserId: actor._id,
      action: "profile.mentorship_confirmed",
      targetType: "memberProfiles",
      targetId: profile._id,
      metadata: { userId: profile.userId },
    });
    await tellMember(ctx, profile, actor._id, MENTORSHIP_COPY.confirmed);
    return { ok: true as const };
  },
});

/**
 * Say a completion isn't confirmed yet (spec 0030, AC-8). The status stands;
 * the note, if any, stays on the profile for the member to read. The log
 * leaves the note out: it is written to the member, not for the audit trail.
 */
export const declineMentorship = mutation({
  args: {
    profileId: v.id("memberProfiles"),
    seenRequestedAt: v.number(),
    note: v.optional(v.string()),
  },
  handler: async (ctx, { profileId, seenRequestedAt, note }) => {
    const actor = await requireAdministrationAuthority(ctx);
    const trimmed = note?.trim() || undefined;
    if (trimmed && trimmed.length > MENTORSHIP_NOTE_MAX) {
      throw new ConvexError({ code: MENTORSHIP_ERRORS.NOTE_TOO_LONG });
    }
    const profile = await requestAsSeen(ctx, profileId, seenRequestedAt);
    const now = Date.now();
    await ctx.db.patch(profile._id, {
      mentorshipRequestedAt: undefined,
      mentorshipReviewNote: trimmed,
      mentorshipReviewedAt: now,
      mentorshipReviewedBy: actor._id,
      updatedAt: now,
    });
    await logActivity(ctx, {
      actorUserId: actor._id,
      action: "profile.mentorship_declined",
      targetType: "memberProfiles",
      targetId: profile._id,
      metadata: { userId: profile.userId, withNote: trimmed !== undefined },
    });
    await tellMember(ctx, profile, actor._id, MENTORSHIP_COPY.declined(trimmed));
    return { ok: true as const };
  },
});

/**
 * The monthly reminder, N09 (spec 0030, AC-12, AC-13). Everyone the Home card
 * shows to, minus anyone reminded in the last 20 days, so a rerun of the cron
 * or a manual run sends nothing twice. One notice row for the whole audience;
 * the Mentorship mute category drops the push for those who turned it off.
 */
export const sendMentorshipReminders = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const cutoff = now - MENTORSHIP_REMINDER_MIN_GAP_DAYS * DAY_MS;
    const verified = await ctx.db
      .query("memberProfiles")
      .withIndex("by_profileStatus", (q) => q.eq("profileStatus", "verified"))
      .collect();

    const due: Doc<"memberProfiles">[] = [];
    for (const profile of verified) {
      if (!needsMentorshipNudge(profile)) continue;
      if (profile.mentorshipRemindedAt !== undefined && profile.mentorshipRemindedAt > cutoff) {
        continue;
      }
      const user = await ctx.db.get(profile.userId);
      if (!user || user.deletedAt || user.status === "suspended") continue;
      due.push(profile);
    }
    if (due.length === 0) return { sent: 0 };

    for (const profile of due) {
      await ctx.db.patch(profile._id, { mentorshipRemindedAt: now });
    }
    await ctx.scheduler.runAfter(0, internal.notifications.dispatch, {
      title: MENTORSHIP_COPY.reminder.title,
      body: MENTORSHIP_COPY.reminder.body,
      ...notificationCommon({
        audience: { type: "users", userIds: due.map((p) => p.userId) },
        deepLink: { type: "profile", id: "mentorship" },
        kind: "N09",
      }),
    });
    return { sent: due.length };
  },
});
