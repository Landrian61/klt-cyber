import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import {
  ACTIVITY_DESCRIPTION_MAX_LENGTH,
  ACTIVITY_LOCATION_MAX_LENGTH,
  ACTIVITY_TITLE_MAX_LENGTH,
  CANCELLATION_REASON_MAX_LENGTH,
  CLAN_LISTENING_DAYS,
  GROUP_MESSAGE_MAX_LENGTH,
  GROUP_MESSAGE_PAGE_SIZE,
} from "@klt-cyber/shared";
import { getCurrentUser, getActiveRoles, isActiveSystemAdmin, logActivity } from "./lib/authz";
import { getClanAccessOrNull, requireClanAccess } from "./lib/clanAccess";
import { notificationCommon } from "./lib/reminders";
import { resolveMediaUrl } from "./lib/media";
import {
  cancelDayBeforeReminder,
  churchLocalDate,
  churchLocalRange,
  churchLocalTime,
  requireWithin,
  scheduleDayBeforeReminder,
} from "./lib/activitySchedule";

/**
 * The clan elder's portal (spec 0031, SRS 4.3.2): Members, Messages,
 * Activities and Listening for one clan. Super T lives in convex/superT.ts.
 *
 * Every read resolves to null, and every write throws, for anyone who is not
 * this clan's active elder or a System Admin (AC-25). Messages and activities
 * write the same `groupMessages` and `groupActivities` rows spec 0010 built for
 * clans, so the app shows them with no change of its own.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const ANONYMIZED_NAME = "A former member";

function fullName(first?: string | null, last?: string | null): string {
  return `${first ?? ""} ${last ?? ""}`.trim() || ANONYMIZED_NAME;
}

/**
 * The hub's clan tiles (AC-1, AC-2): the clans the caller leads, or every clan
 * for a System Admin, in clan order.
 */
export const listMyClans = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (!user) return null;
    const clans = await ctx.db.query("clans").withIndex("by_order").collect();
    if (await isActiveSystemAdmin(ctx, user._id)) {
      return clans.map((c) => ({ _id: c._id, name: c.name }));
    }
    const roles = await getActiveRoles(ctx, user._id);
    const led = new Set(
      roles.filter((r) => r.roleType === "clan_elder" && r.clanId).map((r) => r.clanId)
    );
    return clans.filter((c) => led.has(c._id)).map((c) => ({ _id: c._id, name: c.name }));
  },
});

/** The portal's gate and header: the clan and the caller's standing (AC-1). */
export const getClanContext = query({
  args: { clanId: v.id("clans") },
  handler: async (ctx, { clanId }) => {
    const access = await getClanAccessOrNull(ctx, clanId);
    if (!access) return null;
    return {
      clan: { _id: access.clan._id, name: access.clan.name },
      standing: access.standing,
    };
  },
});

// ── Members (AC-4, AC-5) ──────────────────────────────────────────────────

const STATUS_ORDER: Record<Doc<"memberProfiles">["profileStatus"], number> = {
  verified: 0,
  pending_verification: 1,
  sent_back: 2,
};

async function clanProfiles(ctx: QueryCtx, clanId: Id<"clans">) {
  const statuses = ["verified", "pending_verification", "sent_back"] as const;
  const perStatus = await Promise.all(
    statuses.map((status) =>
      ctx.db
        .query("memberProfiles")
        .withIndex("by_clanId_profileStatus", (q) =>
          q.eq("clanId", clanId).eq("profileStatus", status)
        )
        .collect()
    )
  );
  return perStatus.flat();
}

