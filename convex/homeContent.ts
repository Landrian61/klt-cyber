import { R2 } from "@convex-dev/r2";
import { v } from "convex/values";
import {
  HOME_CONTENT_ERRORS,
  HOME_PHOTO_MAX_BYTES,
  homeContentSchema,
  isHomePhotoContentType,
  type HomeContentErrorCode,
  type HomeContentSection,
} from "@klt-cyber/shared";
import { components } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import {
  getCurrentUser,
  getPastoralAuthorityOrNull,
  getPastoralDepartmentId,
  logActivity,
  requirePastoralAuthority,
} from "./lib/authz";
import { resolveMediaUrl, toR2Key } from "./lib/media";
import { scheduleReplacedMediaCleanup } from "./lib/mediaCleanup";

// Home content (spec 0029, AC-7 to AC-11): the Team Leader's welcome with his
// photo, and the church's vision and core values, written by Pastoral and read
// at the top of every member's Home. One row, versioned. The shapes and limits
// live in `@klt-cyber/shared` so the portal form and this file validate alike.

const r2 = new R2(components.r2);

/** A coded refusal: the code is for the portal to match, the words are for people. */
function refuse(code: HomeContentErrorCode): never {
  throw new Error(`${code}: ${HOME_CONTENT_ERRORS[code]}`);
}

async function readRow(ctx: QueryCtx | MutationCtx): Promise<Doc<"homeContent"> | null> {
  return await ctx.db.query("homeContent").first();
}

// ── Reads ────────────────────────────────────────────────────────────────────

/**
 * What Home shows (AC-11): each section only when it is set, so a church that
 * has filled in nothing renders no empty card. Any signed in session.
 */
export const getHomeContent = query({
  args: {},
  handler: async (ctx) => {
    if (!(await getCurrentUser(ctx))) return null;
    const row = await readRow(ctx);
    const welcome =
      row?.teamLeaderName && row.welcomeMessage
        ? {
            teamLeaderName: row.teamLeaderName,
            message: row.welcomeMessage,
            photoUrl: (await resolveMediaUrl(row.teamLeaderPhotoKey)) ?? null,
          }
        : null;
    const vision = row?.vision
      ? { statement: row.vision, coreValues: row.coreValues }
      : null;
    return { welcome, vision };
  },
});

/**
 * The record as the Home content page edits it, with its version for the
 * stale check (AC-9) and who saved it last. Pastoral authority only.
 */
export const getHomeContentForEdit = query({
  args: {},
  handler: async (ctx) => {
    if (!(await getPastoralAuthorityOrNull(ctx))) return null;
    const row = await readRow(ctx);
    const updatedByUser = row ? await ctx.db.get(row.updatedBy) : null;
    return {
      version: row?.version ?? 0,
      teamLeaderName: row?.teamLeaderName ?? "",
      welcomeMessage: row?.welcomeMessage ?? "",
      teamLeaderPhotoKey: row?.teamLeaderPhotoKey,
      teamLeaderPhotoUrl: (await resolveMediaUrl(row?.teamLeaderPhotoKey)) ?? null,
      vision: row?.vision ?? "",
      coreValues: row?.coreValues ?? [],
      updatedAt: row?.updatedAt ?? null,
      // Resolved at read time, so account deletion's anonymised name shows.
      updatedByName: updatedByUser
        ? `${updatedByUser.firstName ?? ""} ${updatedByUser.lastName ?? ""}`.trim() ||
          updatedByUser.email
        : null,
    };
  },
});

// ── Write ────────────────────────────────────────────────────────────────────

/**
 * Check the photo against what R2 REPORTS, never against what the browser
 * claimed (AC-7): a renamed PDF declares `image/jpeg` as happily as a photo.
 * An unchanged key is not re-checked; it passed when it was first saved.
 */
