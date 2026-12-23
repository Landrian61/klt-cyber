import { PushNotifications } from "@convex-dev/expo-push-notifications";
import { components } from "./_generated/api";
import {
  mutation, query, internalMutation,
} from "./_generated/server";
import type { QueryCtx, MutationCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { v } from "convex/values";
import { getCurrentUser, hasPortalAccess, requireUser } from "./lib/authz";
import { resolveMediaUrl } from "./lib/media";
import { mutedUserIds } from "./lib/notificationPreferences";
import {
  HOSPITALITY_DEPARTMENT_NAME,
  LEGACY_NOTIFICATION_CHANNELS,
  LIBRARY_DEPARTMENT_NAME,
  NOTIFICATION_CATALOGUE,
  type MuteCategory,
  type NotificationChannel,
} from "@klt-cyber/shared";
import { getCancellation, parseOccurrenceDate } from "./lib/occurrences";
import { weeklyProgramOccursOn } from "./lib/recurrence";
import { kampalaParts, occurrenceInstant } from "./calendar";
import { notificationAudienceValidator, type NotificationAudience } from "./schema";
import { vNotificationChannel, vNotificationKind } from "./lib/notificationValidators";

// Thin wrapper around @convex-dev/expo-push-notifications, scoped to the
// caller's own identity — every registration/status function below resolves
// `userId` from `ctx.auth` via convex/lib/authz.ts, never from a
// client-supplied argument.
//
// Real component API (verified fresh against node_modules/@convex-dev/expo-
// push-notifications/src/client/index.ts and src/component/{public,schema}.ts
// — the README's names are accurate except for one point): recordToken,
// getStatusForUser, pauseNotificationsForUser, and — note the name —
// unpauseNotificationsForUser (not "resume..."). Batch sending is
// sendPushNotificationBatch(ctx, { notifications: Array<{ userId,
// notification }>, allowUnregisteredTokens? }).
//
// NotificationFields (the per-recipient payload shape, from
// src/component/schema.ts) supports: title, body, data, sound, badge,
// priority, ttl, expiration, subtitle, interruptionLevel, channelId,
// categoryId, mutableContent, _contentAvailable. There is NO richContent/
// image field — Expo's push API itself can carry a rich-content image, but
// this component's schema doesn't expose it, so there is nothing to forward
// an image through. See `dispatch` below for how `imageUrl` is handled given
// that gap.
const pushNotifications = new PushNotifications(components.pushNotifications);

/** Record (or update) the caller's Expo push token. */
export const recordPushNotificationToken = mutation({
  args: { pushToken: v.string() },
  handler: async (ctx, { pushToken }) => {
    const user = await requireUser(ctx);
    await pushNotifications.recordToken(ctx, { userId: user._id, pushToken });
  },
});

/**
 * The caller's app-level push status: whether a token is on file and whether
 * delivery is currently paused. OS-level permission is not Convex's concern —
 * the mobile client combines this with `Notifications.getPermissionsAsync()`
 * to resolve one of never-asked / granted-active / granted-paused / denied.
 *
 * Null (not an error) when unauthenticated, matching `profile.getMyAccount`'s
 * reactive-safe convention — a client subscribed to this query stays
 * subscribed through sign-out rather than crashing mid-teardown.
 */
export const getMyPushStatus = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (!user) return null;
    return await pushNotifications.getStatusForUser(ctx, { userId: user._id });
  },
});

/** Pause push delivery for the caller (e.g. while the app is foregrounded). */
export const pauseMyPushNotifications = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    await pushNotifications.pauseNotificationsForUser(ctx, { userId: user._id });
  },
});

/** Resume push delivery for the caller. */
export const resumeMyPushNotifications = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    await pushNotifications.unpauseNotificationsForUser(ctx, { userId: user._id });
  },
});