export const listMembers = query({
  args: { clanId: v.id("clans") },
  handler: async (ctx, { clanId }) => {
    if (!(await getClanAccessOrNull(ctx, clanId))) return null;
    const profiles = await clanProfiles(ctx, clanId);
    const rows = await Promise.all(
      profiles.map(async (p) => {
        const user = await ctx.db.get(p.userId);
        if (!user || user.deletedAt !== undefined) return null;
        return {
          userId: p.userId,
          name: fullName(p.firstName, p.lastName),
          photoUrl: (await resolveMediaUrl(p.photoUrl)) ?? null,
          phone: p.phone ?? null,
          status: p.profileStatus,
        };
      })
    );
    return rows
      .filter((r): r is NonNullable<typeof r> => r !== null)
      .sort(
        (a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || a.name.localeCompare(b.name)
      );
  },
});

/**
 * One member's profile for their elder (AC-5). Whatever their directory
 * sharing setting says, because the SRS gives the elder full profiles; but
 * next of kin, address, the mentorship proof and Administration's review notes
 * stay with Administration, so this is an allow-list, never the raw row.
 */
export const getMemberProfile = query({
  args: { clanId: v.id("clans"), userId: v.id("users") },
  handler: async (ctx, { clanId, userId }) => {
    if (!(await getClanAccessOrNull(ctx, clanId))) return null;
    const [profile, user] = await Promise.all([
      ctx.db
        .query("memberProfiles")
        .withIndex("by_userId", (q) => q.eq("userId", userId))
        .unique(),
      ctx.db.get(userId),
    ]);
    // Only the clan's own members can be opened through the clan.
    if (!profile || profile.clanId !== clanId) return null;
    if (!user || user.deletedAt !== undefined) return null;

    const spouse = profile.spouseUserId ? await ctx.db.get(profile.spouseUserId) : null;
    const children = await ctx.db
      .query("children")
      .withIndex("by_parentUserId", (q) => q.eq("parentUserId", userId))
      .collect();

    return {
      userId,
      name: fullName(profile.firstName, profile.lastName),
      firstName: profile.firstName,
      middleName: profile.middleName ?? null,
      lastName: profile.lastName,
      email: user.email,
      phone: profile.phone ?? null,
      photoUrl: (await resolveMediaUrl(profile.photoUrl)) ?? null,
      sex: profile.sex,
      dateOfBirth: profile.dateOfBirth ?? null,
      maritalStatus: profile.maritalStatus,
      spouseName: spouse
        ? fullName(spouse.firstName, spouse.lastName)
        : (profile.spouseNameUnlinked ?? null),
      shortBio: profile.shortBio ?? null,
      joinDate: profile.joinDate ?? null,
      occupation: profile.occupation ?? null,
      industry: profile.industry ?? null,
      employer: profile.employer ?? null,
      skills: profile.skills ?? [],
      mentorshipStatus: profile.mentorshipStatus,
      status: profile.profileStatus,
      verifiedAt: profile.verifiedAt ?? null,
      children: children.map((c) => ({ name: c.name, dateOfBirth: c.dateOfBirth ?? null })),
    };
  },
});

// ── Messages (AC-6, AC-7) ─────────────────────────────────────────────────

export const sendMessage = mutation({
  args: { clanId: v.id("clans"), body: v.string(), imageKey: v.optional(v.string()) },
  handler: async (ctx, { clanId, body, imageKey }) => {
    const { user, clan } = await requireClanAccess(ctx, clanId);
    const trimmed = body.trim();
    if (trimmed === "") throw new Error("A message needs something in it");
    if (trimmed.length > GROUP_MESSAGE_MAX_LENGTH) {
      throw new Error(`A message can be at most ${GROUP_MESSAGE_MAX_LENGTH} characters`);
    }

    const messageId = await ctx.db.insert("groupMessages", {
      body: trimmed,
      ...(imageKey ? { imageUrl: imageKey } : {}),
      owner: { type: "clan", clanId },
      sentBy: user._id,
    });

    await logActivity(ctx, {
      actorUserId: user._id,
      action: "clan.message_sent",
      targetType: "groupMessages",
      targetId: messageId,
      // The text stays off the audit row (AC-26).
      metadata: { clanId, length: trimmed.length, hasImage: imageKey !== undefined },
    });

    // N27. The clan audience is verified clan members only.
    await ctx.scheduler.runAfter(0, internal.notifications.dispatch, {
      title: clan.name,
      body: trimmed.length > 140 ? `${trimmed.slice(0, 137)}…` : trimmed,
      ...notificationCommon({
        audience: { type: "clan", clanId },
        deepLink: { type: "groupMessage", id: messageId },
        createdBy: user._id,
        imageUrl: imageKey,
        kind: "N27",
      }),
    });

    return { messageId };
  },
});

export const listMessages = query({
  args: {
    clanId: v.id("clans"),
    before: v.optional(v.number()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, { clanId, before, limit }) => {
    if (!(await getClanAccessOrNull(ctx, clanId))) return null;
    const page = Math.min(limit ?? GROUP_MESSAGE_PAGE_SIZE, GROUP_MESSAGE_PAGE_SIZE);
    const rows = await ctx.db
      .query("groupMessages")
      .withIndex("by_clan", (q) =>
        before === undefined
          ? q.eq("owner.clanId", clanId)
          : q.eq("owner.clanId", clanId).lt("_creationTime", before)
      )
      .filter((q) => q.eq(q.field("deletedAt"), undefined))
      .order("desc")
      .take(page + 1);
    const items = rows.slice(0, page);

    return {
      messages: await Promise.all(
        items.map(async (r) => {
          const sender = await ctx.db.get(r.sentBy);
          return {
            _id: r._id,
            body: r.body,
            imageUrl: (await resolveMediaUrl(r.imageUrl)) ?? null,
            sentAt: r._creationTime,
            senderName: fullName(sender?.firstName, sender?.lastName),
          };
        })
      ),
      nextBefore:
        rows.length > page ? (items[items.length - 1]?._creationTime ?? null) : null,
    };
  },
});

export const deleteMessage = mutation({
  args: { messageId: v.id("groupMessages") },
  handler: async (ctx, { messageId }) => {
    const message = await ctx.db.get(messageId);
    if (!message) throw new Error("That message could not be found");
    if (message.owner.type !== "clan") {
      throw new Error("That message does not belong to a clan");
    }
    // Authorize before the already-deleted return, so ids can't be probed.
    const { user } = await requireClanAccess(ctx, message.owner.clanId);
    if (message.deletedAt !== undefined) return { ok: true as const, alreadyDeleted: true };

    await ctx.db.patch(messageId, { deletedAt: Date.now(), deletedBy: user._id });
    await logActivity(ctx, {
      actorUserId: user._id,
      action: "clan.message_deleted",
      targetType: "groupMessages",
      targetId: messageId,
      metadata: { clanId: message.owner.clanId, sentBy: message.sentBy },
    });
    return { ok: true as const, alreadyDeleted: false };
  },
});

// ── Activities (AC-8 to AC-11) ────────────────────────────────────────────

async function notifyClan(
  ctx: MutationCtx,
  activity: { _id: Id<"groupActivities">; coverImageUrl?: string },
  clanId: Id<"clans">,
  actorId: Id<"users">,
  title: string,
  body: string
) {
  // N28: created, changed in a way members act on, cancelled.
  await ctx.scheduler.runAfter(0, internal.notifications.dispatch, {
    title,
    body,
    ...notificationCommon({
      audience: { type: "clan", clanId },
      deepLink: { type: "activity", id: activity._id },
      createdBy: actorId,
      imageUrl: activity.coverImageUrl,
      kind: "N28",
    }),
  });
}

function requireTitle(raw: string): string {
  const title = raw.trim();
  if (title === "") throw new Error("An activity needs a title");
  if (title.length > ACTIVITY_TITLE_MAX_LENGTH) {
    throw new Error(`A title can be at most ${ACTIVITY_TITLE_MAX_LENGTH} characters`);
  }
  return title;
}

export const createActivity = mutation({
  args: {
    clanId: v.id("clans"),
    title: v.string(),
    date: v.string(),
    startTime: v.string(),
    endTime: v.string(),
    location: v.optional(v.string()),
    description: v.optional(v.string()),
    imageKey: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { user } = await requireClanAccess(ctx, args.clanId);
    const title = requireTitle(args.title);
    const location = requireWithin(args.location, ACTIVITY_LOCATION_MAX_LENGTH, "location");
    const description = requireWithin(
      args.description,
      ACTIVITY_DESCRIPTION_MAX_LENGTH,
      "description"
    );
    const { startDateTime, endDateTime } = churchLocalRange(
      args.date,
      args.startTime,
      args.endTime
    );

    const now = Date.now();
    const activityId = await ctx.db.insert("groupActivities", {
      title,
      ...(description ? { description } : {}),
      startDateTime,
      endDateTime,
      ...(location ? { location } : {}),
      ...(args.imageKey ? { coverImageUrl: args.imageKey } : {}),
      owner: { type: "clan", clanId: args.clanId },
      createdBy: user._id,
      createdAt: now,
      updatedAt: now,
    });
    const jobId = await scheduleDayBeforeReminder(ctx, activityId, startDateTime);
    if (jobId) await ctx.db.patch(activityId, { dayBeforeReminderJobId: jobId });

    await logActivity(ctx, {
      actorUserId: user._id,
      action: "clan.activity_created",
      targetType: "groupActivities",
      targetId: activityId,
      metadata: { clanId: args.clanId, title, startDateTime },
    });
    await notifyClan(
      ctx,
      { _id: activityId, coverImageUrl: args.imageKey },
      args.clanId,
      user._id,
      `New: ${title}`,
      location ? `${title} has been scheduled, at ${location}.` : `${title} has been scheduled.`
    );
    return { activityId };
  },
});

async function requireClanActivity(ctx: MutationCtx, activityId: Id<"groupActivities">) {
  const activity = await ctx.db.get(activityId);
  if (!activity) throw new Error("That activity could not be found");
  if (activity.owner.type !== "clan") throw new Error("That activity does not belong to a clan");
  const clanId = activity.owner.clanId;
  const { user } = await requireClanAccess(ctx, clanId);
  return { activity, clanId, user };
}

export const updateActivity = mutation({
  args: {
    activityId: v.id("groupActivities"),
    title: v.optional(v.string()),
    date: v.optional(v.string()),
    startTime: v.optional(v.string()),
    endTime: v.optional(v.string()),
    location: v.optional(v.string()),
    description: v.optional(v.string()),
    imageKey: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { activity, clanId, user } = await requireClanActivity(ctx, args.activityId);
    if (activity.cancelledAt !== undefined) {
      throw new Error("A cancelled activity cannot be edited");
    }

    const fields: Partial<Doc<"groupActivities">> = { updatedAt: Date.now() };
    if (args.title !== undefined) fields.title = requireTitle(args.title);
    if (args.description !== undefined) {
      fields.description = requireWithin(
        args.description,
        ACTIVITY_DESCRIPTION_MAX_LENGTH,
        "description"
      );
    }
    if (args.location !== undefined) {
      fields.location = requireWithin(args.location, ACTIVITY_LOCATION_MAX_LENGTH, "location");
    }
    if (args.imageKey !== undefined) {
      fields.coverImageUrl = args.imageKey.trim() === "" ? undefined : args.imageKey;
    }
    if (args.date !== undefined || args.startTime !== undefined || args.endTime !== undefined) {
      const { startDateTime, endDateTime } = churchLocalRange(
        args.date ?? churchLocalDate(activity.startDateTime),
        args.startTime ?? churchLocalTime(activity.startDateTime),
        args.endTime ?? churchLocalTime(activity.endDateTime)
      );
      fields.startDateTime = startDateTime;
      fields.endDateTime = endDateTime;
    }

    const startMoved =
      fields.startDateTime !== undefined && fields.startDateTime !== activity.startDateTime;
    const locationMoved = args.location !== undefined && fields.location !== activity.location;

    if (startMoved) {
      await cancelDayBeforeReminder(ctx, activity);
      fields.dayBeforeReminderJobId = await scheduleDayBeforeReminder(
        ctx,
        activity._id,
        fields.startDateTime as number
      );
    }
    await ctx.db.patch(activity._id, fields);

    const title = fields.title ?? activity.title;
    await logActivity(ctx, {
      actorUserId: user._id,
      action: "clan.activity_updated",
      targetType: "groupActivities",
      targetId: activity._id,
      metadata: { clanId, title, movedStart: startMoved, movedLocation: locationMoved },
    });

    // Only what members act on is announced (AC-9).
    if (startMoved || locationMoved) {
      await notifyClan(
        ctx,
        { _id: activity._id, coverImageUrl: fields.coverImageUrl ?? activity.coverImageUrl },
        clanId,
        user._id,
        `Changed: ${title}`,
        startMoved
          ? `${title} has been moved. Check the new time in the app.`
          : `${title} has a new location${fields.location ? `: ${fields.location}` : ""}.`
      );
    }
    return { ok: true as const, notified: startMoved || locationMoved };
  },
});

export const cancelActivity = mutation({
  args: { activityId: v.id("groupActivities"), reason: v.optional(v.string()) },
  handler: async (ctx, { activityId, reason }) => {
    const { activity, clanId, user } = await requireClanActivity(ctx, activityId);
    if (activity.cancelledAt !== undefined) throw new Error("That activity is already cancelled");
    const cancellationReason = requireWithin(reason, CANCELLATION_REASON_MAX_LENGTH, "reason");

    await ctx.db.patch(activityId, {
      cancelledAt: Date.now(),
      cancelledBy: user._id,
      ...(cancellationReason ? { cancellationReason } : {}),
      dayBeforeReminderJobId: undefined,
      updatedAt: Date.now(),
    });
    await cancelDayBeforeReminder(ctx, activity);

    await logActivity(ctx, {
      actorUserId: user._id,
      action: "clan.activity_cancelled",
      targetType: "groupActivities",
      targetId: activityId,
      metadata: { clanId, title: activity.title, hadReason: cancellationReason !== undefined },
    });
    await notifyClan(
      ctx,
      activity,
      clanId,
      user._id,
      `Cancelled: ${activity.title}`,
      cancellationReason
        ? `${activity.title} is off. ${cancellationReason}`
        : `${activity.title} is off.`
    );
    return { ok: true as const };
  },
});

/**
 * The clan's activities that overlap a window, soonest first. `now` comes from
 * the client so a live query can drop a cancelled activity once it has ended.
 */
export const listActivities = query({
  args: { clanId: v.id("clans"), from: v.number(), to: v.number(), now: v.number() },
  handler: async (ctx, { clanId, from, to, now }) => {
    if (!(await getClanAccessOrNull(ctx, clanId))) return null;
    const rows = await ctx.db
      .query("groupActivities")
      .withIndex("by_clan_start", (q) => q.eq("owner.clanId", clanId).lte("startDateTime", to))
      .collect();
    const visible = rows.filter(
      (a) =>
        a.endDateTime >= from && !(a.cancelledAt !== undefined && a.endDateTime < now)
    );
    visible.sort((a, b) => a.startDateTime - b.startDateTime);
    return await Promise.all(
      visible.map(async (a) => ({
        _id: a._id,
        title: a.title,
        description: a.description ?? null,
        location: a.location ?? null,
        startDateTime: a.startDateTime,
        endDateTime: a.endDateTime,
        date: churchLocalDate(a.startDateTime),
        startTime: churchLocalTime(a.startDateTime),
        endTime: churchLocalTime(a.endDateTime),
        coverImageUrl: (await resolveMediaUrl(a.coverImageUrl)) ?? null,
        // The stored key, which the edit form hands back unchanged.
        imageKey: a.coverImageUrl ?? null,
        cancelled: a.cancelledAt !== undefined,
        cancellationReason: a.cancellationReason ?? null,
        past: a.endDateTime < now,
      }))
    );
  },
});

// ── Listening (AC-12) ─────────────────────────────────────────────────────

async function broadcastName(ctx: QueryCtx, b: Doc<"radioBroadcasts">): Promise<string> {
  if (b.programId) {
    const program = await ctx.db.get(b.programId);
    if (program) return program.name;
  }
  return b.oneOffName ?? "Broadcast";
}

/** Broadcasts of the last 30 days that have started, newest first. */
export const listRecentBroadcasts = query({
  args: { clanId: v.id("clans"), now: v.number() },
  handler: async (ctx, { clanId, now }) => {
    if (!(await getClanAccessOrNull(ctx, clanId))) return null;
    const rows = await ctx.db
      .query("radioBroadcasts")
      .withIndex("by_startsAt", (q) =>
        q.gte("startsAt", now - CLAN_LISTENING_DAYS * DAY_MS).lte("startsAt", now)
      )
      .order("desc")
      .collect();
    const aired = rows.filter((b) => b.status !== "cancelled");
    return await Promise.all(
      aired.map(async (b) => ({
        _id: b._id,
        name: await broadcastName(ctx, b),
        startsAt: b.startsAt,
        endsAt: b.endsAt,
      }))
    );
  },
});

/**
 * Which of the clan's verified members listened to one broadcast in the app,
 * and for how long, most first. Only in-app listening is ever recorded, so
 * that is all this can show (R1-08).
 */
export const getBroadcastListening = query({
  args: { clanId: v.id("clans"), broadcastId: v.id("radioBroadcasts") },
  handler: async (ctx, { clanId, broadcastId }) => {
    if (!(await getClanAccessOrNull(ctx, clanId))) return null;
    const broadcast = await ctx.db.get(broadcastId);
    if (!broadcast) return null;

    const members = await ctx.db
      .query("memberProfiles")
      .withIndex("by_clanId_profileStatus", (q) =>
        q.eq("clanId", clanId).eq("profileStatus", "verified")
      )
      .collect();
    const memberById = new Map(members.map((m) => [m.userId, m]));

    const sessions = await ctx.db
      .query("listeningSessions")
      .withIndex("by_broadcastId", (q) => q.eq("broadcastId", broadcastId))
      .collect();
    const seconds = new Map<Id<"users">, number>();
    for (const s of sessions) {
      if (!memberById.has(s.userId)) continue;
      seconds.set(s.userId, (seconds.get(s.userId) ?? 0) + s.seconds);
    }

    const listeners = [...seconds.entries()]
      .filter(([, total]) => total > 0)
      .map(([userId, total]) => {
        const m = memberById.get(userId) as Doc<"memberProfiles">;
        return {
          userId,
          name: fullName(m.firstName, m.lastName),
          minutes: Math.max(1, Math.round(total / 60)),
        };
      })
      .sort((a, b) => b.minutes - a.minutes || a.name.localeCompare(b.name));

    return {
      broadcast: { _id: broadcast._id, name: await broadcastName(ctx, broadcast), startsAt: broadcast.startsAt },
      listeners,
      memberCount: members.length,
    };
  },
});
