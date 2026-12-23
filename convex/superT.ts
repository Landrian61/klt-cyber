import { v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import {
  SUPER_T_ERRORS,
  SUPER_T_GATE_CAPACITY,
  SUPER_T_HISTORY_WEEKS,
  SUPER_T_REMINDER_LEAD_MS,
  SUPER_T_SLOTS,
  superTClanIndexForSlot,
  superTDeadline,
  superTGateEnd,
  superTGateLabel,
  superTGateStart,
  superTShiftWeek,
  superTSlotsForClanIndex,
  superTWeekEnd,
  superTWeekKey,
} from "@klt-cyber/shared";
import { getCurrentUser, getRadioAuthorityOrNull, logActivity, requireRadioAuthority } from "./lib/authz";
import {
  clanElderIds,
  getClanAccessOrNull,
  isVerifiedClanMember,
  requireClanAccess,
} from "./lib/clanAccess";
import { notificationCommon } from "./lib/reminders";

/**
 * Super T, the 24 hour prayer program every Tuesday (spec 0031, SRS 4.4).
 *
 * The plan, which clan holds which hour, comes from the clan order and the
 * pure functions in packages/shared superT.ts. A `superTGates` row holds what
 * people did with a gate: who was given it, and whether it was observed.
 */

type GateRow = Doc<"superTGates">;

const RECORD_CATCH_UP_MS = 2 * 24 * 60 * 60 * 1000;

async function orderedClans(ctx: QueryCtx | MutationCtx) {
  return await ctx.db.query("clans").withIndex("by_order").collect();
}

async function gateRow(
  ctx: QueryCtx | MutationCtx,
  weekKey: string,
  slot: number
): Promise<GateRow | null> {
  return await ctx.db
    .query("superTGates")
    .withIndex("by_week_slot", (q) => q.eq("weekKey", weekKey).eq("slot", slot))
    .unique();
}

async function weekRows(ctx: QueryCtx | MutationCtx, weekKey: string): Promise<Map<number, GateRow>> {
  const rows = await ctx.db
    .query("superTGates")
    .withIndex("by_week_slot", (q) => q.eq("weekKey", weekKey))
    .collect();
  return new Map(rows.map((r) => [r.slot, r]));
}

async function personName(ctx: QueryCtx, userId: Id<"users">): Promise<string> {
  const user = await ctx.db.get(userId);
  return `${user?.firstName ?? ""} ${user?.lastName ?? ""}`.trim() || "A former member";
}

async function personPhone(ctx: QueryCtx, userId: Id<"users">): Promise<string | null> {
  const profile = await ctx.db
    .query("memberProfiles")
    .withIndex("by_userId", (q) => q.eq("userId", userId))
    .unique();
  return profile?.phone ?? null;
}

/** What a gate reads as on a page: its time, its record and who holds it. */
type GateState = "open" | "in_progress" | "observed" | "not_observed" | "awaiting_record";

function gateState(row: GateRow | undefined | null, weekKey: string, slot: number, now: number): GateState {
  if (row?.outcome) return row.outcome;
  if (now >= superTGateEnd(weekKey, slot)) return "awaiting_record";
  if (now >= superTGateStart(weekKey, slot)) return "in_progress";
  return "open";
}

// ── The elder's side (AC-14 to AC-16, AC-23) ─────────────────────────────

/**
 * The clan's two gates for the coming Super T. `now` comes from the client,
 * rounded to the minute, so the page's "can still change" flips on time.
 */
export const getClanWeek = query({
  args: { clanId: v.id("clans"), now: v.number() },
  handler: async (ctx, { clanId, now }) => {
    if (!(await getClanAccessOrNull(ctx, clanId))) return null;
    const clans = await orderedClans(ctx);
    const index = clans.findIndex((c) => c._id === clanId);
    const weekKey = superTWeekKey(now);
    const rows = await weekRows(ctx, weekKey);

    const gates = await Promise.all(
      superTSlotsForClanIndex(index, clans.length).map(async (slot) => {
        const row = rows.get(slot);
        return {
          slot,
          label: superTGateLabel(slot),
          startsAt: superTGateStart(weekKey, slot),
          endsAt: superTGateEnd(weekKey, slot),
          canChange: now < superTGateStart(weekKey, slot),
          state: gateState(row, weekKey, slot, now),
          assignees: await Promise.all(
            (row?.assigneeIds ?? []).map(async (userId) => ({
              userId,
              name: await personName(ctx, userId),
            }))
          ),
        };
      })
    );

    // Who can be given a gate: the clan's verified members, by name.
    const members = await ctx.db
      .query("memberProfiles")
      .withIndex("by_clanId_profileStatus", (q) =>
        q.eq("clanId", clanId).eq("profileStatus", "verified")
      )
      .collect();
    const candidates = (
      await Promise.all(
        members.map(async (m) => {
          const user = await ctx.db.get(m.userId);
          if (!user || user.deletedAt !== undefined) return null;
          return { userId: m.userId, name: `${m.firstName} ${m.lastName}`.trim() };
        })
      )
    )
      .filter((c): c is NonNullable<typeof c> => c !== null)
      .sort((a, b) => a.name.localeCompare(b.name));

    return {
      weekKey,
      deadline: superTDeadline(weekKey),
      pastDeadline: now >= superTDeadline(weekKey),
      gates,
      candidates,
      capacity: SUPER_T_GATE_CAPACITY,
    };
  },
});

/**
 * Set who holds one of the clan's gates in the coming Super T (AC-15). Replaces
 * the whole list, so the page sends what it shows. Allowed after the Monday
 * deadline, refused once the gate has started.
 */
export const assignGate = mutation({
  args: {
    clanId: v.id("clans"),
    weekKey: v.string(),
    slot: v.number(),
    assigneeIds: v.array(v.id("users")),
  },
  handler: async (ctx, { clanId, weekKey, slot, assigneeIds }) => {
    const { user } = await requireClanAccess(ctx, clanId);
    const now = Date.now();
    if (weekKey !== superTWeekKey(now)) throw new Error(SUPER_T_ERRORS.NOT_THIS_WEEK);

    const clans = await orderedClans(ctx);
    const index = clans.findIndex((c) => c._id === clanId);
    if (!Number.isInteger(slot) || !superTSlotsForClanIndex(index, clans.length).includes(slot)) {
      throw new Error(SUPER_T_ERRORS.NOT_CLAN_GATE);
    }
    if (now >= superTGateStart(weekKey, slot)) throw new Error(SUPER_T_ERRORS.GATE_STARTED);

    const unique = [...new Set(assigneeIds)];
    if (unique.length > SUPER_T_GATE_CAPACITY) throw new Error(SUPER_T_ERRORS.GATE_FULL);
    for (const id of unique) {
      if (!(await isVerifiedClanMember(ctx, id, clanId))) {
        throw new Error(SUPER_T_ERRORS.NOT_CLAN_MEMBER);
      }
    }

    const existing = await gateRow(ctx, weekKey, slot);
    const before = existing?.assigneeIds ?? [];
    const added = unique.filter((id) => !before.includes(id));
    const removed = before.filter((id) => !unique.includes(id));

    if (existing) {
      await ctx.db.patch(existing._id, { assigneeIds: unique, updatedAt: now });
    } else {
      await ctx.db.insert("superTGates", {
        weekKey,
        slot,
        clanId,
        assigneeIds: unique,
        remindedUserIds: [],
        updatedAt: now,
      });
    }

    await logActivity(ctx, {
      actorUserId: user._id,
      action: "superT.gate_assigned",
      targetType: "superTGates",
      targetId: `${weekKey}#${slot}`,
      metadata: { clanId, weekKey, slot, count: unique.length, added: added.length, removed: removed.length },
    });

    const startsAt = superTGateStart(weekKey, slot);
    for (const userId of added) {
      // N30: your gate. Removal tells nobody (AC-16).
      await ctx.scheduler.runAfter(0, internal.notifications.dispatch, {
        title: "Your Super T gate",
        body: `You are praying in Super T on ${superTGateLabel(slot)}.`,
        ...notificationCommon({
          audience: { type: "users", userIds: [userId] },
          deepLink: { type: "super_t_gate", id: `${weekKey}#${slot}` },
          createdBy: user._id,
          kind: "N30",
        }),
      });
      // N31, an hour before, re-checked when it fires (AC-17).
      await ctx.scheduler.runAt(
        Math.max(now, startsAt - SUPER_T_REMINDER_LEAD_MS),
        internal.superT.deliverGateReminder,
        { weekKey, slot, userId }
      );
    }

    return { ok: true as const, added: added.length, removed: removed.length };
  },
});

/** N31, re-checked at fire time: still assigned, not yet reminded, not started. */
export const deliverGateReminder = internalMutation({
  args: { weekKey: v.string(), slot: v.number(), userId: v.id("users") },
  handler: async (ctx, { weekKey, slot, userId }) => {
    const row = await gateRow(ctx, weekKey, slot);
    if (!row || !row.assigneeIds.includes(userId)) return { delivered: false, reason: "not_assigned" };
    if (row.remindedUserIds.includes(userId)) return { delivered: false, reason: "already_reminded" };
    if (Date.now() >= superTGateStart(weekKey, slot)) return { delivered: false, reason: "started" };

    await ctx.db.patch(row._id, { remindedUserIds: [...row.remindedUserIds, userId] });
    await ctx.scheduler.runAfter(0, internal.notifications.dispatch, {
      title: "Super T soon",
      body: `Your Super T gate starts soon: ${superTGateLabel(slot)}.`,
      ...notificationCommon({
        audience: { type: "users", userIds: [userId] },
        deepLink: { type: "super_t_gate", id: `${weekKey}#${slot}` },
        kind: "N31",
      }),
    });
    return { delivered: true };
  },
});

/**
 * N29, Sunday at 1PM and 8PM: the elder of every clan with an empty gate in
 * the coming Super T (AC-18). A clan with both gates filled, or no elder,
 * reminds nobody.
 */
export const remindElders = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const weekKey = superTWeekKey(now);
    const clans = await orderedClans(ctx);
    const rows = await weekRows(ctx, weekKey);
    let reminded = 0;

    for (const [index, clan] of clans.entries()) {
      const empty = superTSlotsForClanIndex(index, clans.length).filter(
        (slot) => (rows.get(slot)?.assigneeIds.length ?? 0) === 0
      );
      if (empty.length === 0) continue;
      const elders = await clanElderIds(ctx, clan._id);
      if (elders.length === 0) continue;
      reminded += 1;
      await ctx.scheduler.runAfter(0, internal.notifications.dispatch, {
        title: "Super T gates to fill",
        body:
          empty.length === 1
            ? `${clan.name} still has a gate with nobody on it: ${superTGateLabel(empty[0] as number)}. The deadline is Monday at 4PM.`
            : `${clan.name} still has ${empty.length} gates with nobody on them. The deadline is Monday at 4PM.`,
        ...notificationCommon({
          audience: { type: "users", userIds: elders },
          deepLink: { type: "super_t_elder", id: clan._id },
          kind: "N29",
        }),
      });
    }
    return { reminded };
  },
});