/**
 * Unregisters the caller's push token. Called on sign-out (see
 * apps/mobile/app/profile.tsx) so a device's token doesn't stay attached to
 * an account that's no longer signed in on it — the component's own
 * `pushTokens` table is keyed by userId, not by token, so without this a
 * second account signing in on the same device leaves BOTH users' rows
 * pointing at the same physical token, and an "all" dispatch pushes to that
 * one device twice (this is exactly what produced the duplicate pop-up: two
 * `users` rows had recorded the identical ExponentPushToken).
 */
export const unregisterMyPushNotificationToken = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    await pushNotifications.removeToken(ctx, { userId: user._id });
  },
});

// ── Audience resolution (Part B) ─────────────────────────────────────────────
// Each resolver returns the Id<"users">[] for one audience type.
// `resolveAudience` is the single entry point both `dispatch` (bulk fan-out)
// and `userMatchesAudience` (per-notification match check, Part D) go
// through, so the two never define "who's in this audience" differently.

/**
 * Every user in the app. Intentionally NOT limited to verified members —
 * Updates/announcements are already visible to unverified and
 * authenticated-but-visitor sessions per the mobile tab-gating, so the
 * notification audience matches that, rather than being narrower.
 */
async function resolveAllAudience(ctx: QueryCtx | MutationCtx): Promise<Id<"users">[]> {
  const users = await ctx.db.query("users").collect();
  // Minus deleted accounts (spec 0008 AC-22). They cannot sign in to read a
  // notification, and nothing should be addressed to them.
  return users.filter((u) => u.deletedAt === undefined).map((u) => u._id);
}

/**
 * The VERIFIED members of a department's roster (F4-17, N27; spec 0012 AC-23).
 *
 * Two filters, and both matter:
 *
 * `status === "active"` excludes a pending claimant. Since spec 0012 a
 * membership can be `pending_claim` — someone who has asked to serve here and
 * is waiting on the HOD — and such a person is not a member of anything yet, so
 * they are never told what the department is doing.
 *
 * A verified profile excludes a grandfathered row. Rosters written before spec
 * 0012 could be self-added, so an `active` row may belong to a profile nobody
 * has checked. This matches the rule `resolveClanAudience` already applies and
 * the one convex/lib/groupMembership.ts documents as the push rule, which the
 * earlier version of this resolver did not in fact implement: it reasoned from
 * `status` being only `active | removed` that "approved" meant active, and that
 * premise is gone.
 *
 * The in-app read rule stays deliberately wider (see `getEligibleGroups`): an
 * unverified roster member can still READ what their department is told. Only
 * the push audience is narrowed here.
 */
// Exported since spec 0015: N43's recipient list is the union of this
// audience and the department's own appointment holders, deduplicated, and
// that union is computed in convex/library.ts rather than being a sixth
// audience variant — a one-off recipient set is not a new KIND of audience.
export async function resolveDepartmentAudience(
  ctx: QueryCtx | MutationCtx,
  departmentId: Id<"departments">
): Promise<Id<"users">[]> {
  const memberships = await ctx.db
    .query("departmentMemberships")
    .withIndex("by_departmentId_status", (q) =>
      q.eq("departmentId", departmentId).eq("status", "active")
    )
    .collect();

  const userIds = [...new Set(memberships.map((m) => m.userId))];
  const verified = await Promise.all(
    userIds.map(async (userId) => {
      const profile = await ctx.db
        .query("memberProfiles")
        .withIndex("by_userId", (q) => q.eq("userId", userId))
        .unique();
      return profile?.profileStatus === "verified" ? userId : null;
    })
  );
  return verified.filter((id): id is Id<"users"> => id !== null);
}

/** The provided list, as-is — no existence/status check. */
function resolveUsersAudience(userIds: Id<"users">[]): Id<"users">[] {
  return userIds;
}

/**
 * Active holders of a role. The "role" audience variant carries no
 * `departmentId`, so for the
 * department-scoped role types (`hod`, `department_admin`) this returns
 * holders across every department, not one. Deduped since a user can hold
 * more than one active assignment of the same `roleType` (e.g. hod of two
 * departments).
 *
 * `roleAssignments.by_roleType` isn't a compound index with `status`, so
 * matching is index-then-filter — the same shape `hasActiveDepartmentRole`
 * in convex/lib/authz.ts already uses for its own indexed-then-filtered
 * active-role lookups.
 */
