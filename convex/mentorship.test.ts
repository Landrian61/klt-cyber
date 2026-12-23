import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MENTORSHIP_COPY, MENTORSHIP_ERRORS, PROFILE_LIFECYCLE_ERRORS } from "@klt-cyber/shared";
import { testConvex } from "./test.setup";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { authComponent } from "./auth";

/**
 * Mentorship confirmation and reminders (spec 0030, AC-16): asking from Edit
 * profile, Administration's answer, and the monthly reminder.
 */

const DAY = 24 * 60 * 60 * 1000;
// 2026-12-01, 10:00 in Kampala: when the monthly run fires.
const T0 = Date.UTC(2026, 11, 1, 7, 0, 0);

let currentAuthId: string | null = null;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  currentAuthId = null;
  vi.spyOn(authComponent, "safeGetAuthUser").mockImplementation(
    async () => (currentAuthId ? ({ _id: currentAuthId } as never) : undefined) as never
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

type T = ReturnType<typeof testConvex>;
type Person = { userId: Id<"users">; authId: string; profileId: Id<"memberProfiles"> };
type Mentorship = "not_enrolled" | "enrolled" | "completed";

function as(person: Person | null) {
  currentAuthId = person?.authId ?? null;
}

async function seed(t: T) {
  return await t.run(async (ctx) => ({
    administration: await ctx.db.insert("departments", { name: "Administration", order: 1 }),
    media: await ctx.db.insert("departments", { name: "Media", order: 2 }),
  }));
}

async function createUser(
  t: T,
  firstName: string,
  opts: {
    status?: "verified" | "pending_verification" | "sent_back";
    mentorship?: Mentorship;
    suspended?: boolean;
    deleted?: boolean;
    remindedAt?: number;
  } = {}
): Promise<Person> {
  const authId = `test:${crypto.randomUUID()}`;
  return await t.run(async (ctx) => {
    const userId = await ctx.db.insert("users", {
      authId,
      email: `${firstName.toLowerCase()}@test.org`,
      firstName,
      lastName: "Test",
      role: opts.status === undefined || opts.status === "verified" ? "member" : "visitor",
      profileCompleted: true,
      ...(opts.suspended ? { status: "suspended" as const } : {}),
      ...(opts.deleted ? { deletedAt: T0 - DAY } : {}),
    });
    const profileId = await ctx.db.insert("memberProfiles", {
      userId,
      firstName,
      lastName: "Test",
      phone: "+256700000000",
      sex: "female",
      maritalStatus: "single",
      mentorshipStatus: opts.mentorship ?? "enrolled",
      profileStatus: opts.status ?? "verified",
      ...(opts.remindedAt !== undefined ? { mentorshipRemindedAt: opts.remindedAt } : {}),
      createdAt: T0,
      updatedAt: T0,
    });
    return { userId, authId, profileId };
  });
}

async function grant(
  t: T,
  person: Person,
  roleType: string,
  departmentId?: Id<"departments">
) {
  await t.run((ctx) =>
    ctx.db.insert("roleAssignments", {
      userId: person.userId,
      roleType,
      assignedBy: person.userId,
      status: "active",
      ...(departmentId ? { departmentId } : {}),
    })
  );
}

async function profileOf(t: T, person: Person) {
  return await t.run((ctx) => ctx.db.get(person.profileId));
}

async function scheduledNotices(t: T) {
  const rows = await t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect());
  return rows
    .filter((r) => r.name.includes("notifications") && r.name.includes("dispatch"))
    .map((r) => r.args[0] as Record<string, unknown> & { title: string; body: string; kind: string });
}

async function logs(t: T) {
  return await t.run((ctx) => ctx.db.query("activityLogs").collect());
}

/** A verified member and an Administration reviewer, with a request waiting. */
async function waitingRequest(t: T) {
  const depts = await seed(t);
  const reviewer = await createUser(t, "Ruth", { mentorship: "completed" });
  await grant(t, reviewer, "hod", depts.administration);
  const member = await createUser(t, "Grace");
  as(member);
  await t.mutation(api.profile.updateMyProfile, { mentorshipStatus: "completed" });
  const requestedAt = (await profileOf(t, member))!.mentorshipRequestedAt!;
  return { depts, reviewer, member, requestedAt };
}

