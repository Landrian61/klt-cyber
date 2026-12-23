import type { MutationCtx } from "../_generated/server";
import type { Doc } from "../_generated/dataModel";
import { internal } from "../_generated/api";
import { MENTORSHIP_COPY } from "@klt-cyber/shared";
import { notificationCommon } from "./reminders";
import { displayName } from "./roleNotices";
import { resolveAdministrationReviewerIds } from "./reviewerNotices";

/** The deep link type N07 carries: the bell opens Administration's Mentorship page. */
export const MENTORSHIP_REQUEST_LINK = "mentorship_request";

/**
 * What a member's Edit profile save does to their mentorship (spec 0030,
 * AC-1 to AC-3), worked out before anything is written.
 *
 * - `request`: a verified member chose "Completed" and no request waits. The
 *   status stays; a request is recorded and the reviewers hear about it.
 * - `already_requested`: "Completed" was chosen again while a request already
 *   waits, so nothing changes and nobody is told twice.
 * - `withdraw`: another status was chosen while a request waits, so the
 *   request goes and that status is set.
 * - `check`: anything else, left to `assertMentorshipChangeAllowed`, which
 *   refuses "Completed" from an unverified profile and any change away from a
 *   confirmed "Completed", exactly as before this feature.
 */
export type MentorshipPlan = "request" | "already_requested" | "withdraw" | "check";

export function planMentorshipChange(
  profile: Pick<
    Doc<"memberProfiles">,
    "profileStatus" | "mentorshipStatus" | "mentorshipRequestedAt"
  >,
  incoming: Doc<"memberProfiles">["mentorshipStatus"] | undefined
): MentorshipPlan {
  if (incoming === undefined) return "check";
  const waiting = profile.mentorshipRequestedAt !== undefined;
  if (
    incoming === "completed" &&
    profile.mentorshipStatus !== "completed" &&
    profile.profileStatus === "verified"
  ) {
    return waiting ? "already_requested" : "request";
  }
  if (waiting && incoming !== "completed") return "withdraw";
  return "check";
}

/**
 * N07 to Administration's reviewers (spec 0030, AC-4), or the System Admins
 * when Administration has neither, through the same resolver N04 uses. A
 * reviewer asking about their own mentorship is not told about it.
 */
export async function notifyMentorshipRequested(
  ctx: MutationCtx,
  profile: Doc<"memberProfiles">,
  member: Doc<"users">
) {
  const reviewerIds = (await resolveAdministrationReviewerIds(ctx)).filter(
    (id) => id !== member._id
  );
  if (reviewerIds.length === 0) return;
  const copy = MENTORSHIP_COPY.requested(displayName(member));
  await ctx.scheduler.runAfter(0, internal.notifications.dispatch, {
    title: copy.title,
    body: copy.body,
    ...notificationCommon({
      audience: { type: "users", userIds: reviewerIds },
      deepLink: { type: MENTORSHIP_REQUEST_LINK, id: profile._id },
      createdBy: member._id,
      kind: "N07",
    }),
  });
}