/** The clan's record for the last 12 weeks, newest first (AC-23). */
export const getClanHistory = query({
  args: { clanId: v.id("clans"), now: v.number() },
  handler: async (ctx, { clanId, now }) => {
    if (!(await getClanAccessOrNull(ctx, clanId))) return null;
    const current = superTWeekKey(now);
    const oldest = superTShiftWeek(current, SUPER_T_HISTORY_WEEKS);
    const rows = await ctx.db
      .query("superTGates")
      .withIndex("by_clan_week", (q) =>
        q.eq("clanId", clanId).gte("weekKey", oldest).lte("weekKey", current)
      )
      .collect();
    return await historyRows(ctx, rows.filter((r) => r.outcome !== undefined));
  },
});

async function historyRows(ctx: QueryCtx, rows: GateRow[]) {
  const sorted = [...rows].sort((a, b) =>
    a.weekKey === b.weekKey ? a.slot - b.slot : b.weekKey.localeCompare(a.weekKey)
  );
  return await Promise.all(
    sorted.map(async (r) => {
      const clan = await ctx.db.get(r.clanId);
      return {
        weekKey: r.weekKey,
        slot: r.slot,
        label: superTGateLabel(r.slot),
        clanId: r.clanId,
        clanName: clan?.name ?? "",
        outcome: r.outcome as "observed" | "not_observed",
        markedByMedia: r.markedNotObservedAt !== undefined,
        assignees: await Promise.all(r.assigneeIds.map((id) => personName(ctx, id))),
      };
    })
  );
}