// ── Asking (AC-1 to AC-5) ────────────────────────────────────────────────────

describe("asking from Edit profile", () => {
  it("turns a verified member's Completed into a request, saving other fields and keeping the status", async () => {
    const t = testConvex();
    const depts = await seed(t);
    const reviewer = await createUser(t, "Ruth");
    await grant(t, reviewer, "hod", depts.administration);
    const member = await createUser(t, "Grace");
    as(member);

    const result = await t.mutation(api.profile.updateMyProfile, {
      mentorshipStatus: "completed",
      occupation: "Teacher",
    });

    expect(result).toMatchObject({ ok: true, mentorshipRequested: true });
    const profile = await profileOf(t, member);
    expect(profile?.mentorshipStatus).toBe("enrolled");
    expect(profile?.mentorshipRequestedAt).toBe(T0);
    expect(profile?.occupation).toBe("Teacher");

    const sent = await scheduledNotices(t);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      kind: "N07",
      audience: { type: "users", userIds: [reviewer.userId] },
      deepLink: { type: "mentorship_request", id: member.profileId },
    });
    expect(sent[0].title).toBe(MENTORSHIP_COPY.requested("Grace Test").title);

    const entries = (await logs(t)).filter((l) => l.action === "profile.mentorship_requested");
    expect(entries).toHaveLength(1);
    expect(entries[0].metadata).toEqual({ userId: member.userId });
  });

  it("refuses Completed from an unverified profile, as before", async () => {
    const t = testConvex();
    await seed(t);
    const visitor = await createUser(t, "Paul", { status: "pending_verification" });
    as(visitor);
    await expect(
      t.mutation(api.profile.updateMyProfile, { mentorshipStatus: "completed" })
    ).rejects.toMatchObject({ data: { code: PROFILE_LIFECYCLE_ERRORS.MENTORSHIP_NEEDS_REVIEW } });
    expect((await profileOf(t, visitor))?.mentorshipRequestedAt).toBeUndefined();
    expect(await scheduledNotices(t)).toHaveLength(0);
  });

  it("refuses changing a confirmed Completed, as before", async () => {
    const t = testConvex();
    await seed(t);
    const done = await createUser(t, "Anna", { mentorship: "completed" });
    as(done);
    await expect(
      t.mutation(api.profile.updateMyProfile, { mentorshipStatus: "enrolled" })
    ).rejects.toMatchObject({ data: { code: PROFILE_LIFECYCLE_ERRORS.MENTORSHIP_CONFIRMED } });
  });

  it("sends no second N07 when Completed is saved again while the request waits", async () => {
    const t = testConvex();
    const { member, requestedAt } = await waitingRequest(t);
    vi.setSystemTime(T0 + DAY);
    const result = await t.mutation(api.profile.updateMyProfile, {
      mentorshipStatus: "completed",
    });
    expect(result.mentorshipRequested).toBe(false);
    expect((await profileOf(t, member))?.mentorshipRequestedAt).toBe(requestedAt);
    expect(await scheduledNotices(t)).toHaveLength(1);
  });

  it("withdraws the request when another status is chosen", async () => {
    const t = testConvex();
    const { member } = await waitingRequest(t);
    await t.mutation(api.profile.updateMyProfile, { mentorshipStatus: "not_enrolled" });
    const profile = await profileOf(t, member);
    expect(profile?.mentorshipRequestedAt).toBeUndefined();
    expect(profile?.mentorshipStatus).toBe("not_enrolled");
    expect((await logs(t)).some((l) => l.action === "profile.mentorship_withdrawn")).toBe(true);
    // Withdrawing tells nobody.
    expect(await scheduledNotices(t)).toHaveLength(1);
  });

  it("leaves a waiting request alone when a save does not mention mentorship", async () => {
    const t = testConvex();
    const { member, requestedAt } = await waitingRequest(t);
    await t.mutation(api.profile.updateMyProfile, { occupation: "Nurse" });
    expect((await profileOf(t, member))?.mentorshipRequestedAt).toBe(requestedAt);
  });

  it("does not tell a reviewer about their own request", async () => {
    const t = testConvex();
    const depts = await seed(t);
    const reviewer = await createUser(t, "Ruth");
    await grant(t, reviewer, "hod", depts.administration);
    as(reviewer);
    await t.mutation(api.profile.updateMyProfile, { mentorshipStatus: "completed" });
    expect((await profileOf(t, reviewer))?.mentorshipRequestedAt).toBe(T0);
    expect(await scheduledNotices(t)).toHaveLength(0);
  });
});

