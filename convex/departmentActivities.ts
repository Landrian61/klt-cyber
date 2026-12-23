import { internalMutation, mutation, query } from "./_generated/server";
import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import {
  ACTIVITY_DESCRIPTION_MAX_LENGTH,
  ACTIVITY_LOCATION_MAX_LENGTH,
  ACTIVITY_TITLE_MAX_LENGTH,
  CANCELLATION_REASON_MAX_LENGTH,
} from "@klt-cyber/shared";
import {
  getAdministrationAuthorityOrNull,
  getCurrentUser,
  logActivity,
  departmentCapabilities,
  requireDepartmentCapability,
  resolveDepartmentShellRole,
} from "./lib/authz";
import { notificationCommon } from "./lib/reminders";
import { audienceOf } from "./lib/eventAudience";
import { listGroupActivitiesInRange } from "./lib/plannerRange";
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
 * A department's own dated activities: the authoring side of the contract
 * spec 0010 built the member-facing reads against (spec 0012, S4-01 to S4-04).
 *
 * Writes `groupActivities` rows owned by one department, so the moment an HOD
 * schedules something it appears in that department's members' merged upcoming
 * list and "My groups" on their phones, with no mobile change at all.
 */

/**
 * The day-before reminder, re-checked at fire time (AC-24).
 *
 * Three guards, and each closes a real gap: the activity may have been deleted,
 * it may have been cancelled after the job was queued, and its start may have
 * moved — in which case a job queued against the old start is stale and the new
 * start has a job of its own. Checking here rather than at schedule time makes
 * the guarantee unconditional: no sequence of edits and scheduler timing can
 * deliver a reminder for something that is not happening.
 *
 * The audience resolves inside `dispatch`, at this moment, so a member added to
 * the roster after the activity was scheduled is included.
 */
export const deliverDayBeforeReminder = internalMutation({
  args: {
    activityId: v.id("groupActivities"),
    expectedStart: v.number(),
  },
  handler: async (ctx, { activityId, expectedStart }) => {
    const activity = await ctx.db.get(activityId);
    if (!activity) return { delivered: false as const, reason: "gone" };
    if (activity.cancelledAt !== undefined) {
      return { delivered: false as const, reason: "cancelled" };
    }
    if (activity.startDateTime !== expectedStart) {
      return { delivered: false as const, reason: "rescheduled" };
    }
    // A clan activity (spec 0031, AC-10) is reminded the same way, to the
    // clan's verified members, under its own notification id.
    const isClan = activity.owner.type === "clan";
    const audience =
      activity.owner.type === "clan"
        ? { type: "clan" as const, clanId: activity.owner.clanId }
        : { type: "department" as const, departmentId: activity.owner.departmentId };

    await ctx.scheduler.runAfter(0, internal.notifications.dispatch, {
      title: `Tomorrow: ${activity.title}`,
      body: activity.location
        ? `${activity.title} is tomorrow, at ${activity.location}.`
        : `${activity.title} is tomorrow.`,
      ...notificationCommon({
        audience,
        deepLink: { type: "activity", id: activityId },
        createdBy: activity.createdBy,
        imageUrl: activity.coverImageUrl,
        kind: isClan ? "N28" : "N23",
      }),
    });

    return { delivered: true as const };
  },
});

/**
 * Tell the department's verified roster that something has changed (N22).
 *
 * Deliberately not called for every edit. AC-23 draws the line at what a member
 * has to act on: the date, the time, the place, or the whole thing being called
 * off. Fixing a typo in the title or swapping the picture notifies nobody,
 * because a push that says nothing new teaches people to ignore pushes.
 */
async function notifyRoster(
  ctx: MutationCtx,
  activity: { _id: Id<"groupActivities">; title: string; coverImageUrl?: string },
  departmentId: Id<"departments">,
  actorId: Id<"users">,
  title: string,
  body: string
) {
  await ctx.scheduler.runAfter(0, internal.notifications.dispatch, {
    title,
    body,
    ...notificationCommon({
      audience: { type: "department", departmentId },
      deepLink: { type: "activity", id: activity._id },
      createdBy: actorId,
      imageUrl: activity.coverImageUrl,
      kind: "N22",
    }),
  });
}