// ── Media's side (AC-20 to AC-24) ────────────────────────────────────────

/**
 * The week's 24 gates for Media, with names and phone numbers. Phones are
 * only ever given for this week's assignees (ST1-04).
 */
export const getMediaWeek = query({
  args: { now: v.number() },
  handler: async (ctx, { now }) => {
    if (!(await getRadioAuthorityOrNull(ctx))) return null;
    const weekKey = superTWeekKey(now);
    const clans = await orderedClans(ctx);
    const rows = await weekRows(ctx, weekKey);
    const pastDeadline = now >= superTDeadline(weekKey);

    const gates = await Promise.all(
      Array.from({ length: SUPER_T_SLOTS }, async (_, slot) => {
        const row = rows.get(slot);
        const clan = clans[superTClanIndexForSlot(slot, clans.length)];
        const assigneeIds = row?.assigneeIds ?? [];
        return {
          slot,
          label: superTGateLabel(slot),
          startsAt: superTGateStart(weekKey, slot),
          clanName: clan?.name ?? "",
          state: gateState(row, weekKey, slot, now),
          empty: assigneeIds.length === 0,
          markedNotObserved: row?.markedNotObservedAt !== undefined,
          canMark:
            assigneeIds.length > 0 &&
            now >= superTGateStart(weekKey, slot) &&
            now < superTWeekEnd(weekKey),
          assignees: await Promise.all(
            assigneeIds.map(async (userId) => ({
              userId,
              name: await personName(ctx, userId),
              phone: await personPhone(ctx, userId),
            }))
          ),
        };
      })
    );

    return {
      weekKey,
      deadline: superTDeadline(weekKey),
      pastDeadline,
      emptyCount: gates.filter((g) => g.empty).length,
      gates,
    };
  },
});