// ── Answering (AC-6 to AC-10) ────────────────────────────────────────────────

describe("Administration's answer", () => {
  it("lists and counts waiting requests for Administration only", async () => {
    const t = testConvex();
    const { depts, reviewer, member, requestedAt } = await waitingRequest(t);

    as(reviewer);
    const rows = await t.query(api.mentorship.listMentorshipRequests, {});
    expect(rows).toHaveLength(1);
    expect(rows![0]).toMatchObject({
      profileId: member.profileId,
      name: "Grace Test",
      mentorshipStatus: "enrolled",
      requestedAt,
    });
    expect(await t.query(api.mentorship.countMentorshipRequests, {})).toBe(1);

    const mediaHod = await createUser(t, "Mark");
    await grant(t, mediaHod, "hod", depts.media);
    as(mediaHod);
    expect(await t.query(api.mentorship.listMentorshipRequests, {})).toBeNull();
    expect(await t.query(api.mentorship.countMentorshipRequests, {})).toBeNull();
    await expect(
      t.mutation(api.mentorship.confirmMentorship, {
        profileId: member.profileId,
        seenRequestedAt: requestedAt,
      })
    ).rejects.toThrow();
    expect((await profileOf(t, member))?.mentorshipStatus).toBe("enrolled");
  });

  it("confirms, clears the request and sends N08", async () => {
    const t = testConvex();
    const { reviewer, member, requestedAt } = await waitingRequest(t);
    as(reviewer);
    await t.mutation(api.mentorship.confirmMentorship, {
      profileId: member.profileId,
      seenRequestedAt: requestedAt,
    });

    const profile = await profileOf(t, member);
    expect(profile?.mentorshipStatus).toBe("completed");
    expect(profile?.mentorshipRequestedAt).toBeUndefined();
    expect(profile?.mentorshipReviewedBy).toBe(reviewer.userId);

    const n08 = (await scheduledNotices(t)).filter((n) => n.kind === "N08");
    expect(n08).toHaveLength(1);
    expect(n08[0]).toMatchObject({
      title: MENTORSHIP_COPY.confirmed.title,
      audience: { type: "users", userIds: [member.userId] },
    });
    expect(await t.query(api.mentorship.countMentorshipRequests, {})).toBe(0);
  });

  it("says not confirmed yet, keeps the status and the note, and sends N08 with it", async () => {
    const t = testConvex();
    const { reviewer, member, requestedAt } = await waitingRequest(t);
    as(reviewer);
    await t.mutation(api.mentorship.declineMentorship, {
      profileId: member.profileId,
      seenRequestedAt: requestedAt,
      note: "  Please bring your certificate on Sunday.  ",
    });

    const profile = await profileOf(t, member);
    expect(profile?.mentorshipStatus).toBe("enrolled");
    expect(profile?.mentorshipRequestedAt).toBeUndefined();
    expect(profile?.mentorshipReviewNote).toBe("Please bring your certificate on Sunday.");

    const n08 = (await scheduledNotices(t)).filter((n) => n.kind === "N08");
    expect(n08).toHaveLength(1);
    expect(n08[0].body).toBe(
      MENTORSHIP_COPY.declined("Please bring your certificate on Sunday.").body
    );
    const entry = (await logs(t)).find((l) => l.action === "profile.mentorship_declined");
    expect(entry?.metadata).toEqual({ userId: member.userId, withNote: true });
    expect(JSON.stringify(entry)).not.toContain("certificate");
  });

  it("clears the old note when the member asks again", async () => {
    const t = testConvex();
    const { reviewer, member, requestedAt } = await waitingRequest(t);
    as(reviewer);
    await t.mutation(api.mentorship.declineMentorship, {
      profileId: member.profileId,
      seenRequestedAt: requestedAt,
      note: "Bring the certificate.",
    });
    as(member);
    vi.setSystemTime(T0 + DAY);
    await t.mutation(api.profile.updateMyProfile, { mentorshipStatus: "completed" });
    const profile = await profileOf(t, member);
    expect(profile?.mentorshipRequestedAt).toBe(T0 + DAY);
    expect(profile?.mentorshipReviewNote).toBeUndefined();
  });

  it("refuses a note over the limit", async () => {
    const t = testConvex();
    const { reviewer, member, requestedAt } = await waitingRequest(t);
    as(reviewer);
    await expect(
      t.mutation(api.mentorship.declineMentorship, {
        profileId: member.profileId,
        seenRequestedAt: requestedAt,
        note: "x".repeat(501),
      })
    ).rejects.toMatchObject({ data: { code: MENTORSHIP_ERRORS.NOTE_TOO_LONG } });
  });

  it("refuses an answer to a request that changed since the list was read", async () => {
    const t = testConvex();
    const { reviewer, member, requestedAt } = await waitingRequest(t);

    // Withdrawn.
    await t.mutation(api.profile.updateMyProfile, { mentorshipStatus: "enrolled" });
    as(reviewer);
    await expect(
      t.mutation(api.mentorship.confirmMentorship, {
        profileId: member.profileId,
        seenRequestedAt: requestedAt,
      })
    ).rejects.toMatchObject({ data: { code: MENTORSHIP_ERRORS.REQUEST_CHANGED } });

    // Asked again later: the old time no longer matches.
    as(member);
    vi.setSystemTime(T0 + DAY);
    await t.mutation(api.profile.updateMyProfile, { mentorshipStatus: "completed" });
    as(reviewer);
    await expect(
      t.mutation(api.mentorship.declineMentorship, {
        profileId: member.profileId,
        seenRequestedAt: requestedAt,
      })
    ).rejects.toMatchObject({ data: { code: MENTORSHIP_ERRORS.REQUEST_CHANGED } });
    expect((await profileOf(t, member))?.mentorshipStatus).toBe("enrolled");
  });
});

