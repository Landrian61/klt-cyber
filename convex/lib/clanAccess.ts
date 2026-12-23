import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { getCurrentUser, isActiveSystemAdmin } from "./authz";

// Who may work in a clan's portal (spec 0031, AC-1, AC-25): that clan's active
// elder, and the System Admin for every clan (SRS F3-02). Nobody else, not
// even Administration: clan pastoral care is the elder's.

export type ClanStanding = "elder" | "system_admin";

/** The active elders of a clan. Normally one, and none while the post is empty. */
export async function clanElderIds(
  ctx: QueryCtx | MutationCtx,
  clanId: Id<"clans">
): Promise<Id<"users">[]> {
  const rows = await ctx.db
    .query("roleAssignments")
    .withIndex("by_clanId", (q) => q.eq("clanId", clanId))
    .collect();
  return rows
    .filter((r) => r.status === "active" && r.roleType === "clan_elder")
    .map((r) => r.userId);
}

/** The caller's standing in a clan, or null when they have none. */
export async function clanStandingOf(
  ctx: QueryCtx | MutationCtx,
  userId: Id<"users">,
  clanId: Id<"clans">
): Promise<ClanStanding | null> {
  const elders = await clanElderIds(ctx, clanId);
  if (elders.includes(userId)) return "elder";
  if (await isActiveSystemAdmin(ctx, userId)) return "system_admin";
  return null;
}

/**
 * The caller, the clan and their standing, or null when they may not work in
 * this clan's portal (or are signed out, or the clan does not exist). Never
 * throws, so a live query survives sign out and a typed URL just finds nothing.
 */
export async function getClanAccessOrNull(
  ctx: QueryCtx | MutationCtx,
  clanId: Id<"clans">
): Promise<{ user: Doc<"users">; clan: Doc<"clans">; standing: ClanStanding } | null> {
  const user = await getCurrentUser(ctx);
  if (!user) return null;
  const clan = await ctx.db.get(clanId);
  if (!clan) return null;
  const standing = await clanStandingOf(ctx, user._id, clanId);
  return standing ? { user, clan, standing } : null;
}

/** Like {@link getClanAccessOrNull}, but throws. For mutations. */
export async function requireClanAccess(
  ctx: QueryCtx | MutationCtx,
  clanId: Id<"clans">
): Promise<{ user: Doc<"users">; clan: Doc<"clans">; standing: ClanStanding }> {
  const access = await getClanAccessOrNull(ctx, clanId);
  if (!access) throw new Error("Only this clan's elder or a System Admin may do that");
  return access;
}

/** Whether a user is a verified member of a clan. */
export async function isVerifiedClanMember(
  ctx: QueryCtx | MutationCtx,
  userId: Id<"users">,
  clanId: Id<"clans">
): Promise<boolean> {
  const profile = await ctx.db
    .query("memberProfiles")
    .withIndex("by_userId", (q) => q.eq("userId", userId))
    .unique();
  if (!profile || profile.clanId !== clanId || profile.profileStatus !== "verified") {
    return false;
  }
  const user = await ctx.db.get(userId);
  return !!user && user.deletedAt === undefined;
}