async function requireMarkableGate(ctx: MutationCtx, weekKey: string, slot: number) {
  const now = Date.now();
  if (!Number.isInteger(slot) || slot < 0 || slot >= SUPER_T_SLOTS) {
    throw new Error("That gate does not exist");
  }
  if (now < superTGateStart(weekKey, slot)) throw new Error(SUPER_T_ERRORS.NOT_STARTED);
  if (now >= superTWeekEnd(weekKey)) throw new Error(SUPER_T_ERRORS.WEEK_OVER);
  const row = await gateRow(ctx, weekKey, slot);
  if (!row || row.assigneeIds.length === 0) throw new Error(SUPER_T_ERRORS.GATE_EMPTY);
  return { row, now };
}

/** Media marks a gate where nobody turned up (AC-22). N32 to the elder. */
export const markNotObserved = mutation({
  args: { weekKey: v.string(), slot: v.number() },
  handler: async (ctx, { weekKey, slot }) => {
    const actor = await requireRadioAuthority(ctx);
    const { row, now } = await requireMarkableGate(ctx, weekKey, slot);
    if (row.markedNotObservedAt !== undefined) return { ok: true as const, alreadyMarked: true };

    await ctx.db.patch(row._id, {
      markedNotObservedAt: now,
      markedNotObservedBy: actor._id,
      // A gate that has already ended had its record written as observed;
      // the mark corrects it. One still running is recorded when it ends.
      ...(row.outcome !== undefined ? { outcome: "not_observed" as const } : {}),
      updatedAt: now,
    });
    await logActivity(ctx, {
      actorUserId: actor._id,
      action: "superT.gate_marked_not_observed",
      targetType: "superTGates",
      targetId: `${weekKey}#${slot}`,
      metadata: { clanId: row.clanId, weekKey, slot },
    });

    const elders = await clanElderIds(ctx, row.clanId);
    if (elders.length > 0) {
      const clan = await ctx.db.get(row.clanId);
      await ctx.scheduler.runAfter(0, internal.notifications.dispatch, {
        title: "Super T gate not observed",
        body: `Media recorded ${clan?.name ?? "your clan"}'s Super T gate on ${superTGateLabel(slot)} as not observed.`,
        ...notificationCommon({
          audience: { type: "users", userIds: elders },
          deepLink: { type: "super_t_elder", id: row.clanId },
          createdBy: actor._id,
          kind: "N32",
        }),
      });
    }
    return { ok: true as const, alreadyMarked: false };
  },
});

