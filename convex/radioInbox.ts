import { ConvexError, v } from "convex/values";
import {
  internalMutation,
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import {
  RADIO_AUTO_BROADCAST_FALLBACK_TITLE,
  RADIO_INBOX_BODY_MAX_LENGTH,
  RADIO_INBOX_RATE_WINDOW_MS,
  RADIO_PRAYED_FOR_NOTICE,
  RADIO_TARGET_TYPES,
  isRadioInboxRateLimited,
  type RadioErrorCode,
} from "@klt-cyber/shared";
import {
  getCurrentUser,
  getMediaDepartmentId,
  getPastoralDepartmentId,
  hasPastoralAuthority,
  hasRadioAuthority,
  logActivity,
  pastoralLeaderIds,
  requirePastoralAuthority,
  requireUser,
} from "./lib/authz";
import { vRadioInboxType } from "./lib/radioValidators";
import { onAirBroadcast } from "./radio";
import { notificationCommon } from "./lib/reminders";

/**
 * The Radio inbox (spec 0019, AC-28 to AC-31, AC-38).
 *
 * A prayer request is anonymous to everyone: its `senderUserId` is stored so
 * the rate limit and account deletion can find it, and it never leaves the
 * backend in any payload, for any caller (AC-29). A testimony is named. The
 * one read serves Media (`manageRadio`) and Pastoral's HOD and delegates
 * alike, so feature 19 builds its page on this query rather than opening a
 * second one.
 *
 * Spec 0029 adds, for feature 19: read on air for testimonies (Media or
 * Pastoral), prayed for widened to Pastoral and now sending N35 to the
 * sender, and hide and unhide (Pastoral only). A hidden item drops out of
 * every read except Pastoral's own "Show hidden" (AC-12 to AC-14).
 */

function refuse(code: RadioErrorCode): never {
  throw new ConvexError({ code });
}

/** How many broadcasts one page of the inbox carries. */
const INBOX_BROADCASTS_PER_PAGE = 10;
/** Items read per step while finding the next broadcasts that have any. */
const INBOX_SCAN_CHUNK = 100;
/** The most items one page may scan before it stops looking. */
const INBOX_SCAN_LIMIT = 1000;

/** N34 waits at least this long between notices for the same broadcast. */
const DIGEST_MIN_GAP_MS = 55 * 60 * 1000;
/** How far back the digest looks for new items. */
const DIGEST_LOOKBACK_MS = 26 * 60 * 60 * 1000;

function personName(user: Doc<"users"> | null): string | null {
  if (!user || user.deletedAt !== undefined) return null;
  return [user.firstName, user.lastName].filter(Boolean).join(" ") || null;
}

async function broadcastTitle(ctx: QueryCtx, b: Doc<"radioBroadcasts">): Promise<string> {
  const program = b.programId ? await ctx.db.get(b.programId) : null;
  return program?.name ?? b.oneOffName ?? RADIO_AUTO_BROADCAST_FALLBACK_TITLE;
}

/**
 * Send a prayer request or a testimony while a broadcast is on air (AC-28).
 * Any signed in user, visitor or member. Refused off air, when empty or over
 * 1000 characters, and past five of either type in any rolling hour.
 */
export const submit = mutation({
  args: { type: vRadioInboxType, body: v.string() },
  handler: async (ctx, { type, body }) => {
    const user = await requireUser(ctx);
    const text = body.trim();
    if (!text) refuse("RADIO_INBOX_BODY_REQUIRED");
    if (text.length > RADIO_INBOX_BODY_MAX_LENGTH) refuse("RADIO_INBOX_BODY_TOO_LONG");

    const now = Date.now();
    const recent = await ctx.db
      .query("radioInboxItems")
      .withIndex("by_senderUserId", (q) =>
        q.eq("senderUserId", user._id).gt("createdAt", now - RADIO_INBOX_RATE_WINDOW_MS)
      )
      .collect();
    if (isRadioInboxRateLimited(recent.map((r) => r.createdAt), now)) {
      refuse("RADIO_INBOX_RATE_LIMITED");
    }

    const broadcast = await onAirBroadcast(ctx, now);
    if (!broadcast) refuse("RADIO_INBOX_OFF_AIR");

    await ctx.db.insert("radioInboxItems", {
      type,
      body: text,
      senderUserId: user._id,
      broadcastId: broadcast._id,
      createdAt: now,
    });
    return null;
  },
});

/**
 * The inbox, grouped by broadcast, newest broadcast first (AC-29, AC-38).
 * Open to `manageRadio` holders and to Pastoral's HOD and delegates; null to
 * anyone else. A testimony carries its sender's name; a prayer request
 * carries no sender field at all.
 *
 * Paged by broadcast. Items are scanned newest first, and a broadcast joins
 * the page at its newest item; the page then shows it whole. `cursor` is the
 * time where the scan stopped. Every broadcast shown so far has its newest
 * item at or after that point, and every broadcast not yet shown has its
 * newest item before it, so the next page scans below the cursor and skips
 * any broadcast whose newest item is not below it.
 */
export const listByBroadcast = query({
  args: { cursor: v.optional(v.number()), includeHidden: v.optional(v.boolean()) },
  handler: async (ctx, { cursor, includeHidden }) => {
    const user = await getCurrentUser(ctx);
    if (!user) return null;
    const canRadio = await hasRadioAuthority(ctx, user._id);
    const canPastoral = await hasPastoralAuthority(ctx, user._id);
    if (!canRadio && !canPastoral) return null;
    // Only Pastoral may see hidden items (spec 0029, AC-14). Anyone else
    // asking for them gets the ordinary view, not an error.
    const showHidden = canPastoral && includeHidden === true;
    const visible = (item: Doc<"radioInboxItems">) => showHidden || item.hiddenAt === undefined;

    const chosen: Id<"radioBroadcasts">[] = [];
    const seen = new Set<Id<"radioBroadcasts">>();
    let before = cursor ?? Number.POSITIVE_INFINITY;
    let scanned = 0;
    let exhausted = false;
    // Where this page's scan stopped: the next page's cursor.
    let stopAt = before;

    scan: while (scanned < INBOX_SCAN_LIMIT) {
      const chunk = await ctx.db
        .query("radioInboxItems")
        .withIndex("by_createdAt", (q) => q.lt("createdAt", before))
        .order("desc")
        .take(INBOX_SCAN_CHUNK);
      if (chunk.length === 0) {
        exhausted = true;
        break;
      }
      for (const item of chunk) {
        scanned++;
        stopAt = item.createdAt;
        // A hidden item never brings its broadcast onto the page by itself.
        if (!visible(item)) continue;
        if (seen.has(item.broadcastId)) continue;
        seen.add(item.broadcastId);
        if (cursor !== undefined) {
          // Shown on an earlier page: its newest visible item is not below
          // the cursor.
          const newest = (
            await ctx.db
              .query("radioInboxItems")
              .withIndex("by_broadcastId_createdAt", (q) =>
                q.eq("broadcastId", item.broadcastId).gte("createdAt", cursor)
              )
              .collect()
          ).some(visible);
          if (newest) continue;
        }
        chosen.push(item.broadcastId);
        if (chosen.length === INBOX_BROADCASTS_PER_PAGE) break scan;
      }
      before = chunk[chunk.length - 1].createdAt;
      if (chunk.length < INBOX_SCAN_CHUNK) {
        exhausted = true;
        break;
      }
    }

    const names = new Map<Id<"users">, string | null>();
    const nameOf = async (id: Id<"users">) => {
      if (!names.has(id)) names.set(id, personName(await ctx.db.get(id)));
      return names.get(id) ?? null;
    };

    const groups = [];
    for (const broadcastId of chosen) {
      const broadcast = await ctx.db.get(broadcastId);
      const items = (
        await ctx.db
          .query("radioInboxItems")
          .withIndex("by_broadcastId_createdAt", (q) => q.eq("broadcastId", broadcastId))
          .order("desc")
          .collect()
      ).filter(visible);
      groups.push({
        broadcast: broadcast
          ? {
              _id: broadcast._id,
              title: await broadcastTitle(ctx, broadcast),
              startsAt: broadcast.startsAt,
              endsAt: broadcast.endsAt,
            }
          : { _id: broadcastId, title: RADIO_AUTO_BROADCAST_FALLBACK_TITLE, startsAt: 0, endsAt: 0 },
        items: await Promise.all(
          items.map(async (item) => ({
            _id: item._id,
            type: item.type,
            body: item.body,
            createdAt: item.createdAt,
            prayedForAt: item.prayedForAt ?? null,
            prayedForByName: item.prayedForBy ? await nameOf(item.prayedForBy) : null,
            readOnAirAt: item.readOnAirAt ?? null,
            readOnAirByName: item.readOnAirBy ? await nameOf(item.readOnAirBy) : null,
            // Only ever non-null in Pastoral's "Show hidden" view.
            hiddenAt: item.hiddenAt ?? null,
            hiddenByName: item.hiddenBy ? await nameOf(item.hiddenBy) : null,
            // The privacy rule (AC-29): only a testimony names its sender.
            ...(item.type === "testimony"
              ? { senderName: (await nameOf(item.senderUserId)) ?? "A member" }
              : {}),
          }))
        ),
      });
    }
    groups.sort((a, b) => b.broadcast.startsAt - a.broadcast.startsAt);

    return {
      groups,
      canMarkPrayedFor: canRadio || canPastoral,
      canMarkReadOnAir: canRadio || canPastoral,
      canHide: canPastoral,
      showingHidden: showHidden,
      nextCursor: exhausted || groups.length === 0 ? null : stopAt,
    };
  },
});

/**
 * The caller when they may mark inbox items (spec 0029, AC-13): `manageRadio`
 * or Pastoral authority, as SRS PS2-04 says "As Pastoral or Media".
 */
async function requireInboxMarker(ctx: MutationCtx): Promise<{
  actor: Doc<"users">;
  departmentId: Id<"departments"> | undefined;
}> {
  const actor = await requireUser(ctx);
  // The mark is logged on the department the marker acts for, Pastoral
  // first, so each department's feed shows its own team's work.
  if (await hasPastoralAuthority(ctx, actor._id)) {
    return { actor, departmentId: (await getPastoralDepartmentId(ctx)) ?? undefined };
  }
  if (await hasRadioAuthority(ctx, actor._id)) {
    return { actor, departmentId: (await getMediaDepartmentId(ctx)) ?? undefined };
  }
  refuse("RADIO_NOT_AUTHORIZED");
}

async function loadItem(ctx: MutationCtx, itemId: Id<"radioInboxItems">) {
  const item = await ctx.db.get(itemId);
  if (!item) refuse("RADIO_INBOX_ITEM_NOT_FOUND");
  return item;
}

/**
 * Mark a prayer request as prayed for (spec 0019 AC-31, spec 0029 AC-13).
 * Media or Pastoral. Sends N35 to the sender, worded without any name, so
 * the sender never learns who on the team read it and the team never learns
 * who sent it. Returns nothing, so no sender can ride back in the response.
 * Marking twice keeps the first mark and sends nothing the second time. A
 * hidden item is refused (AC-14), so hiding never notifies anyone.
 */
export const markPrayedFor = mutation({
  args: { itemId: v.id("radioInboxItems") },
  handler: async (ctx, { itemId }) => {
    const { actor, departmentId } = await requireInboxMarker(ctx);
    const item = await loadItem(ctx, itemId);
    if (item.type !== "prayer_request") refuse("RADIO_INBOX_NOT_PRAYER_REQUEST");
    if (item.hiddenAt !== undefined) refuse("RADIO_INBOX_ITEM_HIDDEN");
    if (item.prayedForAt !== undefined) return null;

    await ctx.db.patch(itemId, { prayedForAt: Date.now(), prayedForBy: actor._id });
    await logActivity(ctx, {
      actorUserId: actor._id,
      action: "radioInbox.prayed_for",
      targetType: RADIO_TARGET_TYPES.inboxItem,
      targetId: itemId,
      // Deliberately no sender and no body: the log is read by people the
      // prayer request is anonymous to.
      metadata: { broadcastId: item.broadcastId },
      departmentId,
    });

    // N35 (SRS PS2-05). Only to a sender whose account still exists.
    const sender = await ctx.db.get(item.senderUserId);
    if (sender && sender.deletedAt === undefined) {
      await ctx.scheduler.runAfter(0, internal.notifications.dispatch, {
        title: RADIO_PRAYED_FOR_NOTICE.title,
        body: RADIO_PRAYED_FOR_NOTICE.body,
        ...notificationCommon({
          audience: { type: "users", userIds: [item.senderUserId] },
          deepLink: { type: "radio_prayed_for", id: itemId },
          createdBy: actor._id,
          kind: "N35",
        }),
      });
    }
    return null;
  },
});

/**
 * Mark a testimony as read on air (spec 0029, AC-13). Media or Pastoral.
 * Keeps the first mark, notifies nobody, returns nothing.
 */
export const markReadOnAir = mutation({
  args: { itemId: v.id("radioInboxItems") },
  handler: async (ctx, { itemId }) => {
    const { actor, departmentId } = await requireInboxMarker(ctx);
    const item = await loadItem(ctx, itemId);
    if (item.type !== "testimony") refuse("RADIO_INBOX_NOT_TESTIMONY");
    if (item.hiddenAt !== undefined) refuse("RADIO_INBOX_ITEM_HIDDEN");
    if (item.readOnAirAt !== undefined) return null;

    await ctx.db.patch(itemId, { readOnAirAt: Date.now(), readOnAirBy: actor._id });
    await logActivity(ctx, {
      actorUserId: actor._id,
      action: "radioInbox.read_on_air",
      targetType: RADIO_TARGET_TYPES.inboxItem,
      targetId: itemId,
      metadata: { broadcastId: item.broadcastId },
      departmentId,
    });
    return null;
  },
});

/**
 * Hide or unhide one item (spec 0029, AC-14; SRS PS2-06 "hidden for
 * everyone; logged"). Pastoral only: Media can't hide, and can't undo
 * Pastoral's hide. The row stays, so a mistaken hide can be undone and
 * account deletion still finds it. Unhide keeps any earlier mark.
 */
async function setHidden(ctx: MutationCtx, itemId: Id<"radioInboxItems">, hidden: boolean) {
  const actor = await requirePastoralAuthority(ctx);
  const item = await loadItem(ctx, itemId);
  if ((item.hiddenAt !== undefined) === hidden) return null;
  await ctx.db.patch(
    itemId,
    hidden ? { hiddenAt: Date.now(), hiddenBy: actor._id } : { hiddenAt: undefined, hiddenBy: undefined }
  );
  await logActivity(ctx, {
    actorUserId: actor._id,
    action: hidden ? "radioInbox.hidden" : "radioInbox.unhidden",
    targetType: RADIO_TARGET_TYPES.inboxItem,
    targetId: itemId,
    // No sender and no body, as for the marks.
    metadata: { broadcastId: item.broadcastId, type: item.type },
    departmentId: (await getPastoralDepartmentId(ctx)) ?? undefined,
  });
  return null;
}

export const hideItem = mutation({
  args: { itemId: v.id("radioInboxItems") },
  handler: async (ctx, { itemId }) => await setHidden(ctx, itemId, true),
});

export const unhideItem = mutation({
  args: { itemId: v.id("radioInboxItems") },
  handler: async (ctx, { itemId }) => await setHidden(ctx, itemId, false),
});

/**
 * N34, the hourly inbox notice (AC-30). For each broadcast with items newer
 * than its `lastDigestAt` watermark, one push and web bell notice to
 * Pastoral's HOD and delegates, worded as a count, and the watermark moves to
 * now in the same write, so a repeated run sends nothing twice. At most one
 * notice per broadcast per hour. Not a category anyone can mute.
 */
export const sendInboxDigest = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const recent = await ctx.db
      .query("radioInboxItems")
      .withIndex("by_createdAt", (q) => q.gt("createdAt", now - DIGEST_LOOKBACK_MS))
      .collect();
    if (recent.length === 0) return null;

    const recipients = await pastoralLeaderIds(ctx);
    const byBroadcast = new Map<Id<"radioBroadcasts">, Doc<"radioInboxItems">[]>();
    for (const item of recent) {
      const list = byBroadcast.get(item.broadcastId) ?? [];
      list.push(item);
      byBroadcast.set(item.broadcastId, list);
    }

    for (const [broadcastId, items] of byBroadcast) {
      const broadcast = await ctx.db.get(broadcastId);
      if (!broadcast) continue;
      const watermark = broadcast.lastDigestAt ?? 0;
      if (now - watermark < DIGEST_MIN_GAP_MS) continue;
      // A hidden item is gone for everyone (spec 0029, AC-14), so it is not
      // counted in the notice either.
      const fresh = items.filter((i) => i.createdAt > watermark && i.hiddenAt === undefined);
      if (fresh.length === 0) continue;

      await ctx.db.patch(broadcastId, { lastDigestAt: now });
      if (recipients.length === 0) continue;

      const prayers = fresh.filter((i) => i.type === "prayer_request").length;
      const testimonies = fresh.length - prayers;
      const parts = [
        prayers ? `${prayers} prayer ${prayers === 1 ? "request" : "requests"}` : null,
        testimonies ? `${testimonies} ${testimonies === 1 ? "testimony" : "testimonies"}` : null,
      ].filter(Boolean);

      await ctx.scheduler.runAfter(0, internal.notifications.dispatch, {
        title: "Radio inbox",
        body: `${parts.join(" and ")} came in during ${await broadcastTitle(ctx, broadcast)}.`,
        ...notificationCommon({
          audience: { type: "users", userIds: recipients },
          deepLink: { type: "radio_inbox", id: broadcastId },
          // A cron has no acting user. Attributed to a recipient, never to a
          // sender: `createdBy` on a prayer request's notice would name them.
          createdBy: recipients[0],
          kind: "N34",
        }),
      });
    }
    return null;
  },
});