async function assertPhoto(ctx: MutationCtx, key: string | undefined, previous: string | undefined) {
  if (!key || key === previous) return;
  if (toR2Key(key) === null) refuse("HOME_PHOTO_MISSING");
  const metadata = await r2.getMetadata(ctx, key);
  if (!metadata) refuse("HOME_PHOTO_MISSING");
  if ((metadata.size ?? 0) > HOME_PHOTO_MAX_BYTES) refuse("HOME_PHOTO_TOO_LARGE");
  if (!isHomePhotoContentType(metadata.contentType ?? "")) refuse("HOME_PHOTO_TYPE_UNSUPPORTED");
}

const sameValues = (
  a: Doc<"homeContent">["coreValues"],
  b: Doc<"homeContent">["coreValues"]
) =>
  a.length === b.length &&
  a.every((value, i) => value.title === b[i].title && (value.line ?? "") === (b[i].line ?? ""));

/**
 * Save both sections (AC-7 to AC-10). The caller sends the version it opened;
 * a save against a newer one is refused so one pastor never silently
 * overwrites another's words. A save that changes nothing is refused too, so
 * the log never holds an empty entry. Replacing or removing the photo
 * schedules the old object's deletion.
 */
export const saveHomeContent = mutation({
  args: {
    expectedVersion: v.number(),
    welcome: v.object({
      teamLeaderName: v.optional(v.string()),
      welcomeMessage: v.optional(v.string()),
      teamLeaderPhotoKey: v.optional(v.string()),
    }),
    vision: v.object({
      vision: v.optional(v.string()),
      coreValues: v.array(v.object({ title: v.string(), line: v.optional(v.string()) })),
    }),
  },
  handler: async (ctx, args) => {
    const actor = await requirePastoralAuthority(ctx);
    const parsed = homeContentSchema.safeParse({ welcome: args.welcome, vision: args.vision });
    if (!parsed.success) {
      throw new Error(parsed.error.issues[0]?.message ?? HOME_CONTENT_ERRORS.HOME_CONTENT_INVALID);
    }
    const { welcome, vision } = parsed.data;

    const row = await readRow(ctx);
    const currentVersion = row?.version ?? 0;
    if (args.expectedVersion !== currentVersion) refuse("HOME_CONTENT_STALE");

    const changed: HomeContentSection[] = [];
    if (
      (row?.teamLeaderName ?? undefined) !== welcome.teamLeaderName ||
      (row?.welcomeMessage ?? undefined) !== welcome.welcomeMessage ||
      (row?.teamLeaderPhotoKey ?? undefined) !== welcome.teamLeaderPhotoKey
    ) {
      changed.push("welcome");
    }
    if (
      (row?.vision ?? undefined) !== vision.vision ||
      !sameValues(row?.coreValues ?? [], vision.coreValues)
    ) {
      changed.push("vision");
    }
    if (changed.length === 0) refuse("HOME_CONTENT_NOTHING_CHANGED");

    await assertPhoto(ctx, welcome.teamLeaderPhotoKey, row?.teamLeaderPhotoKey);

    const now = Date.now();
    const fields = {
      teamLeaderName: welcome.teamLeaderName,
      welcomeMessage: welcome.welcomeMessage,
      teamLeaderPhotoKey: welcome.teamLeaderPhotoKey,
      vision: vision.vision,
      coreValues: vision.coreValues,
      version: currentVersion + 1,
      updatedAt: now,
      updatedBy: actor._id,
    };
    if (row) {
      await ctx.db.replace(row._id, fields);
    } else {
      await ctx.db.insert("homeContent", fields);
    }

    await scheduleReplacedMediaCleanup(ctx, row?.teamLeaderPhotoKey, welcome.teamLeaderPhotoKey);
    const pastoralDeptId = await getPastoralDepartmentId(ctx);
    await logActivity(ctx, {
      actorUserId: actor._id,
      action: "pastoral.home_content_saved",
      targetType: "homeContent",
      metadata: { sections: changed, version: fields.version },
      ...(pastoralDeptId ? { departmentId: pastoralDeptId } : {}),
    });
    return { version: fields.version };
  },
});