async function resolveRoleAudience(
  ctx: QueryCtx | MutationCtx,
  roleType: Extract<NotificationAudience, { type: "role" }>["roleType"]
): Promise<Id<"users">[]> {
  const rows = await ctx.db
    .query("roleAssignments")
    .withIndex("by_roleType", (q) => q.eq("roleType", roleType))
    .filter((q) => q.eq(q.field("status"), "active"))
    .collect();
  return [...new Set(rows.map((r) => r.userId))];
}

/**
 * VERIFIED members of a clan (spec 0010, AC-11).
 *
 * Deliberately narrower than the department audience above, and narrower than
 * the in-app read rule in convex/lib/groupMembership.ts. `memberProfiles.clanId`
 * is self-selected in the profile wizard, so an unverified claim to a clan is
 * just a claim: it earns the member nothing until Administration verifies the
 * profile. That keeps F4-17's and N27's verified-only push rule intact while
 * the in-app read is allowed to be wider.
 *
 * The verified filter is part of the index read rather than a `.filter()` after
 * it, so widening this audience to unverified claimants cannot happen by
 * accident. Deleted accounts are excluded for the same reason
 * `resolveAllAudience` excludes them: they cannot sign in to read anything, and
 * nothing should be addressed to them.
 */
async function resolveClanAudience(
  ctx: QueryCtx | MutationCtx,
  clanId: Id<"clans">
): Promise<Id<"users">[]> {
  const profiles = await ctx.db
    .query("memberProfiles")
    .withIndex("by_clanId_profileStatus", (q) =>
      q.eq("clanId", clanId).eq("profileStatus", "verified")
    )
    .collect();

  const userIds = [...new Set(profiles.map((p) => p.userId))];
  const users = await Promise.all(userIds.map((id) => ctx.db.get(id)));
  return users
    .filter((u): u is NonNullable<typeof u> => u !== null && u.deletedAt === undefined)
    .map((u) => u._id);
}

/** Single entry point for all five audience types — see the note above. */
async function resolveAudience(
  ctx: QueryCtx | MutationCtx,
  audience: NotificationAudience
): Promise<Id<"users">[]> {
  switch (audience.type) {
    case "all":
      return resolveAllAudience(ctx);
    case "department":
      return resolveDepartmentAudience(ctx, audience.departmentId);
    case "users":
      return resolveUsersAudience(audience.userIds);
    case "role":
      return resolveRoleAudience(ctx, audience.roleType);
    case "clan":
      return resolveClanAudience(ctx, audience.clanId);
    default: {
      const exhaustive: never = audience;
      throw new Error(`Unhandled audience type: ${JSON.stringify(exhaustive)}`);
    }
  }
}

// ── Audience matching (Part D) ───────────────────────────────────────────────

/**
 * True when `userId` is in `audience`'s target set. Goes through the same
 * `resolveAudience` used for dispatch fan-out (Part B) rather than
 * re-deriving the matching rule a second time. For "all" this short-circuits
 * without a query at all — `resolveAllAudience`'s own definition is "every
 * user", so there's nothing to look up to prove a match. For the other three
 * it resolves the (small, at this app's scale — a department roster or a
 * role's holder list) recipient set and checks membership.
 */
async function userMatchesAudience(
  ctx: QueryCtx | MutationCtx,
  audience: NotificationAudience,
  userId: Id<"users">
): Promise<boolean> {
  if (audience.type === "all") return true;
  const recipients = await resolveAudience(ctx, audience);
  return recipients.includes(userId);
}

// ── Unread count, in-app centre and web bell (Part D, spec 0027) ──────────────

/** Where a reader shows rows: the phone's in app centre, or the portal's bell. */
export type NotificationSurface = "inApp" | "bell";

/** How far back either surface reads (spec 0027, AC-21). */
const READ_WINDOW_MS = 90 * 24 * 60 * 60 * 1000;

/** How many rows the bell popover lists (AC-11). */
const BELL_LIST_LIMIT = 30;