/** Undo a mark until the week's Super T is over. Tells nobody. */
export const unmarkNotObserved = mutation({
  args: { weekKey: v.string(), slot: v.number() },
  handler: async (ctx, { weekKey, slot }) => {
    const actor = await requireRadioAuthority(ctx);
    const { row, now } = await requireMarkableGate(ctx, weekKey, slot);
    if (row.markedNotObservedAt === undefined) return { ok: true as const };
    await ctx.db.patch(row._id, {
      markedNotObservedAt: undefined,
      markedNotObservedBy: undefined,
      ...(row.outcome !== undefined ? { outcome: "observed" as const } : {}),
      updatedAt: now,
    });
    await logActivity(ctx, {
      actorUserId: actor._id,
      action: "superT.gate_mark_undone",
      targetType: "superTGates",
      targetId: `${weekKey}#${slot}`,
      metadata: { clanId: row.clanId, weekKey, slot },
    });
    return { ok: true as const };
  },
});

/** Every clan's record for the last 12 weeks, newest first (AC-23). */
export const getMediaHistory = query({
  args: { now: v.number(), clanId: v.optional(v.id("clans")) },
  handler: async (ctx, { now, clanId }) => {
    if (!(await getRadioAuthorityOrNull(ctx))) return null;
    const current = superTWeekKey(now);
    const weeks = Array.from({ length: SUPER_T_HISTORY_WEEKS + 1 }, (_, i) =>
      superTShiftWeek(current, i)
    );
    const rows = (
      await Promise.all(
        weeks.map((weekKey) =>
          ctx.db
            .query("superTGates")
            .withIndex("by_week_slot", (q) => q.eq("weekKey", weekKey))
            .collect()
        )
      )
    )
      .flat()
      .filter((r) => r.outcome !== undefined && (!clanId || r.clanId === clanId));
    const clans = await orderedClans(ctx);
    return {
      clans: clans.map((c) => ({ _id: c._id, name: c.name })),
      rows: await historyRows(ctx, rows),
    };
  },
});

/**
 * Hourly: write the record of every gate that has ended and has none yet
 * (AC-20). Empty or marked is not observed; otherwise observed. Looks back
 * two days, into the Super T before when the week has just turned over, so a
 * missed run catches up.
 */
export const recordEndedGates = internalMutation({
  args: {},
  handler: async (ctx) => {
    const now = Date.now();
    const clans = await orderedClans(ctx);
    if (clans.length === 0) return { recorded: 0 };
    const current = superTWeekKey(now);
    let recorded = 0;

    for (const weekKey of [superTShiftWeek(current, 1), current]) {
      const rows = await weekRows(ctx, weekKey);
      for (let slot = 0; slot < SUPER_T_SLOTS; slot++) {
        const endsAt = superTGateEnd(weekKey, slot);
        // Ended, and within the catch-up window. The window keeps a first
        // deploy from writing a record for weeks before the rota existed.
        if (now < endsAt || now - endsAt > RECORD_CATCH_UP_MS) continue;
        const row = rows.get(slot);
        if (row?.outcome !== undefined) continue;
        const observed =
          !!row && row.assigneeIds.length > 0 && row.markedNotObservedAt === undefined;
        const outcome = observed ? ("observed" as const) : ("not_observed" as const);
        if (row) {
          await ctx.db.patch(row._id, { outcome, updatedAt: now });
        } else {
          const clan = clans[superTClanIndexForSlot(slot, clans.length)] as Doc<"clans">;
          await ctx.db.insert("superTGates", {
            weekKey,
            slot,
            clanId: clan._id,
            assigneeIds: [],
            remindedUserIds: [],
            outcome,
            updatedAt: now,
          });
        }
        recorded += 1;
      }
    }
    return { recorded };
  },
});

// ── The member's side (AC-19) ────────────────────────────────────────────

/** The caller's gate in the coming Super T, until it ends, for the Home card. */
export const getMyGate = query({
  args: { now: v.number() },
  handler: async (ctx, { now }) => {
    const user = await getCurrentUser(ctx);
    if (!user) return null;
    const weekKey = superTWeekKey(now);
    const rows = await weekRows(ctx, weekKey);
    const mine = [...rows.values()]
      .filter((r) => r.assigneeIds.includes(user._id) && now < superTGateEnd(weekKey, r.slot))
      .sort((a, b) => a.slot - b.slot)[0];
    if (!mine) return null;
    return {
      weekKey,
      slot: mine.slot,
      label: superTGateLabel(mine.slot),
      startsAt: superTGateStart(weekKey, mine.slot),
      endsAt: superTGateEnd(weekKey, mine.slot),
    };
  },
});