export const createActivity = mutation({
  args: {
    departmentId: v.id("departments"),
    title: v.string(),
    date: v.string(), // YYYY-MM-DD, read as Kampala local
    startTime: v.string(), // HH:MM, read as Kampala local
    endTime: v.string(), // HH:MM, read as Kampala local
    location: v.optional(v.string()),
    description: v.optional(v.string()),
    imageKey: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const { actor } = await requireDepartmentCapability(
      ctx,
      args.departmentId,
      "createActivity"
    );

    const title = args.title.trim();
    if (title === "") throw new Error("An activity needs a title");
    if (title.length > ACTIVITY_TITLE_MAX_LENGTH) {
      throw new Error(
        `A title can be at most ${ACTIVITY_TITLE_MAX_LENGTH} characters`
      );
    }
    const location = requireWithin(
      args.location,
      ACTIVITY_LOCATION_MAX_LENGTH,
      "location"
    );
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
      owner: { type: "department", departmentId: args.departmentId },
      createdBy: actor._id,
      createdAt: now,
      updatedAt: now,
    });

    const jobId = await scheduleDayBeforeReminder(ctx, activityId, startDateTime);
    if (jobId) await ctx.db.patch(activityId, { dayBeforeReminderJobId: jobId });

    await logActivity(ctx, {
      actorUserId: actor._id,
      action: "department.activity_created",
      targetType: "groupActivities",
      targetId: activityId,
      departmentId: args.departmentId,
      metadata: { title, startDateTime },
    });

    await notifyRoster(
      ctx,
      { _id: activityId, title, coverImageUrl: args.imageKey },
      args.departmentId,
      actor._id,
      `New: ${title}`,
      location
        ? `${title} has been scheduled, at ${location}.`
        : `${title} has been scheduled.`
    );

    return { activityId };
  },
});

