import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { internal } from "../_generated/api";
import {
  DEFAULT_REFERENCE_FORMAT,
  FINANCE_DEPARTMENT_NAME,
  GIVING_ACTOR_ROLE_LABELS,
  GIVING_FIELD_LABELS,
  MOBILE_MONEY_LABELS,
  buildGivingAlertBody,
  diffGivingMethodDetails,
  firstGivingIssue,
  givingCategorySchema,
  givingMethodDetailsSchema,
  givingMethodLabel,
  givingMethodNumber,
  givingNumberChanged,
  maskDigits,
  normaliseDigits,
  referenceFormatSchema,
  type GivingActorRole,
  type GivingChangeAction,
  type GivingEntityType,
  type GivingFieldChange,
  type GivingMethodDetails,
  type GivingMethodKind,
} from "@klt-cyber/shared";
import {
  getPastoralDepartmentId,
  hasActiveDepartmentRole,
  isActiveSystemAdmin,
  logActivity,
  requireUser,
} from "./authz";
import { notificationCommon } from "./reminders";

/**
 * Giving's authorization, history and alert helpers (spec 0028).
 *
 * Every giving mutation is written as a plain `…Op(ctx, actorUserId, args)`
 * function here, and `convex/giving.ts` wraps each in a mutation that resolves
 * the caller first. Two reasons. The harness cannot stand up Better Auth, so
 * this is the only way `convex/giving.test.ts` can drive a real write as a
 * named person (AC-22). And it keeps one rule visible: every op starts with
 * `assertGivingRole` and ends with `recordGivingChange`, so no write can skip
 * the role check or the history.
 *
 * Errors a person should read are plain `Error`s; a stale edit carries the
 * `GIVING_STALE:` prefix so the portal can reload the form (AC-23). The
 * portal's `errorMessage` strips the prefix for display.
 */

export type GivingRole = GivingActorRole;

export const STALE_MESSAGE =
  "GIVING_STALE: This changed since you opened it. Review the latest and try again.";
export const NOTHING_CHANGED = "Nothing changed.";
const NOT_ALLOWED = "You don't have permission to change giving settings.";

/** The Finance department's id, or null when it is not seeded. */
export async function getFinanceDepartmentId(
  ctx: QueryCtx | MutationCtx
): Promise<Id<"departments"> | null> {
  const dept = await ctx.db
    .query("departments")
    .withIndex("by_name", (q) => q.eq("name", FINANCE_DEPARTMENT_NAME))
    .first();
  return dept?._id ?? null;
}

/**
 * The caller's giving role: Finance's HOD, a Finance delegate, or a System
 * Admin. Null for everyone else, including a Finance roster member.
 *
 * The precedence is the REVERSE of `resolveDepartmentShellRole`'s, on purpose.
 * The shell ranks System Admin first because there it holds everything; in
 * giving the System Admin holds the least (switch a method off, nothing else,
 * SRS 4.11.2). Ranked first, a System Admin who is also Finance's HOD would be
 * locked out of the HOD's own edits, and their history rows would name the
 * wrong role. So a Finance appointment wins, and System Admin is the fallback.
 *
 * `role` is the highest ranked one; `roles` is every giving role held, in the
 * same order. Permission checks use `roles`, so a System Admin who is also a
 * Finance delegate keeps the System Admin's switch off (AC-21).
 */
export async function givingRoleOf(
  ctx: QueryCtx | MutationCtx,
  userId: Id<"users">
): Promise<{
  role: GivingRole;
  roles: GivingRole[];
  financeDepartmentId: Id<"departments">;
} | null> {
  const financeDepartmentId = await getFinanceDepartmentId(ctx);
  if (!financeDepartmentId) return null;
  const roles: GivingRole[] = [];
  if (await hasActiveDepartmentRole(ctx, userId, financeDepartmentId, ["hod"])) roles.push("hod");
  if (await hasActiveDepartmentRole(ctx, userId, financeDepartmentId, ["department_admin"])) {
    roles.push("delegate");
  }
  if (await isActiveSystemAdmin(ctx, userId)) roles.push("system_admin");
  if (roles.length === 0) return null;
  return { role: roles[0], roles, financeDepartmentId };
}

