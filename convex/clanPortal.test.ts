import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { testConvex } from "./test.setup";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { authComponent } from "./auth";

/**
 * The clan elder's portal (spec 0031, AC-25 to AC-27): who may enter, Members,
 * Messages, Activities and Listening.
 */

const DAY = 24 * 60 * 60 * 1000;
// Sunday 2026-12-27, 13:00 in Kampala.
const T0 = Date.UTC(2026, 11, 27, 10, 0, 0);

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

function as(person: Person | null) {
  currentAuthId = person?.authId ?? null;
}

const CLAN_NAMES = [
  "Reuben", "Simeon", "Levi", "Judah", "Dan", "Naphtali",
  "Gad", "Asher", "Issachar", "Zebulun", "Joseph", "Benjamin",
];

async function seed(t: T) {
  return await t.run(async (ctx) => {
    const media = await ctx.db.insert("departments", { name: "Media", order: 2 });
    const clans: Id<"clans">[] = [];
    for (const [i, name] of CLAN_NAMES.entries()) {
      clans.push(await ctx.db.insert("clans", { name, order: i + 1 }));
    }
    return { media, clans };
  });
}

async function createUser(
  t: T,
  firstName: string,
  opts: {
    clanId?: Id<"clans">;
    status?: "verified" | "pending_verification" | "sent_back";
    deleted?: boolean;
    phone?: string;
  } = {}
): Promise<Person> {
  const authId = `test:${crypto.randomUUID()}`;
  return await t.run(async (ctx) => {
    const userId = await ctx.db.insert("users", {
      authId,
      email: `${firstName.toLowerCase()}@test.org`,
      firstName,
      lastName: "Test",
      role: "member",
      profileCompleted: true,
      ...(opts.deleted ? { deletedAt: T0 - 1000 } : {}),
    });
    const profileId = await ctx.db.insert("memberProfiles", {
      userId,
      firstName,
      lastName: "Test",
      phone: opts.phone ?? "+256700000000",
      sex: "female",
      maritalStatus: "single",
      mentorshipStatus: "enrolled",
      profileStatus: opts.status ?? "verified",
      ...(opts.clanId ? { clanId: opts.clanId } : {}),
      nextOfKin: { fullName: "Kin Person", relationship: "Sister", phone: "+256711111111" },
      address: { line1: "Plot 1", city: "Kampala" },
      createdAt: T0,
      updatedAt: T0,
    } as never);
    return { userId, authId, profileId };
  });
}

async function grant(
  t: T,
  person: Person,
  roleType: string,
  scope: { departmentId?: Id<"departments">; clanId?: Id<"clans"> } = {}
) {
  await t.run((ctx) =>
    ctx.db.insert("roleAssignments", {
      userId: person.userId,
      roleType,
      assignedBy: person.userId,
      status: "active",
      ...scope,
    } as never)
  );
}

async function scheduledNotices(t: T) {
  const rows = await t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect());
  return rows
    .filter((r) => r.name.includes("notifications") && r.name.includes("dispatch"))
    .map((r) => r.args[0] as Record<string, unknown> & {
      title: string;
      body: string;
      kind: string;
      audience: Record<string, unknown>;
    });
}

async function logs(t: T) {
  return await t.run((ctx) => ctx.db.query("activityLogs").collect());
}

/** Judah (the 4th clan) with its elder, two verified members and one waiting. */
async function judah(t: T) {
  const { media, clans } = await seed(t);
  const clanId = clans[3] as Id<"clans">;
  const elder = await createUser(t, "Elder", { clanId });
  await grant(t, elder, "clan_elder", { clanId });
  const amy = await createUser(t, "Amy", { clanId });
  const ben = await createUser(t, "Ben", { clanId });
  const cara = await createUser(t, "Cara", { clanId, status: "pending_verification" });
  const outsider = await createUser(t, "Olu", { clanId: clans[0] });
  return { media, clans, clanId, elder, amy, ben, cara, outsider };
}

describe("who may enter the clan portal (AC-1, AC-2, AC-25)", () => {
  it("lets the clan's elder and the System Admin in, and nobody else", async () => {
    const t = testConvex();
    const { clans, clanId, elder, amy } = await judah(t);
    const admin = await createUser(t, "Sam");
    await grant(t, admin, "system_admin");
    const otherElder = await createUser(t, "Rita", { clanId: clans[0] });
    await grant(t, otherElder, "clan_elder", { clanId: clans[0] });

    as(elder);
    expect((await t.query(api.clanPortal.getClanContext, { clanId }))?.standing).toBe("elder");
    expect((await t.query(api.clanPortal.listMyClans, {}))?.map((c) => c.name)).toEqual(["Judah"]);

    as(admin);
    expect((await t.query(api.clanPortal.getClanContext, { clanId }))?.standing).toBe("system_admin");
    expect(await t.query(api.clanPortal.listMyClans, {})).toHaveLength(12);

    for (const who of [otherElder, amy, null]) {
      as(who);
      expect(await t.query(api.clanPortal.getClanContext, { clanId })).toBeNull();
      expect(await t.query(api.clanPortal.listMembers, { clanId })).toBeNull();
    }
    as(otherElder);
    await expect(
      t.mutation(api.clanPortal.sendMessage, { clanId, body: "Hello" })
    ).rejects.toThrow(/elder or a System Admin/);
  });

  it("stops letting a former elder in once the role ends", async () => {
    const t = testConvex();
    const { clanId, elder } = await judah(t);
    await t.run(async (ctx) => {
      const role = await ctx.db
        .query("roleAssignments")
        .withIndex("by_userId", (q) => q.eq("userId", elder.userId))
        .first();
      await ctx.db.patch(role!._id, { status: "revoked" } as never);
    });
    as(elder);
    expect(await t.query(api.clanPortal.getClanContext, { clanId })).toBeNull();
  });
});