/**
 * A row's channels. A row written before spec 0027 has none and means what the
 * phone showed before: push and in app, never the bell (invariant 1).
 */
export function rowChannels(
  row: Pick<Doc<"notifications">, "channels">
): readonly NotificationChannel[] {
  return row.channels ?? LEGACY_NOTIFICATION_CHANNELS;
}

/**
 * Every `notifications` row on `surface` that targets `userId` and that they
 * have not dismissed, newest first, each annotated with whether they have read
 * it. The one place "which rows are mine on this surface" is decided
 * (invariant 4): both surfaces' lists, counts and mark all go through it.
 *
 * Reads newest first by `_creationTime` and stops at the first row older than
 * 90 days (AC-21), rather than collecting the whole table. The channel check
 * runs before the audience match, so the roster resolution only runs for rows
 * that could appear, and each distinct audience is resolved once per call.
 *
 * Still a flat scan over `notifications`, not a join through a per recipient
 * table: there isn't one (see schema.ts, "one row per event"). `limit` stops
 * early once that many rows matched, for a list that shows only the newest.
 */
async function myNotificationsWithReadState(
  ctx: QueryCtx,
  userId: Id<"users">,
  surface: NotificationSurface,
  limit?: number
): Promise<Array<Doc<"notifications"> & { read: boolean }>> {
  const [readRows, dismissedRows] = await Promise.all([
    ctx.db
      .query("notificationReads")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .collect(),
    ctx.db
      .query("notificationDismissals")
      .withIndex("by_userId", (q) => q.eq("userId", userId))
      .collect(),
  ]);
  const readIds = new Set(readRows.map((r) => r.notificationId));
  const dismissedIds = new Set(dismissedRows.map((r) => r.notificationId));

  const cutoff = Date.now() - READ_WINDOW_MS;
  const audienceCache = new Map<string, boolean>();
  const mine: Array<Doc<"notifications"> & { read: boolean }> = [];

  for await (const notification of ctx.db.query("notifications").order("desc")) {
    if (notification._creationTime < cutoff) break;
    if (!rowChannels(notification).includes(surface)) continue;
    if (dismissedIds.has(notification._id)) continue;

    const audience = notification.audience;
    let matches: boolean;
    if (audience.type === "all") matches = true;
    else if (audience.type === "users") matches = audience.userIds.includes(userId);
    else {
      const key = JSON.stringify(audience);
      const cached = audienceCache.get(key);
      matches = cached ?? (await userMatchesAudience(ctx, audience, userId));
      audienceCache.set(key, matches);
    }
    if (!matches) continue;

    mine.push({ ...notification, read: readIds.has(notification._id) });
    if (limit !== undefined && mine.length >= limit) break;
  }
  return mine;
}

/** Marks every unread row the caller has on `surface` as read (AC-14). */
async function markSurfaceRead(
  ctx: MutationCtx,
  userId: Id<"users">,
  surface: NotificationSurface
) {
  const mine = await myNotificationsWithReadState(ctx, userId, surface);
  const now = Date.now();
  for (const notification of mine) {
    if (notification.read) continue;
    await ctx.db.insert("notificationReads", {
      userId,
      notificationId: notification._id,
      readAt: now,
    });
  }
}

/**
 * The phone badge: unread in app rows. Returns 0 (not null) when
 * unauthenticated — a badge count has no meaningful "loading"/"n/a"
 * distinction worth surfacing to callers.
 */
export const getMyUnreadNotificationCount = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (!user) return 0;
    const mine = await myNotificationsWithReadState(ctx, user._id, "inApp");
    return mine.filter((n) => !n.read).length;
  },
});

/**
 * The phone's notification centre: in app rows targeting the caller, newest
 * first, each image resolved for display (AC-17). Null (not []) when
 * unauthenticated, matching this file's `getMyPushStatus` convention — a client
 * subscribed to this query stays subscribed through sign-out rather than
 * crashing mid-teardown.
 */
