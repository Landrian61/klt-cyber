import { ConvexError, v } from "convex/values";
import { action, internalQuery, query } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import {
  AGE_BRACKETS,
  RADIO_AUTO_BROADCAST_FALLBACK_TITLE,
  SEX,
  USER_ROLES,
  buildRadioInsights,
  isSuperTProgram,
  kampalaDateKeyAt,
  previousRadioInsightsRange,
  radioInsightsProgramKey,
  radioInsightsRangeError,
  radioInsightsRangeWindow,
  superTWeekKeysInRange,
  PAUSED_DEPARTMENTS,
  type RadioInsightsBroadcast,
  type RadioInsightsFilters,
  type RadioInsightsGateRow,
  type RadioInsightsPerson,
  type RadioInsightsReport,
  type RadioInsightsStretch,
} from "@klt-cyber/shared";
import {
  getCurrentUser,
  hasRadioAuthority,
  isActiveSystemAdmin,
  isPastoralLeader,
} from "./lib/authz";
import { onAirBroadcast } from "./radio";

/**
 * Radio Insights (spec 0032, SRS RI1). Totals over the radio's listening and
 * Super T, for Media, Pastoral's leaders and the System Admin.
 *
 * The report is worked out on demand in an action, because a long range can
 * hold more listening than one query may read. The action pages through the
 * raw stretches and hands them to `buildRadioInsights`; only that function's
 * result, which holds totals and labels and never a person, goes back to the
 * page (AC-16).
 */

const PAGE_SIZE = 500;
/** People read per internal query. */
const PEOPLE_BATCH = 200;

const vFilters = v.object({
  from: v.string(),
  to: v.string(),
  program: v.optional(v.string()),
  clanId: v.optional(v.string()),
  sex: v.optional(v.union(...SEX.map((s) => v.literal(s)))),
  ageBracket: v.optional(v.union(...AGE_BRACKETS.map((a) => v.literal(a)))),
  departmentId: v.optional(v.string()),
  membership: v.optional(v.union(...USER_ROLES.map((r) => v.literal(r)))),
});

/** Whether a user may see Radio Insights (AC-1). */
export async function canViewRadioInsights(
  ctx: QueryCtx,
  userId: Id<"users">
): Promise<boolean> {
  return (
    (await hasRadioAuthority(ctx, userId)) ||
    (await isPastoralLeader(ctx, userId)) ||
    (await isActiveSystemAdmin(ctx, userId))
  );
}

async function viewerOrNull(ctx: QueryCtx): Promise<Doc<"users"> | null> {
  const user = await getCurrentUser(ctx);
  if (!user) return null;
  return (await canViewRadioInsights(ctx, user._id)) ? user : null;
}

function broadcastTitle(b: Doc<"radioBroadcasts">, program: Doc<"radioPrograms"> | null) {
  return program?.name ?? b.oneOffName ?? RADIO_AUTO_BROADCAST_FALLBACK_TITLE;
}

// ── The live card (AC-5) ───────────────────────────────────────────────────

export const getLive = query({
  args: {},
  handler: async (ctx) => {
    if (!(await viewerOrNull(ctx))) return null;
    const now = Date.now();
    const row = await ctx.db.query("radioStatus").first();
    const onAir = await onAirBroadcast(ctx, now);
    const program = onAir?.programId ? await ctx.db.get(onAir.programId) : null;
    return {
      listenersNow: row?.inAppListeners ?? 0,
      onAir: onAir ? broadcastTitle(onAir, program) : null,
    };
  },
});

// ── Filter choices (AC-3) ──────────────────────────────────────────────────