describe("Members (AC-4, AC-5)", () => {
  it("lists verified members first, then waiting ones, and nobody from another clan", async () => {
    const t = testConvex();
    const { clanId, elder } = await judah(t);
    await createUser(t, "Gone", { clanId, deleted: true });
    as(elder);
    const members = await t.query(api.clanPortal.listMembers, { clanId });
    expect(members?.map((m) => [m.name, m.status])).toEqual([
      ["Amy Test", "verified"],
      ["Ben Test", "verified"],
      ["Elder Test", "verified"],
      ["Cara Test", "pending_verification"],
    ]);
  });

  it("opens a member's profile without next of kin or address, and only for this clan", async () => {
    const t = testConvex();
    const { clanId, elder, amy, outsider } = await judah(t);
    as(elder);
    const profile = await t.query(api.clanPortal.getMemberProfile, { clanId, userId: amy.userId });
    expect(profile?.phone).toBe("+256700000000");
    expect(profile?.email).toBe("amy@test.org");
    expect(profile).not.toHaveProperty("nextOfKin");
    expect(profile).not.toHaveProperty("address");
    expect(JSON.stringify(profile)).not.toContain("Kin Person");
    expect(
      await t.query(api.clanPortal.getMemberProfile, { clanId, userId: outsider.userId })
    ).toBeNull();
  });
});

describe("Messages (AC-6, AC-7, AC-26)", () => {
  it("sends to the clan, lists newest first and deletes", async () => {
    const t = testConvex();
    const { clanId, elder } = await judah(t);
    as(elder);
    const { messageId } = await t.mutation(api.clanPortal.sendMessage, {
      clanId,
      body: "  Prayer meeting moved to Friday  ",
    });
    vi.advanceTimersByTime(1000);
    await t.mutation(api.clanPortal.sendMessage, { clanId, body: "Second" });

    const notices = await scheduledNotices(t);
    expect(notices).toHaveLength(2);
    expect(notices[0]).toMatchObject({
      kind: "N27",
      title: "Judah",
      body: "Prayer meeting moved to Friday",
      audience: { type: "clan", clanId },
    });

    const list = await t.query(api.clanPortal.listMessages, { clanId });
    expect(list?.messages.map((m) => m.body)).toEqual(["Second", "Prayer meeting moved to Friday"]);

    await t.mutation(api.clanPortal.deleteMessage, { messageId });
    const after = await t.query(api.clanPortal.listMessages, { clanId });
    expect(after?.messages.map((m) => m.body)).toEqual(["Second"]);

    const sent = (await logs(t)).find((l) => l.action === "clan.message_sent");
    expect(JSON.stringify(sent)).not.toContain("Prayer meeting");
  });

  it("refuses an empty message and a department's message", async () => {
    const t = testConvex();
    const { clanId, elder, media } = await judah(t);
    as(elder);
    await expect(t.mutation(api.clanPortal.sendMessage, { clanId, body: "   " })).rejects.toThrow(
      /something in it/
    );
    const deptMessage = await t.run((ctx) =>
      ctx.db.insert("groupMessages", {
        body: "Media only",
        owner: { type: "department", departmentId: media },
        sentBy: elder.userId,
      })
    );
    await expect(
      t.mutation(api.clanPortal.deleteMessage, { messageId: deptMessage })
    ).rejects.toThrow(/does not belong to a clan/);
  });
});