/**
 * Throws unless `userId` holds one of `allowed` (FN2-01, AC-22). Each mutation
 * names its roles here, never a shell capability: `viewGiving` is a page gate
 * only, because the System Admin may switch a method off and nothing else.
 * The returned `role` is the highest ranked held role that grants this action,
 * which is what the history row records.
 */
export async function assertGivingRole(
  ctx: QueryCtx | MutationCtx,
  userId: Id<"users">,
  allowed: readonly GivingRole[]
): Promise<{ actor: Doc<"users">; role: GivingRole; financeDepartmentId: Id<"departments"> }> {
  const actor = await ctx.db.get(userId);
  if (!actor || actor.deletedAt !== undefined) throw new Error("Not authenticated");
  const resolved = await givingRoleOf(ctx, userId);
  const granting = resolved?.roles.find((r) => allowed.includes(r));
  if (!resolved || !granting) throw new Error(NOT_ALLOWED);
  return { actor, role: granting, financeDepartmentId: resolved.financeDepartmentId };
}

/** The signed in caller, then {@link assertGivingRole}. */
export async function requireGivingRole(
  ctx: QueryCtx | MutationCtx,
  allowed: readonly GivingRole[]
) {
  const user = await requireUser(ctx);
  return assertGivingRole(ctx, user._id, allowed);
}

/** "First Last", or "Deleted user" once spec 0008 has anonymised the row. */
export function displayName(user: Doc<"users"> | null): string {
  if (!user || user.deletedAt !== undefined) return "Deleted user";
  const name = [user.firstName, user.lastName].filter(Boolean).join(" ").trim();
  return name || user.email;
}

/** The active Pastoral HOD's user ids (usually one, empty when the seat is vacant). */
export async function activePastoralHodIds(
  ctx: QueryCtx | MutationCtx
): Promise<Id<"users">[]> {
  const pastoralId = await getPastoralDepartmentId(ctx);
  if (!pastoralId) return [];
  const rows = await ctx.db
    .query("roleAssignments")
    .withIndex("by_departmentId", (q) => q.eq("departmentId", pastoralId))
    .filter((q) => q.and(q.eq(q.field("status"), "active"), q.eq(q.field("roleType"), "hod")))
    .collect();
  // A deleted account still holding the seat can't read an alert, so it
  // doesn't count: the dashboard's "seat is empty" warning agrees with N42.
  const live: Id<"users">[] = [];
  for (const r of rows) {
    const user = await ctx.db.get(r.userId);
    if (user && user.deletedAt === undefined) live.push(r.userId);
  }
  return live;
}

/** True when `userId` is the active Pastoral HOD (they may open one change, AC-28). */
export async function isActivePastoralHod(
  ctx: QueryCtx | MutationCtx,
  userId: Id<"users">
): Promise<boolean> {
  return (await activePastoralHodIds(ctx)).includes(userId);
}

/** N42's recipients (AC-26): the active Pastoral HOD and every active System Admin, minus the actor. */
export async function givingAlertRecipients(
  ctx: QueryCtx | MutationCtx,
  actorUserId: Id<"users">
): Promise<Id<"users">[]> {
  const admins = await ctx.db
    .query("roleAssignments")
    .withIndex("by_roleType", (q) => q.eq("roleType", "system_admin"))
    .filter((q) => q.eq(q.field("status"), "active"))
    .collect();
  const ids = new Set<Id<"users">>([
    ...(await activePastoralHodIds(ctx)),
    ...admins.map((r) => r.userId),
  ]);
  ids.delete(actorUserId);
  const live: Id<"users">[] = [];
  for (const id of ids) {
    const user = await ctx.db.get(id);
    if (user && user.deletedAt === undefined) live.push(id);
  }
  return live;
}