export const listMyNotifications = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (!user) return null;
    const mine = await myNotificationsWithReadState(ctx, user._id, "inApp");
    return await Promise.all(
      mine.map(async (n) => ({ ...n, imageUrl: await resolveMediaUrl(n.imageUrl) }))
    );
  },
});

/** Marks one notification read for the caller, on every surface. Idempotent. */
export const markNotificationRead = mutation({
  args: { notificationId: v.id("notifications") },
  handler: async (ctx, { notificationId }) => {
    const user = await requireUser(ctx);
    const existing = await ctx.db
      .query("notificationReads")
      .withIndex("by_userId_notificationId", (q) =>
        q.eq("userId", user._id).eq("notificationId", notificationId)
      )
      .first();
    if (existing) return;
    await ctx.db.insert("notificationReads", {
      userId: user._id,
      notificationId,
      readAt: Date.now(),
    });
  },
});

/**
 * Deletes one notification for the caller only (Increment 8) — mirrors
 * `markNotificationRead` exactly, just against `notificationDismissals`
 * instead of `notificationReads`. Idempotent. Shared by both surfaces, so one
 * dismissed on the phone is gone from the bell too (AC-15).
 */
export const dismissNotification = mutation({
  args: { notificationId: v.id("notifications") },
  handler: async (ctx, { notificationId }) => {
    const user = await requireUser(ctx);
    const existing = await ctx.db
      .query("notificationDismissals")
      .withIndex("by_userId_notificationId", (q) =>
        q.eq("userId", user._id).eq("notificationId", notificationId)
      )
      .first();
    if (existing) return;
    await ctx.db.insert("notificationDismissals", {
      userId: user._id,
      notificationId,
      dismissedAt: Date.now(),
    });
  },
});

/** Marks every in app row targeting the caller as read; bell only rows are untouched. */
export const markAllNotificationsRead = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    await markSurfaceRead(ctx, user._id, "inApp");
  },
});

// ── Web bell (spec 0027, AC-10 to AC-16) ─────────────────────────────────────

/** A department portal page the bell can open. */
export type BellDepartmentPage =
  | "roster"
  | "messages"
  | "stock"
  | "follow-ups"
  | "sms"
  | "activities";

/**
 * Where a bell item opens, resolved here because some need a lookup. Route
 * strings live only in the admin app (`apps/admin/lib/bellRoutes.ts`); this is
 * the portal independent description of the place.
 */
export type BellTarget =
  | { type: "profile_review"; id: string }
  | { type: "department"; departmentName: string; page?: BellDepartmentPage }
  | { type: "radio_inbox" }
  | { type: "mentorship" }
  | { type: "costs" }
  | { type: "system_admin" }
  | { type: "giving_change"; id: string }
  | { type: "clan_super_t"; clanId: string }
  | null;

/** The caller's first active HOD department, by `departments.order`. */
async function firstHodDepartmentName(
  ctx: QueryCtx,
  userId: Id<"users">
): Promise<string | null> {
  const roles = await ctx.db
    .query("roleAssignments")
    .withIndex("by_userId_status", (q) => q.eq("userId", userId).eq("status", "active"))
    .collect();
  const departments: Doc<"departments">[] = [];
  for (const role of roles) {
    if (role.roleType !== "hod" || !role.departmentId) continue;
    const department = await ctx.db.get(role.departmentId);
    if (department) departments.push(department);
  }
  departments.sort((a, b) => (a.order ?? Infinity) - (b.order ?? Infinity));
  return departments[0]?.name ?? null;
}

/**
 * The bell destination for one row (spec 0027, *Bell destinations*). Any
 * lookup that finds nothing gives null, and the item is then marked read only.
 */