export const getFilterOptions = query({
  args: { from: v.string(), to: v.string() },
  handler: async (ctx, { from, to }) => {
    if (!(await viewerOrNull(ctx))) return null;
    const clans = await ctx.db.query("clans").withIndex("by_order").collect();
    const paused = new Set<string>(PAUSED_DEPARTMENTS);
    const departments = (await ctx.db.query("departments").withIndex("by_order").collect()).filter(
      (d) => !paused.has(d.name)
    );

    // Programs that aired in the range, and one-offs by name. A bad range
    // gives no programs rather than an error: the page explains the range.
    const programs = new Map<string, { key: string; name: string; oneOff: boolean }>();
    if (radioInsightsRangeError(from, to, kampalaDateKeyAt(Date.now())) === null) {
      const { start, end } = radioInsightsRangeWindow(from, to);
      const rows = await ctx.db
        .query("radioBroadcasts")
        .withIndex("by_startsAt", (q) => q.gte("startsAt", start).lt("startsAt", end))
        .collect();
      const programDocs = new Map<string, Doc<"radioPrograms"> | null>();
      for (const b of rows) {
        if (b.status === "cancelled") continue;
        const key = radioInsightsProgramKey(b);
        if (programs.has(key)) continue;
        let program: Doc<"radioPrograms"> | null = null;
        if (b.programId) {
          if (!programDocs.has(b.programId)) programDocs.set(b.programId, await ctx.db.get(b.programId));
          program = programDocs.get(b.programId) ?? null;
        }
        programs.set(key, { key, name: broadcastTitle(b, program), oneOff: !b.programId });
      }
    }

    return {
      clans: clans.map((c) => ({ id: c._id as string, name: c.name })),
      departments: departments.map((d) => ({ id: d._id as string, name: d.name })),
      programs: [...programs.values()].sort(
        (a, b) => Number(a.oneOff) - Number(b.oneOff) || a.name.localeCompare(b.name)
      ),
    };
  },
});

// ── The report's internal reads ────────────────────────────────────────────

export const checkViewer = internalQuery({
  args: {},
  handler: async (ctx) => (await viewerOrNull(ctx)) !== null,
});

/** Broadcasts starting in a window, a page at a time, with their program facts. */
export const broadcastsPage = internalQuery({
  args: { start: v.number(), end: v.number(), cursor: v.union(v.string(), v.null()) },
  handler: async (ctx, { start, end, cursor }) => {
    const page = await ctx.db
      .query("radioBroadcasts")
      .withIndex("by_startsAt", (q) => q.gte("startsAt", start).lt("startsAt", end))
      .paginate({ cursor, numItems: PAGE_SIZE });
    const programs = new Map<string, Doc<"radioPrograms"> | null>();
    const broadcasts: RadioInsightsBroadcast[] = [];
    for (const b of page.page) {
      let program: Doc<"radioPrograms"> | null = null;
      if (b.programId) {
        if (!programs.has(b.programId)) programs.set(b.programId, await ctx.db.get(b.programId));
        program = programs.get(b.programId) ?? null;
      }
      broadcasts.push({
        id: b._id,
        startsAt: b.startsAt,
        programKey: radioInsightsProgramKey(b),
        programName: broadcastTitle(b, program),
        oneOff: !b.programId,
        isSuperT: program ? isSuperTProgram(program) : false,
      });
    }
    return { broadcasts, isDone: page.isDone, continueCursor: page.continueCursor };
  },
});

/** One broadcast's listening stretches, a page at a time. */
export const stretchesPage = internalQuery({
  args: { broadcastId: v.id("radioBroadcasts"), cursor: v.union(v.string(), v.null()) },
  handler: async (ctx, { broadcastId, cursor }) => {
    const page = await ctx.db
      .query("listeningSessions")
      .withIndex("by_broadcastId", (q) => q.eq("broadcastId", broadcastId))
      .paginate({ cursor, numItems: PAGE_SIZE });
    const stretches: RadioInsightsStretch[] = page.page.map((s) => ({
      userId: s.userId,
      broadcastId: s.broadcastId,
      startedAt: s.startedAt,
      seconds: s.seconds,
    }));
    return { stretches, isDone: page.isDone, continueCursor: page.continueCursor };
  },
});

/** The facts the filters and breakdowns need about a batch of people (AC-4, AC-8). */
export const peopleFacts = internalQuery({
  args: { userIds: v.array(v.id("users")) },
  handler: async (ctx, { userIds }) => {
    const people: RadioInsightsPerson[] = [];
    for (const userId of userIds) {
      const user = await ctx.db.get(userId);
      const profile = await ctx.db
        .query("memberProfiles")
        .withIndex("by_userId", (q) => q.eq("userId", userId))
        .first();
      const memberships = await ctx.db
        .query("departmentMemberships")
        .withIndex("by_userId_status", (q) => q.eq("userId", userId).eq("status", "active"))
        .collect();
      const year = profile?.dateOfBirth?.year;
      people.push({
        userId,
        clanId: profile?.clanId ?? null,
        sex: profile?.sex ?? null,
        birth:
          year !== undefined
            ? { year, month: profile?.dateOfBirth?.month, day: profile?.dateOfBirth?.day }
            : null,
        membership: user && user.deletedAt === undefined ? user.role : null,
        departmentIds: [...new Set(memberships.map((m) => m.departmentId as string))],
      });
    }
    return people;
  },
});