describe("Activities (AC-8 to AC-10)", () => {
  const base = {
    title: "Clan fellowship",
    date: "2027-01-09",
    startTime: "16:00",
    endTime: "18:00",
    location: "Church hall",
  };

  it("tells the clan about a new activity and queues the day-before reminder", async () => {
    const t = testConvex();
    const { clanId, elder } = await judah(t);
    as(elder);
    const { activityId } = await t.mutation(api.clanPortal.createActivity, { clanId, ...base });
    const notices = await scheduledNotices(t);
    expect(notices).toEqual([
      expect.objectContaining({ kind: "N28", title: "New: Clan fellowship", audience: { type: "clan", clanId } }),
    ]);
    const row = await t.run((ctx) => ctx.db.get(activityId));
    expect(row?.owner).toEqual({ type: "clan", clanId });
    expect(row?.dayBeforeReminderJobId).toBeDefined();

    const list = await t.query(api.clanPortal.listActivities, {
      clanId,
      from: T0,
      to: T0 + 30 * DAY,
      now: T0,
    });
    expect(list?.map((a) => [a.title, a.date, a.startTime])).toEqual([
      ["Clan fellowship", "2027-01-09", "16:00"],
    ]);
  });

  it("only announces a change to the time or place, and announces a cancel", async () => {
    const t = testConvex();
    const { clanId, elder } = await judah(t);
    as(elder);
    const { activityId } = await t.mutation(api.clanPortal.createActivity, { clanId, ...base });

    const quiet = await t.mutation(api.clanPortal.updateActivity, {
      activityId,
      description: "Bring a friend",
    });
    expect(quiet.notified).toBe(false);
    const moved = await t.mutation(api.clanPortal.updateActivity, { activityId, startTime: "15:00" });
    expect(moved.notified).toBe(true);
    await t.mutation(api.clanPortal.cancelActivity, { activityId, reason: "Rain" });

    const titles = (await scheduledNotices(t)).map((n) => n.title);
    expect(titles).toEqual([
      "New: Clan fellowship",
      "Changed: Clan fellowship",
      "Cancelled: Clan fellowship",
    ]);
  });

  it("reminds the clan a day before, and never for a moved or cancelled activity", async () => {
    const t = testConvex();
    const { clanId, elder } = await judah(t);
    as(elder);
    const { activityId } = await t.mutation(api.clanPortal.createActivity, { clanId, ...base });
    const row = await t.run((ctx) => ctx.db.get(activityId));

    const ok = await t.mutation(internal.departmentActivities.deliverDayBeforeReminder, {
      activityId,
      expectedStart: row!.startDateTime,
    });
    expect(ok).toEqual({ delivered: true });
    const reminder = (await scheduledNotices(t)).find((n) => n.title.startsWith("Tomorrow"));
    expect(reminder).toMatchObject({ kind: "N28", audience: { type: "clan", clanId } });

    const stale = await t.mutation(internal.departmentActivities.deliverDayBeforeReminder, {
      activityId,
      expectedStart: row!.startDateTime - 1000,
    });
    expect(stale).toMatchObject({ delivered: false, reason: "rescheduled" });

    await t.mutation(api.clanPortal.cancelActivity, { activityId });
    const cancelled = await t.mutation(internal.departmentActivities.deliverDayBeforeReminder, {
      activityId,
      expectedStart: row!.startDateTime,
    });
    expect(cancelled).toMatchObject({ delivered: false, reason: "cancelled" });
  });

  it("refuses to change a department's activity", async () => {
    const t = testConvex();
    const { elder, media } = await judah(t);
    const deptActivity = await t.run((ctx) =>
      ctx.db.insert("groupActivities", {
        title: "Media night",
        startDateTime: T0 + DAY,
        endDateTime: T0 + DAY + 3600_000,
        owner: { type: "department", departmentId: media },
        createdBy: elder.userId,
        createdAt: T0,
        updatedAt: T0,
      })
    );
    as(elder);
    await expect(
      t.mutation(api.clanPortal.cancelActivity, { activityId: deptActivity })
    ).rejects.toThrow(/does not belong to a clan/);
  });
});

describe("Listening (AC-12)", () => {
  it("shows the clan's verified members who listened, most first, and nobody else", async () => {
    const t = testConvex();
    const { clanId, elder, amy, ben, cara, outsider } = await judah(t);
    const broadcastId = await t.run(async (ctx) => {
      const id = await ctx.db.insert("radioBroadcasts", {
        oneOffName: "Night of Worship",
        origin: "oneOff",
        startsAt: T0 - DAY,
        endsAt: T0 - DAY + 2 * 3600_000,
        isRecorded: false,
        status: "scheduled",
        adjusted: false,
      } as never);
      const listen = (userId: Id<"users">, seconds: number) =>
        ctx.db.insert("listeningSessions", {
          userId,
          deviceId: "d",
          broadcastId: id,
          startedAt: T0 - DAY,
          lastBeatAt: T0 - DAY,
          seconds,
          closedAt: T0 - DAY,
        });
      await listen(amy.userId, 600);
      await listen(amy.userId, 300);
      await listen(ben.userId, 3600);
      await listen(cara.userId, 900); // waiting, not yet a member
      await listen(outsider.userId, 900); // another clan
      return id;
    });

    as(elder);
    const recent = await t.query(api.clanPortal.listRecentBroadcasts, { clanId, now: T0 });
    expect(recent?.map((b) => b.name)).toEqual(["Night of Worship"]);

    const listening = await t.query(api.clanPortal.getBroadcastListening, { clanId, broadcastId });
    expect(listening?.listeners.map((l) => [l.name, l.minutes])).toEqual([
      ["Ben Test", 60],
      ["Amy Test", 15],
    ]);
    expect(listening?.memberCount).toBe(3); // Elder, Amy, Ben
  });
});