async function resolveBellTarget(
  ctx: QueryCtx,
  deepLink: { type: string; id: string },
  hodDepartment: () => Promise<string | null>
): Promise<BellTarget> {
  const department = async (id: string, page?: BellDepartmentPage): Promise<BellTarget> => {
    const departmentId = ctx.db.normalizeId("departments", id);
    const row = departmentId ? await ctx.db.get(departmentId) : null;
    return row
      ? { type: "department", departmentName: row.name, ...(page ? { page } : {}) }
      : null;
  };

  switch (deepLink.type) {
    case "profile_review":
      return { type: "profile_review", id: deepLink.id };
    case "department_claim":
      return department(deepLink.id, "roster");
    case "hod_notice": {
      const name = await hodDepartment();
      return name ? { type: "department", departmentName: name, page: "messages" } : null;
    }
    case "library_low_stock":
      return { type: "department", departmentName: LIBRARY_DEPARTMENT_NAME, page: "stock" };
    case "hospitality_follow_up":
      return {
        type: "department",
        departmentName: HOSPITALITY_DEPARTMENT_NAME,
        page: "follow-ups",
      };
    case "hospitality_sms_credit":
      // N38 (spec 0033, AC-15): the SMS credit is low.
      return {
        type: "department",
        departmentName: HOSPITALITY_DEPARTMENT_NAME,
        page: "sms",
      };
    case "radio_inbox":
      return { type: "radio_inbox" };
    case "mentorship_request":
      // N07 (spec 0030, AC-4): the waiting list, not one request, since the
      // page re-reads what still waits.
      return { type: "mentorship" };
    case "costService":
      return { type: "costs" };
    case "giving_change":
      // N42 (spec 0028, AC-28): one change, read only. The page itself
      // re-checks who may open it.
      return { type: "giving_change", id: deepLink.id };
    case "super_t_elder": {
      // N29 and N32 (spec 0031): the clan portal's Super T page. The page
      // itself re-checks that the reader leads this clan.
      const clanId = ctx.db.normalizeId("clans", deepLink.id);
      return clanId ? { type: "clan_super_t", clanId } : null;
    }
    case "role_assignment": {
      const id = ctx.db.normalizeId("roleAssignments", deepLink.id);
      const assignment = id ? await ctx.db.get(id) : null;
      if (!assignment) return null;
      if (assignment.roleType === "system_admin") return { type: "system_admin" };
      if (assignment.departmentId) return department(assignment.departmentId);
      return null;
    }
    case "activity": {
      const id = ctx.db.normalizeId("groupActivities", deepLink.id);
      const activity = id ? await ctx.db.get(id) : null;
      if (!activity || activity.owner.type !== "department") return null;
      return department(activity.owner.departmentId, "activities");
    }
    default:
      // `clan_member` (N37 for the elder), `profile` and the rest: no portal
      // page yet, so the item is marked read only (Follow-up in spec 0027).
      return null;
  }
}

/**
 * The newest 30 bell rows for the caller (AC-11), each with its destination
 * and image resolved. Null when signed out; empty for a signed in caller
 * without portal access (AC-16), enforced here rather than only by hiding the
 * button.
 */
export const listMyBellNotifications = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (!user) return null;
    if (!(await hasPortalAccess(ctx, user._id))) {
      return { items: [], hasMore: false };
    }

    const rows = await myNotificationsWithReadState(
      ctx,
      user._id,
      "bell",
      BELL_LIST_LIMIT + 1
    );
    const hasMore = rows.length > BELL_LIST_LIMIT;

    let hodDepartment: Promise<string | null> | undefined;
    const lazyHodDepartment = () =>
      (hodDepartment ??= firstHodDepartmentName(ctx, user._id));

    const items = await Promise.all(
      rows.slice(0, BELL_LIST_LIMIT).map(async (n) => ({
        _id: n._id,
        title: n.title,
        body: n.body,
        ...(n.kind ? { kind: n.kind } : {}),
        imageUrl: await resolveMediaUrl(n.imageUrl),
        read: n.read,
        sentAt: n._creationTime,
        target: await resolveBellTarget(ctx, n.deepLink, lazyHodDepartment),
      }))
    );
    return { items, hasMore };
  },
});

/** Unread bell rows over the whole 90 day window (AC-10); 0 signed out or without access. */
export const getMyBellUnreadCount = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (!user) return 0;
    if (!(await hasPortalAccess(ctx, user._id))) return 0;
    const mine = await myNotificationsWithReadState(ctx, user._id, "bell");
    return mine.filter((n) => !n.read).length;
  },
});