/** Clans in order, departments, Super T rows and city totals for the range. */
export const rangeFacts = internalQuery({
  args: { from: v.string(), to: v.string() },
  handler: async (ctx, { from, to }) => {
    const clans = await ctx.db.query("clans").withIndex("by_order").collect();
    const departments = await ctx.db.query("departments").withIndex("by_order").collect();
    const gates: RadioInsightsGateRow[] = [];
    for (const weekKey of superTWeekKeysInRange(from, to)) {
      const rows = await ctx.db
        .query("superTGates")
        .withIndex("by_week_slot", (q) => q.eq("weekKey", weekKey))
        .collect();
      for (const r of rows) {
        gates.push({ weekKey: r.weekKey, slot: r.slot, clanId: r.clanId, outcome: r.outcome ?? null });
      }
    }
    const cityRows = await ctx.db
      .query("listeningByCity")
      .withIndex("by_dateKey", (q) => q.gte("dateKey", from).lte("dateKey", to))
      .collect();
    const cities = new Map<string, number>();
    for (const r of cityRows) cities.set(r.city, (cities.get(r.city) ?? 0) + r.seconds);
    return {
      clans: clans.map((c) => ({ id: c._id as string, name: c.name })),
      departments: departments.map((d) => ({ id: d._id as string, name: d.name })),
      gates,
      cities: [...cities.entries()].map(([city, seconds]) => ({ city, seconds })),
    };
  },
});

// ── The report (AC-6 to AC-13) ─────────────────────────────────────────────

export const getReport = action({
  args: { filters: vFilters },
  handler: async (ctx, { filters }): Promise<RadioInsightsReport> => {
    if (!(await ctx.runQuery(internal.radioInsights.checkViewer, {}))) {
      throw new ConvexError({ code: "RADIO_INSIGHTS_NOT_AUTHORIZED" });
    }
    const today = kampalaDateKeyAt(Date.now());
    const rangeError = radioInsightsRangeError(filters.from, filters.to, today);
    if (rangeError) throw new ConvexError({ code: rangeError });

    // The range and the period of the same length before it (AC-6).
    const previous = previousRadioInsightsRange(filters.from, filters.to);
    const start = radioInsightsRangeWindow(previous.from, previous.to).start;
    const end = radioInsightsRangeWindow(filters.from, filters.to).end;

    const broadcasts: RadioInsightsBroadcast[] = [];
    let cursor: string | null = null;
    for (;;) {
      const page: { broadcasts: RadioInsightsBroadcast[]; isDone: boolean; continueCursor: string } =
        await ctx.runQuery(internal.radioInsights.broadcastsPage, { start, end, cursor });
      broadcasts.push(...page.broadcasts);
      if (page.isDone) break;
      cursor = page.continueCursor;
    }

    const stretches: RadioInsightsStretch[] = [];
    for (const b of broadcasts) {
      let stretchCursor: string | null = null;
      for (;;) {
        const page: { stretches: RadioInsightsStretch[]; isDone: boolean; continueCursor: string } =
          await ctx.runQuery(internal.radioInsights.stretchesPage, {
            broadcastId: b.id as Id<"radioBroadcasts">,
            cursor: stretchCursor,
          });
        stretches.push(...page.stretches);
        if (page.isDone) break;
        stretchCursor = page.continueCursor;
      }
    }

    const userIds = [...new Set(stretches.map((s) => s.userId))] as Id<"users">[];
    const people: RadioInsightsPerson[] = [];
    for (let i = 0; i < userIds.length; i += PEOPLE_BATCH) {
      people.push(
        ...(await ctx.runQuery(internal.radioInsights.peopleFacts, {
          userIds: userIds.slice(i, i + PEOPLE_BATCH),
        }))
      );
    }

    const facts = await ctx.runQuery(internal.radioInsights.rangeFacts, {
      from: filters.from,
      to: filters.to,
    });

    return buildRadioInsights({
      filters: filters as RadioInsightsFilters,
      broadcasts,
      stretches,
      people,
      clans: facts.clans,
      departments: facts.departments,
      gates: facts.gates,
      cities: facts.cities,
    });
  },
});