/** The activity being edited, with its department resolved and the caller gated. */
async function requireDepartmentActivity(
  ctx: MutationCtx,
  activityId: Id<"groupActivities">,
  capability: "editActivity" | "cancelActivity"
) {
  const activity = await ctx.db.get(activityId);
  if (!activity) throw new Error("That activity could not be found");
  if (activity.owner.type !== "department") {
    throw new Error("That activity does not belong to a department");
  }
  const departmentId = activity.owner.departmentId;
  const { actor } = await requireDepartmentCapability(ctx, departmentId, capability);
  return { activity, departmentId, actor };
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
    const { activity, departmentId, actor } = await requireDepartmentActivity(
      ctx,
      args.activityId,
      "editActivity"
    );
    if (activity.cancelledAt !== undefined) {
      throw new Error("A cancelled activity cannot be edited");
    }

    const fields: Partial<Doc<"groupActivities">> = { updatedAt: Date.now() };

    if (args.title !== undefined) {
      const title = args.title.trim();
      if (title === "") throw new Error("An activity needs a title");
      if (title.length > ACTIVITY_TITLE_MAX_LENGTH) {
        throw new Error(
          `A title can be at most ${ACTIVITY_TITLE_MAX_LENGTH} characters`
        );
      }
      fields.title = title;
    }
    if (args.description !== undefined) {
      fields.description = requireWithin(
        args.description,
        ACTIVITY_DESCRIPTION_MAX_LENGTH,
        "description"
      );
    }
    if (args.location !== undefined) {
      fields.location = requireWithin(
        args.location,
        ACTIVITY_LOCATION_MAX_LENGTH,
        "location"
      );
    }
    if (args.imageKey !== undefined) {
      fields.coverImageUrl = args.imageKey.trim() === "" ? undefined : args.imageKey;
    }

    // The date and the two times move together: the row stores instants, and a
    // new time on the old date is still a new instant.
    const movedWhen =
      args.date !== undefined ||
      args.startTime !== undefined ||
      args.endTime !== undefined;
    if (movedWhen) {
      const previous = {
        date: churchLocalDate(activity.startDateTime),
        start: churchLocalTime(activity.startDateTime),
        end: churchLocalTime(activity.endDateTime),
      };
      const { startDateTime, endDateTime } = churchLocalRange(
        args.date ?? previous.date,
        args.startTime ?? previous.start,
        args.endTime ?? previous.end
      );
      fields.startDateTime = startDateTime;
      fields.endDateTime = endDateTime;
    }

    const startMoved =
      fields.startDateTime !== undefined &&
      fields.startDateTime !== activity.startDateTime;
    const locationMoved =
      args.location !== undefined && fields.location !== activity.location;

    // Move the reminder with the start time, rather than leaving a job queued
    // against the old one. The old job is cancelled and a new one queued; even
    // if the old one somehow still fires, its start-time check fails (AC-24).
    if (startMoved) {
      await cancelDayBeforeReminder(ctx, activity);
      const jobId = await scheduleDayBeforeReminder(
        ctx,
        activity._id,
        fields.startDateTime as number
      );
      fields.dayBeforeReminderJobId = jobId;
    }

    await ctx.db.patch(activity._id, fields);

    const title = fields.title ?? activity.title;

    // convex/AGENTS.md asks for an audit row on every consequential state
    // change, and moving a service's date, time or place is about as
    // consequential as this department gets. Deliberately NOT in
    // DEPARTMENT_FEED_ACTIONS: AC-35 fixes what the dashboard feed shows, and
    // it names created and cancelled only, so this stays audit trail rather
    // than becoming a feed row.
    await logActivity(ctx, {
      actorUserId: actor._id,
      action: "department.activity_updated",
      targetType: "groupActivities",
      targetId: activity._id,
      departmentId,
      metadata: {
        title,
        movedStart: startMoved,
        movedLocation: locationMoved,
        ...(startMoved ? { startDateTime: fields.startDateTime } : {}),
      },
    });

    // Only a change a member has to act on is announced (AC-23).
    if (startMoved || locationMoved) {
      await notifyRoster(
        ctx,
        { _id: activity._id, title, coverImageUrl: fields.coverImageUrl ?? activity.coverImageUrl },
        departmentId,
        actor._id,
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
  args: {
    activityId: v.id("groupActivities"),
    reason: v.optional(v.string()),
  },
  handler: async (ctx, { activityId, reason }) => {
    const { activity, departmentId, actor } = await requireDepartmentActivity(
      ctx,
      activityId,
      "cancelActivity"
    );
    if (activity.cancelledAt !== undefined) {
      throw new Error("That activity is already cancelled");
    }

    const cancellationReason = requireWithin(
      reason,
      CANCELLATION_REASON_MAX_LENGTH,
      "reason"
    );

    // Cancelling never deletes: the row keeps its place in the list, marked,
    // until its end time passes, which is the same two-state split `events`
    // uses. A member who was coming needs to see that it is off, not find it
    // missing and wonder.
    await ctx.db.patch(activityId, {
      cancelledAt: Date.now(),
      cancelledBy: actor._id,
      ...(cancellationReason ? { cancellationReason } : {}),
      dayBeforeReminderJobId: undefined,
      updatedAt: Date.now(),
    });
    await cancelDayBeforeReminder(ctx, activity);

    await logActivity(ctx, {
      actorUserId: actor._id,
      action: "department.activity_cancelled",
      targetType: "groupActivities",
      targetId: activityId,
      departmentId,
      metadata: { title: activity.title, hadReason: cancellationReason !== undefined },
    });

    await notifyRoster(
      ctx,
      activity,
      departmentId,
      actor._id,
      `Cancelled: ${activity.title}`,
      cancellationReason
        ? `${activity.title} is off. ${cancellationReason}`
        : `${activity.title} is off.`
    );

    return { ok: true as const };
  },
});

/**
 * This department's activities in a window, plus the church-wide events that
 * fall in it, read only (AC-26).
 *
 * `now` is the client's, rounded to the minute: a live query cannot re-evaluate
 * a server side `Date.now()`, so "past" would freeze at subscription time.
 * Letting the client advance `now` is what makes a cancelled activity drop off
 * the list the moment its end time passes, with no server clock involved
 * (AC-25).
 */
export const listForDepartment = query({
  args: {
    departmentId: v.id("departments"),
    from: v.number(),
    to: v.number(),
    now: v.number(),
  },
  handler: async (ctx, { departmentId, from, to, now }) => {
    const user = await getCurrentUser(ctx);
    if (!user) return null;
    // A CAPABILITY, not merely "any shell role". Spec 0015 added `roster` as a
    // fourth shell role holding no shell capability at all, so a truthy role
    // check here would hand a verified Hospitality or Library roster member
    // this department's whole activity list: titles, locations, cancelled
    // flags and cancellation reasons. `createActivity` is the capability the
    // sidebar already keys the Activities link to, so gating on it is what
    // makes the server agree with the navigation rather than quietly allowing
    // more than the interface offers.
    //
    // Null rather than a throw, like every other query behind a live
    // subscription in this shell: a page mounted while an appointment is
    // revoked has to get a value it can render, not an exception inside a
    // mounted `useQuery`.
    const role = await resolveDepartmentShellRole(ctx, user._id, departmentId);
    if (!role) return null;
    const department = await ctx.db.get(departmentId);
    if (!departmentCapabilities(role, department?.name).createActivity) {
      return null;
    }

    const rows = await ctx.db
      .query("groupActivities")
      .withIndex("by_department_start", (q) =>
        q.eq("owner.departmentId", departmentId).gte("startDateTime", from)
      )
      .filter((q) => q.lte(q.field("startDateTime"), to))
      .collect();

    const activities = await Promise.all(
      rows.map(async (a) => ({
        _id: a._id,
        title: a.title,
        description: a.description ?? null,
        startDateTime: a.startDateTime,
        endDateTime: a.endDateTime,
        location: a.location ?? null,
        imageUrl: await resolveMediaUrl(a.coverImageUrl),
        imageKey: a.coverImageUrl ?? null,
        cancelled: a.cancelledAt !== undefined,
        cancellationReason: a.cancellationReason ?? null,
        // Judged against the client's `now`, never a server clock.
        past: a.endDateTime < now,
      }))
    );

    // Church events in the same window, read only: the department plans
    // around them, it does not own them. Every event whose audience covers
    // this department (spec 0021, AC-16): the whole church, everyone serving,
    // or a list naming this department. Filtered on the department being
    // viewed, not the caller's own seats, so a System Admin or a delegate sees
    // the same list.
    const coversDepartment = (event: Doc<"events">) => {
      const audience = audienceOf(event);
      return (
        audience.type !== "departments" ||
        audience.departmentIds.includes(departmentId)
      );
    };
    const eventRows = await ctx.db
      .query("events")
      .withIndex("by_startDateTime", (q) =>
        q.gte("startDateTime", from).lte("startDateTime", to)
      )
      .filter((q) => q.eq(q.field("active"), true))
      .collect();

    return {
      activities: activities.sort((a, b) => a.startDateTime - b.startDateTime),
      churchEvents: eventRows
        .filter(coversDepartment)
        .map((e) => ({
          _id: e._id,
          title: e.title,
          startDateTime: e.startDateTime,
          endDateTime: e.endDateTime,
          location: e.location ?? null,
          cancelled: e.cancelledAt !== undefined,
        }))
        .sort((a, b) => a.startDateTime - b.startDateTime),
    };
  },
});

/**
 * Every department's and clan's activities overlapping a window, with the
 * owner's name (spec 0012 AC-27, widened to clans by spec 0021 AC-21).
 *
 * The same shared helper the Year Planner's `getYearPlannerRange` reads, so
 * the two cannot disagree about which activities fall in a range.
 */
export const listAllForPlanner = query({
  args: { from: v.number(), to: v.number() },
  handler: async (ctx, { from, to }) => {
    if (!(await getAdministrationAuthorityOrNull(ctx))) return null;
    return listGroupActivitiesInRange(ctx, from, to);
  },
});
