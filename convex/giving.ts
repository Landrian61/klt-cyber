import { v } from "convex/values";
import { paginationOptsValidator } from "convex/server";
import { mutation, query, type QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { GIVING_ACTOR_ROLE_LABELS, GIVING_HISTORY_FILTERS } from "@klt-cyber/shared";
import { getCurrentUser, requireUser } from "./lib/authz";
import {
  activeCategories,
  activePastoralHodIds,
  createCategoryOp,
  createMethodOp,
  displayName,
  givingRoleOf,
  isActivePastoralHod,
  lastChangeFor,
  readReferenceFormat,
  reorderCategoriesOp,
  reorderMethodsOp,
  setCategoryActiveOp,
  setMethodActiveOp,
  setReferenceFormatOp,
  sortMethods,
  updateCategoryOp,
  updateMethodOp,
} from "./lib/giving";

/**
 * Give and Finance giving settings (spec 0028).
 *
 * Members give outside the app: nothing here records an amount, a giver or a
 * payment. `getGiveScreen` is the phone's one read; everything else is
 * Finance's portal. Every mutation is a thin wrapper over an op in
 * `convex/lib/giving.ts`, which checks the caller's role through
 * `assertGivingRole` and writes the history through `recordGivingChange`.
 */

// ── The phone ───────────────────────────────────────────────────────────────

/**
 * Everything the Give tab shows (AC-1, AC-3, AC-5): active categories in
 * Finance's order, active methods (banks, then MTN, then Airtel), the
 * reference format, and the caller's surname for the reference prefill. Null
 * when signed out. Empty lists drive "Giving details are being updated".
 */
export const getGiveScreen = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (!user) return null;

    const categories = (await activeCategories(ctx)).map((c) => ({
      id: c._id,
      name: c.name,
      ...(c.description ? { description: c.description } : {}),
      referenceCode: c.referenceCode,
    }));
    const methods = sortMethods(
      await ctx.db
        .query("givingMethods")
        .withIndex("by_active", (q) => q.eq("active", true))
        .collect()
    ).map((m) => ({ id: m._id, kind: m.kind, details: m.details }));
    const { referenceFormat } = await readReferenceFormat(ctx);

    const profile = await ctx.db
      .query("memberProfiles")
      .withIndex("by_userId", (q) => q.eq("userId", user._id))
      .unique();
    const defaultSurname = profile?.lastName || user.lastName || "";

    return { categories, methods, referenceFormat, defaultSurname };
  },
});

// ── Finance's portal: reads ──────────────────────────────────────────────────

async function viewer(ctx: QueryCtx) {
  const user = await getCurrentUser(ctx);
  if (!user) return null;
  const resolved = await givingRoleOf(ctx, user._id);
  return resolved ? { user, ...resolved } : null;
}

/**
 * Every category and method, on and off, with when and by whom each was last
 * changed, plus the reference format and the caller's role (AC-14). Null for
 * anyone without `viewGiving` (Finance HOD, delegate, System Admin).
 */
export const getSettings = query({
  args: {},
  handler: async (ctx) => {
    const me = await viewer(ctx);
    if (!me) return null;

    const categoryRows = (await ctx.db.query("givingCategories").collect()).sort(
      (a, b) => a.sortOrder - b.sortOrder
    );
    const methodRows = sortMethods(await ctx.db.query("givingMethods").collect());
    const reference = await readReferenceFormat(ctx);

    return {
      callerRole: me.role,
      // Every giving role held: a System Admin who is also a delegate still
      // gets the System Admin's switch off (AC-21).
      callerRoles: me.roles,
      categories: await Promise.all(
        categoryRows.map(async (c) => ({
          id: c._id,
          name: c.name,
          ...(c.description ? { description: c.description } : {}),
          referenceCode: c.referenceCode,
          active: c.active,
          sortOrder: c.sortOrder,
          updatedAt: c.updatedAt,
          lastChange: await lastChangeFor(ctx, c._id),
        }))
      ),
      methods: await Promise.all(
        methodRows.map(async (m) => ({
          id: m._id,
          kind: m.kind,
          details: m.details,
          active: m.active,
          sortOrder: m.sortOrder,
          version: m.version,
          updatedAt: m.updatedAt,
          lastChange: await lastChangeFor(ctx, m._id),
        }))
      ),
      referenceFormat: reference.referenceFormat,
      referenceVersion: reference.version,
      referenceLastChange: await lastChangeFor(ctx, "settings"),
    };
  },
});

async function changeView(ctx: QueryCtx, row: Doc<"givingChanges">) {
  return {
    id: row._id,
    at: row.at,
    actorName: displayName(await ctx.db.get(row.actorUserId)),
    actorRole: row.actorRole,
    actorRoleLabel: GIVING_ACTOR_ROLE_LABELS[row.actorRole],
    entityType: row.entityType,
    entityLabel: row.entityLabel,
    ...(row.methodKind ? { methodKind: row.methodKind } : {}),
    action: row.action,
    changes: row.changes,
    notified: row.notified,
  };
}

/**
 * Change history, newest first (AC-25). For anyone without `viewGiving` it
 * returns an empty finished page rather than null, so a paginated hook on a
 * not found page has nothing to throw on.
 */