// ── The monthly reminder (AC-11 to AC-13) ────────────────────────────────────

describe("the monthly reminder", () => {
  it("goes to verified members not confirmed, not waiting and not reminded in 20 days", async () => {
    const t = testConvex();
    await seed(t);
    const due = await createUser(t, "Due");
    const notEnrolled = await createUser(t, "Fresh", { mentorship: "not_enrolled" });
    const longAgo = await createUser(t, "Old", { remindedAt: T0 - 25 * DAY });
    await createUser(t, "Done", { mentorship: "completed" });
    await createUser(t, "Pending", { status: "pending_verification" });
    await createUser(t, "Recent", { remindedAt: T0 - 10 * DAY });
    await createUser(t, "Away", { suspended: true });
    await createUser(t, "Gone", { deleted: true });
    const waiting = await createUser(t, "Waiting");
    as(waiting);
    await t.mutation(api.profile.updateMyProfile, { mentorshipStatus: "completed" });

    const result = await t.mutation(internal.mentorship.sendMentorshipReminders, {});
    expect(result.sent).toBe(3);

    const n09 = (await scheduledNotices(t)).filter((n) => n.kind === "N09");
    expect(n09).toHaveLength(1);
    const audience = n09[0].audience as { userIds: Id<"users">[] };
    expect([...audience.userIds].sort()).toEqual(
      [due.userId, notEnrolled.userId, longAgo.userId].sort()
    );
    expect((await profileOf(t, due))?.mentorshipRemindedAt).toBe(T0);
  });

  it("sends nothing twice when the run repeats", async () => {
    const t = testConvex();
    await seed(t);
    await createUser(t, "Due");
    expect((await t.mutation(internal.mentorship.sendMentorshipReminders, {})).sent).toBe(1);
    vi.setSystemTime(T0 + DAY);
    expect((await t.mutation(internal.mentorship.sendMentorshipReminders, {})).sent).toBe(0);
    expect((await scheduledNotices(t)).filter((n) => n.kind === "N09")).toHaveLength(1);

    // A month on, the member is due again.
    vi.setSystemTime(T0 + 31 * DAY);
    expect((await t.mutation(internal.mentorship.sendMentorshipReminders, {})).sent).toBe(1);
  });
});