type Actor = Awaited<ReturnType<typeof assertGivingRole>>;

/**
 * Writes the one `givingChanges` row and the one `activityLogs` entry every
 * data changing giving mutation owes (AC-24), and, when `alert` is given,
 * schedules N42 from the same transaction (AC-26): queued if and only if the
 * change commits. Nothing is scheduled when there is nobody to tell, and
 * `notified` records whether anything was.
 */
export async function recordGivingChange(
  ctx: MutationCtx,
  actor: Actor,
  change: {
    entityType: GivingEntityType;
    entityId: string;
    entityLabel: string;
    methodKind?: GivingMethodKind;
    action: GivingChangeAction;
    changes: GivingFieldChange[];
    alert?: "created" | "updated" | "switched_on" | "switched_off" | "reference_format";
  }
): Promise<Id<"givingChanges">> {
  const recipients = change.alert ? await givingAlertRecipients(ctx, actor.actor._id) : [];
  const notified = recipients.length > 0;

  const changeId = await ctx.db.insert("givingChanges", {
    at: Date.now(),
    actorUserId: actor.actor._id,
    actorRole: actor.role,
    entityType: change.entityType,
    entityId: change.entityId,
    entityLabel: change.entityLabel,
    ...(change.methodKind ? { methodKind: change.methodKind } : {}),
    action: change.action,
    changes: change.changes,
    notified,
  });

  await logActivity(ctx, {
    actorUserId: actor.actor._id,
    action: `giving.${change.entityType}.${change.action}`,
    targetType: "givingChange",
    targetId: changeId,
    metadata: { changeId },
    departmentId: actor.financeDepartmentId,
  });

  if (change.alert && notified) {
    await ctx.scheduler.runAfter(0, internal.notifications.dispatch, {
      title: "Giving details changed",
      body: buildGivingAlertBody({
        methodLabel: change.entityLabel,
        action: change.alert,
        changes: change.changes,
        actorName: displayName(actor.actor),
        actorRoleLabel: GIVING_ACTOR_ROLE_LABELS[actor.role],
      }),
      ...notificationCommon({
        audience: { type: "users", userIds: recipients },
        deepLink: { type: "giving_change", id: changeId },
        createdBy: actor.actor._id,
        kind: "N42",
      }),
    });
  }

  return changeId;
}

// ── Small shared pieces ─────────────────────────────────────────────────────

/** A timestamp strictly after `previous`, so two quick edits never share a stale token. */
function nextUpdatedAt(previous: number): number {
  return Math.max(Date.now(), previous + 1);
}

function parseOrThrow<T>(result: { success: true; data: T } | { success: false; error: unknown }): T {
  if (!result.success) {
    throw new Error(firstGivingIssue(result.error as Parameters<typeof firstGivingIssue>[0]));
  }
  return result.data;
}

/** The current reference format and its version; an absent row is the default at version 0. */
export async function readReferenceFormat(ctx: QueryCtx | MutationCtx) {
  const row = await ctx.db.query("givingSettings").first();
  return {
    row,
    referenceFormat: row?.referenceFormat ?? DEFAULT_REFERENCE_FORMAT,
    version: row?.version ?? 0,
  };
}

/** Active categories in Finance's order. */
export async function activeCategories(ctx: QueryCtx | MutationCtx) {
  return await ctx.db
    .query("givingCategories")
    .withIndex("by_active_sortOrder", (q) => q.eq("active", true))
    .collect();
}

const KIND_ORDER: Record<GivingMethodKind, number> = { bank: 0, mtn: 1, airtel: 2 };