export const listChanges = query({
  args: {
    paginationOpts: paginationOptsValidator,
    filter: v.optional(v.union(...GIVING_HISTORY_FILTERS.map((f) => v.literal(f)))),
  },
  handler: async (ctx, { paginationOpts, filter }) => {
    const me = await viewer(ctx);
    if (!me) return { page: [], isDone: true, continueCursor: "" };

    const base =
      filter === "categories"
        ? ctx.db.query("givingChanges").withIndex("by_entityType_at", (q) => q.eq("entityType", "category"))
        : filter === "reference_format"
          ? ctx.db.query("givingChanges").withIndex("by_entityType_at", (q) => q.eq("entityType", "settings"))
          : filter === "banks"
            ? ctx.db
                .query("givingChanges")
                .withIndex("by_entityType_at", (q) => q.eq("entityType", "method"))
                .filter((q) => q.eq(q.field("methodKind"), "bank"))
            : filter === "mobile_money"
              ? ctx.db
                  .query("givingChanges")
                  .withIndex("by_entityType_at", (q) => q.eq("entityType", "method"))
                  .filter((q) => q.neq(q.field("methodKind"), "bank"))
              : ctx.db.query("givingChanges").withIndex("by_at");

    const result = await base.order("desc").paginate(paginationOpts);
    return {
      ...result,
      page: await Promise.all(result.page.map((row) => changeView(ctx, row))),
    };
  },
});

/**
 * One change in full, unmasked (AC-28): the bell's destination. The Finance
 * HOD, a delegate, a System Admin or the active Pastoral HOD; null for anyone
 * else, which the page shows as not found.
 */
export const getChange = query({
  args: { changeId: v.string() },
  handler: async (ctx, { changeId }) => {
    const user = await getCurrentUser(ctx);
    if (!user) return null;
    const allowed =
      (await givingRoleOf(ctx, user._id)) !== null || (await isActivePastoralHod(ctx, user._id));
    if (!allowed) return null;
    const id = ctx.db.normalizeId("givingChanges", changeId);
    const row = id ? await ctx.db.get(id) : null;
    return row ? await changeView(ctx, row) : null;
  },
});

/** The Finance Dashboard's "Giving at a glance" card (AC-29). Null without `viewGiving`. */
export const getDashboardSummary = query({
  args: {},
  handler: async (ctx) => {
    const me = await viewer(ctx);
    if (!me) return null;
    const methods = sortMethods(
      await ctx.db
        .query("givingMethods")
        .withIndex("by_active", (q) => q.eq("active", true))
        .collect()
    );
    return {
      activeCategoryCount: (await activeCategories(ctx)).length,
      activeMethods: await Promise.all(
        methods.map(async (m) => ({
          id: m._id,
          kind: m.kind,
          details: m.details,
          lastChange: await lastChangeFor(ctx, m._id),
        }))
      ),
      noActiveMethod: methods.length === 0,
      pastoralHodVacant: (await activePastoralHodIds(ctx)).length === 0,
    };
  },
});

// ── Finance's portal: writes ─────────────────────────────────────────────────

async function callerId(ctx: Parameters<typeof requireUser>[0]): Promise<Id<"users">> {
  return (await requireUser(ctx))._id;
}

export const createCategory = mutation({
  args: { name: v.string(), description: v.optional(v.string()), referenceCode: v.string() },
  handler: async (ctx, args) => createCategoryOp(ctx, await callerId(ctx), args),
});

export const updateCategory = mutation({
  args: {
    categoryId: v.id("givingCategories"),
    expectedUpdatedAt: v.number(),
    name: v.optional(v.string()),
    description: v.optional(v.string()),
    referenceCode: v.optional(v.string()),
  },
  handler: async (ctx, args) => updateCategoryOp(ctx, await callerId(ctx), args),
});

export const setCategoryActive = mutation({
  args: { categoryId: v.id("givingCategories"), expectedUpdatedAt: v.number(), active: v.boolean() },
  handler: async (ctx, args) => setCategoryActiveOp(ctx, await callerId(ctx), args),
});

export const reorderCategories = mutation({
  args: { orderedIds: v.array(v.id("givingCategories")) },
  handler: async (ctx, args) => reorderCategoriesOp(ctx, await callerId(ctx), args),
});

const methodDetailsArg = v.union(
  v.object({
    kind: v.literal("bank"),
    bankName: v.string(),
    accountName: v.string(),
    accountNumber: v.string(),
    branch: v.string(),
    note: v.optional(v.string()),
  }),
  v.object({
    kind: v.union(v.literal("mtn"), v.literal("airtel")),
    dialPattern: v.string(),
    payNumber: v.string(),
    recipientName: v.string(),
  })
);

export const createMethod = mutation({
  args: { details: methodDetailsArg, confirmNumber: v.string() },
  handler: async (ctx, args) => createMethodOp(ctx, await callerId(ctx), args),
});

export const updateMethod = mutation({
  args: {
    methodId: v.id("givingMethods"),
    expectedVersion: v.number(),
    details: methodDetailsArg,
    confirmNumber: v.optional(v.string()),
  },
  handler: async (ctx, args) => updateMethodOp(ctx, await callerId(ctx), args),
});

export const setMethodActive = mutation({
  args: { methodId: v.id("givingMethods"), expectedVersion: v.number(), active: v.boolean() },
  handler: async (ctx, args) => setMethodActiveOp(ctx, await callerId(ctx), args),
});

export const reorderMethods = mutation({
  args: { kind: v.literal("bank"), orderedIds: v.array(v.id("givingMethods")) },
  handler: async (ctx, args) => reorderMethodsOp(ctx, await callerId(ctx), args),
});

export const setReferenceFormat = mutation({
  args: { expectedVersion: v.number(), referenceFormat: v.string() },
  handler: async (ctx, args) => setReferenceFormatOp(ctx, await callerId(ctx), args),
});