/** Marks every bell row targeting the caller as read; in app only rows are untouched (AC-14). */
export const markAllBellNotificationsRead = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    await markSurfaceRead(ctx, user._id, "bell");
  },
});

// ── Dispatch (Part C) ─────────────────────────────────────────────────────────

/**
 * Resolves the audience, records one `notifications` row (the event, not a
 * per-recipient fan-out), and pushes to every resolved recipient who has not
 * muted the notice's category, in one batch call.
 *
 * `createdBy` is an arg because `dispatch` runs as a scheduled internal
 * mutation: there is no caller identity on `ctx.auth` to resolve it from. It
 * is optional, here and on `notifications.createdBy`, only for a notice the
 * website caused (spec 0026), which has no KLT Cyber user behind it.
 *
 * Channels (spec 0027, AC-1, AC-2). `kind` is required in the TypeScript types
 * call sites build from (`notificationCommon`), but optional in this
 * validator, because reminders queued days ahead were scheduled with the old
 * arg shape and must still fire after the deploy. A dispatch with no `kind`
 * stores push and in app with no mute category. A kind whose catalogue lists
 * no channels (an email, SMS or dashboard only code) writes nothing and logs:
 * it never throws, because a throw inside a scheduled mutation silently loses
 * the notice (invariant 7).
 *
 * `imageUrl` is stored on the row (AC-17), and shown in the in app centre and
 * the bell. It is NOT forwarded into the push payload: the installed
 * `@convex-dev/expo-push-notifications` has no `richContent`/image field in its
 * `NotificationFields` (see the module comment above). Push images are a
 * follow up in spec 0027.
 */