/** Methods sorted for display: banks by `sortOrder`, then MTN, then Airtel (AC-1). */
export function sortMethods<T extends { kind: GivingMethodKind; sortOrder: number }>(rows: T[]): T[] {
  return [...rows].sort(
    (a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.sortOrder - b.sortOrder
  );
}

async function allCategories(ctx: MutationCtx) {
  return await ctx.db.query("givingCategories").collect();
}

function categoryChangeList(
  before: { name: string; description?: string; referenceCode: string } | null,
  after: { name: string; description?: string; referenceCode: string }
): GivingFieldChange[] {
  const fields = [
    ["name", GIVING_FIELD_LABELS.name],
    ["description", GIVING_FIELD_LABELS.description],
    ["referenceCode", GIVING_FIELD_LABELS.referenceCode],
  ] as const;
  const out: GivingFieldChange[] = [];
  for (const [key, label] of fields) {
    const next = after[key] || undefined;
    if (!before) {
      if (next !== undefined) out.push({ field: label, new: next });
      continue;
    }
    const prev = before[key] || undefined;
    if (prev !== next) out.push({ field: label, old: prev, new: next });
  }
  return out;
}

async function assertCategoryUnique(
  ctx: MutationCtx,
  candidate: { name: string; referenceCode: string; active: boolean },
  selfId: Id<"givingCategories"> | null
) {
  const sameCode = await ctx.db
    .query("givingCategories")
    .withIndex("by_referenceCode", (q) => q.eq("referenceCode", candidate.referenceCode))
    .collect();
  if (sameCode.some((c) => c._id !== selfId)) {
    throw new Error(`Another category already uses the reference code ${candidate.referenceCode}.`);
  }
  if (candidate.active) {
    const lower = candidate.name.toLowerCase();
    const clash = (await activeCategories(ctx)).find(
      (c) => c._id !== selfId && c.name.toLowerCase() === lower
    );
    if (clash) throw new Error(`An active category is already called “${clash.name}”.`);
  }
}

// ── Category ops (AC-15): Finance HOD and delegates ──────────────────────────

const CATEGORY_ROLES = ["hod", "delegate"] as const;

export async function createCategoryOp(
  ctx: MutationCtx,
  actorUserId: Id<"users">,
  args: { name: string; description?: string; referenceCode: string }
): Promise<Id<"givingCategories">> {
  const actor = await assertGivingRole(ctx, actorUserId, CATEGORY_ROLES);
  const clean = parseOrThrow(givingCategorySchema.safeParse(args));
  await assertCategoryUnique(ctx, { ...clean, active: true }, null);

  const all = await allCategories(ctx);
  const sortOrder = all.reduce((max, c) => Math.max(max, c.sortOrder), 0) + 1;
  const categoryId = await ctx.db.insert("givingCategories", {
    name: clean.name,
    ...(clean.description ? { description: clean.description } : {}),
    referenceCode: clean.referenceCode,
    sortOrder,
    active: true,
    updatedAt: Date.now(),
  });

  await recordGivingChange(ctx, actor, {
    entityType: "category",
    entityId: categoryId,
    entityLabel: clean.name,
    action: "created",
    changes: categoryChangeList(null, clean),
  });
  return categoryId;
}

export async function updateCategoryOp(
  ctx: MutationCtx,
  actorUserId: Id<"users">,
  args: {
    categoryId: Id<"givingCategories">;
    expectedUpdatedAt: number;
    name?: string;
    description?: string;
    referenceCode?: string;
  }
): Promise<void> {
  const actor = await assertGivingRole(ctx, actorUserId, CATEGORY_ROLES);
  const current = await ctx.db.get(args.categoryId);
  if (!current) throw new Error("That category no longer exists.");
  if (current.updatedAt !== args.expectedUpdatedAt) throw new Error(STALE_MESSAGE);

  const clean = parseOrThrow(
    givingCategorySchema.safeParse({
      name: args.name ?? current.name,
      description: args.description ?? current.description ?? "",
      referenceCode: args.referenceCode ?? current.referenceCode,
    })
  );
  const changes = categoryChangeList(current, clean);
  if (changes.length === 0) throw new Error(NOTHING_CHANGED);
  await assertCategoryUnique(ctx, { ...clean, active: current.active }, current._id);

  await ctx.db.patch(current._id, {
    name: clean.name,
    description: clean.description,
    referenceCode: clean.referenceCode,
    updatedAt: nextUpdatedAt(current.updatedAt),
  });
  await recordGivingChange(ctx, actor, {
    entityType: "category",
    entityId: current._id,
    entityLabel: clean.name,
    action: "updated",
    changes,
  });
}

export async function setCategoryActiveOp(
  ctx: MutationCtx,
  actorUserId: Id<"users">,
  args: { categoryId: Id<"givingCategories">; expectedUpdatedAt: number; active: boolean }
): Promise<void> {
  const actor = await assertGivingRole(ctx, actorUserId, CATEGORY_ROLES);
  const current = await ctx.db.get(args.categoryId);
  if (!current) throw new Error("That category no longer exists.");
  if (current.updatedAt !== args.expectedUpdatedAt) throw new Error(STALE_MESSAGE);
  if (current.active === args.active) throw new Error(NOTHING_CHANGED);
  if (args.active) {
    await assertCategoryUnique(ctx, { ...current, active: true }, current._id);
  }

  await ctx.db.patch(current._id, {
    active: args.active,
    updatedAt: nextUpdatedAt(current.updatedAt),
  });
  await recordGivingChange(ctx, actor, {
    entityType: "category",
    entityId: current._id,
    entityLabel: current.name,
    action: args.active ? "switched_on" : "switched_off",
    changes: [statusChange(args.active)],
  });
}

function statusChange(active: boolean): GivingFieldChange {
  return active
    ? { field: GIVING_FIELD_LABELS.status, old: "Off", new: "On" }
    : { field: GIVING_FIELD_LABELS.status, old: "On", new: "Off" };
}

/** Rewrites `sortOrder` to match `orderedIds` and returns one change per item whose position moved. */
async function applyOrder<T extends "givingCategories" | "givingMethods">(
  ctx: MutationCtx,
  rows: Array<Doc<T> & { sortOrder: number }>,
  orderedIds: Id<T>[],
  labelOf: (row: Doc<T>) => string
): Promise<GivingFieldChange[]> {
  const ids = new Set(rows.map((r) => r._id as string));
  if (orderedIds.length !== rows.length || new Set(orderedIds).size !== orderedIds.length || orderedIds.some((id) => !ids.has(id))) {
    throw new Error("The list changed while you were reordering. Reload and try again.");
  }
  const before = [...rows].sort((a, b) => a.sortOrder - b.sortOrder);
  const oldPosition = new Map(before.map((r, i) => [r._id as string, i + 1]));
  const byId = new Map(rows.map((r) => [r._id as string, r]));
  const changes: GivingFieldChange[] = [];
  for (let i = 0; i < orderedIds.length; i++) {
    const row = byId.get(orderedIds[i])!;
    const was = oldPosition.get(orderedIds[i])!;
    if (was !== i + 1) {
      changes.push({ field: labelOf(row), old: String(was), new: String(i + 1) });
    }
  }
  if (changes.length === 0) throw new Error(NOTHING_CHANGED);
  for (let i = 0; i < orderedIds.length; i++) {
    const row = byId.get(orderedIds[i])!;
    if (row.sortOrder !== i + 1) {
      // Reordering touches only the position, not the stale edit token: an
      // open edit form for a category is still editing the same values.
      await ctx.db.patch(row._id, { sortOrder: i + 1 } as never);
    }
  }
  return changes;
}

export async function reorderCategoriesOp(
  ctx: MutationCtx,
  actorUserId: Id<"users">,
  args: { orderedIds: Id<"givingCategories">[] }
): Promise<void> {
  const actor = await assertGivingRole(ctx, actorUserId, CATEGORY_ROLES);
  const rows = await allCategories(ctx);
  const changes = await applyOrder(ctx, rows, args.orderedIds, (r) => r.name);
  await recordGivingChange(ctx, actor, {
    entityType: "category",
    entityId: "categories",
    entityLabel: "Category order",
    action: "reordered",
    changes,
  });
}

// ── Method ops (AC-16, AC-17, AC-19, AC-21): Finance HOD only, except switch off ──

function parseDetails(details: unknown): GivingMethodDetails {
  return parseOrThrow(givingMethodDetailsSchema.safeParse(details)) as GivingMethodDetails;
}

function storedDetails(details: GivingMethodDetails): GivingMethodDetails {
  if (details.kind === "bank") {
    const { note, ...rest } = details;
    return note ? { ...rest, note } : rest;
  }
  return details;
}

function assertConfirmed(details: GivingMethodDetails, confirmNumber: string | undefined) {
  const label = details.kind === "bank" ? "account number" : "pay number";
  if (confirmNumber === undefined || normaliseDigits(confirmNumber) !== givingMethodNumber(details)) {
    throw new Error(`Type the ${label} again to confirm it. The two don't match yet.`);
  }
}

export async function createMethodOp(
  ctx: MutationCtx,
  actorUserId: Id<"users">,
  args: { details: unknown; confirmNumber: string }
): Promise<Id<"givingMethods">> {
  const actor = await assertGivingRole(ctx, actorUserId, ["hod"]);
  const details = storedDetails(parseDetails(args.details));
  assertConfirmed(details, args.confirmNumber);

  const sameKind = await ctx.db
    .query("givingMethods")
    .withIndex("by_kind_active", (q) => q.eq("kind", details.kind))
    .collect();
  const sortOrder = sameKind.reduce((max, m) => Math.max(max, m.sortOrder), 0) + 1;
  const methodId = await ctx.db.insert("givingMethods", {
    kind: details.kind,
    details,
    active: false,
    sortOrder,
    version: 1,
    updatedAt: Date.now(),
  });

  await recordGivingChange(ctx, actor, {
    entityType: "method",
    entityId: methodId,
    entityLabel: givingMethodLabel(details),
    methodKind: details.kind,
    action: "created",
    changes: diffGivingMethodDetails(null, details),
    alert: "created",
  });
  return methodId;
}

export async function updateMethodOp(
  ctx: MutationCtx,
  actorUserId: Id<"users">,
  args: {
    methodId: Id<"givingMethods">;
    expectedVersion: number;
    details: unknown;
    confirmNumber?: string;
  }
): Promise<void> {
  const actor = await assertGivingRole(ctx, actorUserId, ["hod"]);
  const current = await ctx.db.get(args.methodId);
  if (!current) throw new Error("That payment method no longer exists.");
  if (current.version !== args.expectedVersion) throw new Error(STALE_MESSAGE);

  const details = storedDetails(parseDetails(args.details));
  if (details.kind !== current.kind) {
    throw new Error("A payment method's type can't be changed. Add a new method instead.");
  }
  const changes = diffGivingMethodDetails(current.details, details);
  if (changes.length === 0) throw new Error(NOTHING_CHANGED);
  if (givingNumberChanged(current.details, details)) {
    assertConfirmed(details, args.confirmNumber);
  }

  await ctx.db.patch(current._id, {
    details,
    version: current.version + 1,
    updatedAt: nextUpdatedAt(current.updatedAt),
  });
  await recordGivingChange(ctx, actor, {
    entityType: "method",
    entityId: current._id,
    entityLabel: givingMethodLabel(details),
    methodKind: details.kind,
    action: "updated",
    changes,
    alert: "updated",
  });
}

export async function setMethodActiveOp(
  ctx: MutationCtx,
  actorUserId: Id<"users">,
  args: { methodId: Id<"givingMethods">; expectedVersion: number; active: boolean }
): Promise<void> {
  // On: the HOD only. Off: the HOD or a System Admin (SRS 4.11.2, AC-21).
  const actor = await assertGivingRole(
    ctx,
    actorUserId,
    args.active ? ["hod"] : ["hod", "system_admin"]
  );
  const current = await ctx.db.get(args.methodId);
  if (!current) throw new Error("That payment method no longer exists.");
  if (current.version !== args.expectedVersion) throw new Error(STALE_MESSAGE);
  if (current.active === args.active) throw new Error(NOTHING_CHANGED);

  if (args.active && current.details.kind !== "bank") {
    // One active method per network. Read inside this transaction, so two
    // switch ons racing conflict under Convex's optimistic concurrency and
    // only one commits.
    const kind = current.details.kind;
    const other = await ctx.db
      .query("givingMethods")
      .withIndex("by_kind_active", (q) => q.eq("kind", kind).eq("active", true))
      .first();
    if (other && other._id !== current._id && other.details.kind !== "bank") {
      throw new Error(
        `${MOBILE_MONEY_LABELS[kind]} already has an active method (pay number ${maskDigits(other.details.payNumber)}, shown as ${other.details.recipientName}). Switch it off first.`
      );
    }
  }

  await ctx.db.patch(current._id, {
    active: args.active,
    version: current.version + 1,
    updatedAt: nextUpdatedAt(current.updatedAt),
  });
  await recordGivingChange(ctx, actor, {
    entityType: "method",
    entityId: current._id,
    entityLabel: givingMethodLabel(current.details),
    methodKind: current.kind,
    action: args.active ? "switched_on" : "switched_off",
    changes: [statusChange(args.active)],
    alert: args.active ? "switched_on" : "switched_off",
  });
}

export async function reorderMethodsOp(
  ctx: MutationCtx,
  actorUserId: Id<"users">,
  args: { kind: "bank"; orderedIds: Id<"givingMethods">[] }
): Promise<void> {
  const actor = await assertGivingRole(ctx, actorUserId, ["hod"]);
  const rows = await ctx.db
    .query("givingMethods")
    .withIndex("by_kind_active", (q) => q.eq("kind", "bank"))
    .collect();
  const changes = await applyOrder(ctx, rows, args.orderedIds, (r) => givingMethodLabel(r.details));
  await recordGivingChange(ctx, actor, {
    entityType: "method",
    entityId: "banks",
    entityLabel: "Bank order",
    methodKind: "bank",
    action: "reordered",
    changes,
  });
}

// ── Reference format (AC-20): Finance HOD only ──────────────────────────────

export async function setReferenceFormatOp(
  ctx: MutationCtx,
  actorUserId: Id<"users">,
  args: { expectedVersion: number; referenceFormat: string }
): Promise<{ notified: boolean }> {
  const actor = await assertGivingRole(ctx, actorUserId, ["hod"]);
  const current = await readReferenceFormat(ctx);
  if (current.version !== args.expectedVersion) throw new Error(STALE_MESSAGE);
  const next = parseOrThrow(referenceFormatSchema.safeParse(args.referenceFormat));
  if (next === current.referenceFormat) throw new Error(NOTHING_CHANGED);

  const now = Date.now();
  if (current.row) {
    await ctx.db.patch(current.row._id, {
      referenceFormat: next,
      version: current.version + 1,
      updatedAt: now,
    });
  } else {
    await ctx.db.insert("givingSettings", { referenceFormat: next, version: 1, updatedAt: now });
  }
  const changeId = await recordGivingChange(ctx, actor, {
    entityType: "settings",
    entityId: "settings",
    entityLabel: "Reference format",
    action: "updated",
    changes: [{ field: GIVING_FIELD_LABELS.referenceFormat, old: current.referenceFormat, new: next }],
    alert: "reference_format",
  });
  // The portal says "alerted" only when N42 actually went out.
  return { notified: (await ctx.db.get(changeId))?.notified ?? false };
}

/** The newest change for one entity, with who made it, for "last changed" lines. */
export async function lastChangeFor(ctx: QueryCtx, entityId: string) {
  const row = await ctx.db
    .query("givingChanges")
    .withIndex("by_entityId_at", (q) => q.eq("entityId", entityId))
    .order("desc")
    .first();
  if (!row) return null;
  return {
    at: row.at,
    actorName: displayName(await ctx.db.get(row.actorUserId)),
    actorRole: row.actorRole,
  };
}