export const dispatch = internalMutation({
  args: {
    title: v.string(),
    body: v.string(),
    audience: notificationAudienceValidator,
    deepLink: v.object({ type: v.string(), id: v.string() }),
    // Absent only for a notice the website caused (spec 0026).
    createdBy: v.optional(v.id("users")),
    imageUrl: v.optional(v.string()),
    // The program occurrence this notification is about, when it is about one
    // (spec 0009). Optional and ignored by every other kind of notification.
    occurrence: v.optional(
      v.object({ programId: v.id("weeklyPrograms"), date: v.string() })
    ),
    // The SRS §5 catalogue code. Optional in the validator only for reminders
    // queued before spec 0027 shipped; see the note above.
    kind: v.optional(vNotificationKind),
    // Overrides the catalogue's channels for this one send. Used only by N37's
    // elder copy, which adds the bell (SRS §5: "elder also B").
    channels: v.optional(v.array(vNotificationChannel)),
  },
  handler: async (
    ctx,
    { title, body, audience, deepLink, createdBy, imageUrl, occurrence, kind, channels }
  ) => {
    const entry = kind ? NOTIFICATION_CATALOGUE[kind] : null;
    const rowChannelList = channels ?? entry?.channels ?? LEGACY_NOTIFICATION_CHANNELS;
    if (rowChannelList.length === 0) {
      console.error(
        `notifications.dispatch: ${kind} has no push, in app or bell channel; nothing sent.`
      );
      return;
    }

    // Checked HERE rather than where the reminder was scheduled, which is the
    // whole point: the daily cron queues the hour-before push a day ahead, so a
    // cancellation entered after that would otherwise arrive too late to stop
    // it. Re-reading at fire time makes the guarantee unconditional (AC-6,
    // invariant 4) — no sequence of admin actions and cron timing can leak a
    // reminder for an occurrence that is off.
    //
    // All three conditions, not just the cancellation: a program can also be
    // switched off, or edited onto a different day, between the 09:00 cron and
    // the push firing. Those two were already silent bugs before this feature;
    // the same guard closes them (invariant 5).
    if (occurrence) {
      const cancelled = await getCancellation(ctx, occurrence.programId, occurrence.date);
      if (cancelled) return;

      const program = await ctx.db.get(occurrence.programId);
      if (!program || !program.active) return;

      const parts = parseOccurrenceDate(occurrence.date);
      if (!parts) return;
      const dayMidnight = occurrenceInstant(parts.year, parts.month, parts.day, "00:00");
      if (!weeklyProgramOccursOn(program, dayMidnight, kampalaParts(dayMidnight))) return;
    }

    const recipients = await resolveAudience(ctx, audience);

    const notificationId = await ctx.db.insert("notifications", {
      title,
      body,
      audience,
      deepLink,
      ...(createdBy ? { createdBy } : {}),
      // How far this one actually reached (spec 0011, AC-7). Recorded here
      // because `resolveAudience` has just worked it out and nothing
      // downstream can reconstruct it: an audience is resolved at send time,
      // so counting the role or department again later would give today's
      // membership, not the membership this notification went to. Counted
      // before the mute filter: a muted person still has it in app (AC-4).
      recipientCount: recipients.length,
      ...(kind ? { kind } : {}),
      channels: [...rowChannelList],
      ...(imageUrl ? { imageUrl } : {}),
    });

    if (!rowChannelList.includes("push")) return;
    // A mute changes only who is pushed, never the row (invariant 2).
    const muted = await mutedUserIds(ctx, entry?.category ?? null);
    const pushTo = muted.size > 0 ? recipients.filter((id) => !muted.has(id)) : recipients;
    if (pushTo.length === 0) return;

    await pushNotifications.sendPushNotificationBatch(ctx, {
      notifications: pushTo.map((userId) => ({
        userId,
        notification: {
          title,
          body,
          // `notificationId` rides alongside the deep-link target's own type/id
          // so the OS-tap listener (apps/mobile/app/_layout.tsx) can call
          // markNotificationRead without a second lookup. `data` is `v.any()`
          // on the push component's side, so this is additive, not a schema
          // change. Pushes delivered before this field existed simply lack it
          // — the tap handler guards for that and still navigates.
          data: { type: deepLink.type, id: deepLink.id, notificationId },
          sound: "default",
          // No badge field — the client sets the badge itself from
          // getMyUnreadNotificationCount (Part E), not per-push.
          // No channelId — a single default Android channel is fine for now.
        },
      })),
      // Most recipients of an "all"/"role"/"department" send have never
      // registered a push token (never granted OS permission). Without this,
      // sendPushNotificationHandler throws a ConvexError on the first
      // untokened recipient and aborts the whole batch — see
      // node_modules/@convex-dev/expo-push-notifications/src/component/public.ts.
      allowUnregisteredTokens: true,
    });
  },
});

/** The most recipients sent in one push batch call. */
const PUSH_ONLY_BATCH = 500;

/**
 * A push with no `notifications` row behind it (spec 0019, N33): for a notice
 * that is only ever a push, such as "your program is live now", which has no
 * place in the bell once the broadcast is over.
 *
 * `category` is required so a new caller has to decide whether its push can be
 * muted (spec 0027). Anyone who muted it is dropped from the list.
 *
 * Callable from a mutation, so the caller's own transaction decides whether
 * it is sent: N33 is tested and marked inside the probe's write, and this
 * enqueues only if that write commits.
 */
export async function sendPushOnly(
  ctx: MutationCtx,
  userIds: readonly Id<"users">[],
  notification: { title: string; body: string; deepLink: { type: string; id: string } },
  category: MuteCategory | null
): Promise<void> {
  const muted = await mutedUserIds(ctx, category);
  const pushTo = muted.size > 0 ? userIds.filter((id) => !muted.has(id)) : userIds;
  for (let i = 0; i < pushTo.length; i += PUSH_ONLY_BATCH) {
    await pushNotifications.sendPushNotificationBatch(ctx, {
      notifications: pushTo.slice(i, i + PUSH_ONLY_BATCH).map((userId) => ({
        userId,
        notification: {
          title: notification.title,
          body: notification.body,
          data: { type: notification.deepLink.type, id: notification.deepLink.id },
          sound: "default",
        },
      })),
      allowUnregisteredTokens: true,
    });
  }
}
