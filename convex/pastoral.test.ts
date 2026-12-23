import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { kampalaNextMonth } from "@klt-cyber/shared";
import { testConvex } from "./test.setup";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { authComponent } from "./auth";

/**
 * Pastoral (spec 0029, AC-23): who holds Pastoral authority, the themes and
 * Home content it now keeps, the church overview it reads without being able
 * to change, and its dashboard. The Radio inbox's part is in
 * radioInbox.test.ts.
 */

const DAY = 24 * 60 * 60 * 1000;
// 2026-11-11, 12:00 in Kampala.
const T0 = Date.UTC(2026, 10, 11, 9, 0, 0);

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
type Person = { userId: Id<"users">; authId: string };

function as(person: Person | null) {
  currentAuthId = person?.authId ?? null;
}

async function seed(t: T) {
  return await t.run(async (ctx) => ({
    administration: await ctx.db.insert("departments", { name: "Administration", order: 1 }),
    pastoral: await ctx.db.insert("departments", { name: "Pastoral", order: 2 }),
    media: await ctx.db.insert("departments", { name: "Media", order: 3 }),
    education: await ctx.db.insert("departments", { name: "Education", order: 4 }),
    clanA: await ctx.db.insert("clans", { name: "Judah", order: 1 }),
    clanB: await ctx.db.insert("clans", { name: "Levi", order: 2 }),
  }));
}

async function createUser(
  t: T,
  firstName: string,
  opts: { clanId?: Id<"clans">; status?: "verified" | "pending_verification" | "sent_back" } = {}
): Promise<Person> {
  const authId = `test:${crypto.randomUUID()}`;
  const userId = await t.run(async (ctx) => {
    const id = await ctx.db.insert("users", {
      authId,
      email: `${firstName.toLowerCase()}@test.org`,
      firstName,
      lastName: "Test",
      role: "member",
      profileCompleted: true,
    });
    await ctx.db.insert("memberProfiles", {
      userId: id,
      firstName,
      lastName: "Test",
      phone: "+256700000000",
      sex: "female",
      maritalStatus: "single",
      mentorshipStatus: "not_enrolled",
      profileStatus: opts.status ?? "verified",
      clanId: opts.clanId,
      nextOfKin: { fullName: "Private Person", relationship: "Mother", phone: "+256711111111" },
      createdAt: T0,
      updatedAt: T0,
    });
    return id;
  });
  return { userId, authId };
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
    })
  );
}

async function seat(t: T, person: Person, departmentId: Id<"departments">, positionTitle?: string) {
  return await t.run((ctx) =>
    ctx.db.insert("departmentMemberships", {
      userId: person.userId,
      departmentId,
      addedBy: person.userId,
      status: "active",
      ...(positionTitle ? { positionTitle } : {}),
    })
  );
}

/** Everyone the tests need, each in one seat. */
async function cast(t: T) {
  const d = await seed(t);
  const pastoralHod = await createUser(t, "Pastorhod");
  await grant(t, pastoralHod, "hod", { departmentId: d.pastoral });
  const pastoralDelegate = await createUser(t, "Pastordelegate");
  await grant(t, pastoralDelegate, "department_admin", { departmentId: d.pastoral });
  const pastoralRoster = await createUser(t, "Pastorroster");
  await seat(t, pastoralRoster, d.pastoral);
  const systemAdmin = await createUser(t, "Sysadmin");
  await grant(t, systemAdmin, "system_admin");
  const adminDelegate = await createUser(t, "Admindelegate");
  await grant(t, adminDelegate, "department_admin", { departmentId: d.administration });
  const mediaHod = await createUser(t, "Mediahod");
  await grant(t, mediaHod, "hod", { departmentId: d.media });
  const member = await createUser(t, "Member");
  return { d, pastoralHod, pastoralDelegate, pastoralRoster, systemAdmin, adminDelegate, mediaHod, member };
}

const emptyContent = {
  welcome: { teamLeaderName: "", welcomeMessage: "" },
  vision: { vision: "", coreValues: [] },
};
const fullContent = {
  welcome: { teamLeaderName: "Pastor Jane", welcomeMessage: "Welcome home, family." },
  vision: {
    vision: "A people who reign in life.",
    coreValues: [{ title: "Prayer", line: "We pray first." }, { title: "Love" }],
  },
};

describe("managePastoral (AC-1)", () => {
  it("is granted to Pastoral's HOD, delegate and a System Admin, and to no one else", async () => {
    const t = testConvex();
    const c = await cast(t);
    const slug = "pastoral";
    for (const holder of [c.pastoralHod, c.pastoralDelegate, c.systemAdmin]) {
      as(holder);
      const shell = await t.query(api.departmentShell.getShellContext, { slug });
      expect(shell?.can.managePastoral).toBe(true);
      expect(await t.query(api.themes.listThemes, {})).toEqual([]);
    }
    for (const other of [c.pastoralRoster, c.adminDelegate, c.mediaHod, c.member]) {
      as(other);
      const shell = await t.query(api.departmentShell.getShellContext, { slug });
      expect(shell?.can.managePastoral ?? false).toBe(false);
      expect(await t.query(api.themes.listThemes, {})).toBeNull();
      expect(await t.query(api.homeContent.getHomeContentForEdit, {})).toBeNull();
    }
    // No other department's shell grants it.
    as(c.mediaHod);
    const media = await t.query(api.departmentShell.getShellContext, { slug: "media" });
    expect(media?.can.managePastoral).toBe(false);
  });
});

describe("themes move to Pastoral (AC-4, AC-5)", () => {
  const theme = (periodStart: number, periodEnd: number) => ({
    scope: "monthly" as const,
    title: "Kingdom leadership",
    scriptureReference: "Matthew 16:19",
    scriptureText: "And I will give unto thee the keys",
    periodStart,
    periodEnd,
  });

  it("lets Pastoral write themes, logged on Pastoral, and refuses Administration", async () => {
    const t = testConvex();
    const c = await cast(t);
    as(c.adminDelegate);
    await expect(t.mutation(api.themes.createTheme, theme(T0, T0 + DAY))).rejects.toThrow();

    as(c.pastoralDelegate);
    const { themeId: id } = await t.mutation(api.themes.createTheme, theme(T0, T0 + DAY));
    const logs = await t.run((ctx) => ctx.db.query("activityLogs").collect());
    expect(logs.find((l) => l.targetId === id)?.departmentId).toBe(c.d.pastoral);

    as(c.adminDelegate);
    await expect(t.mutation(api.themes.deleteTheme, { themeId: id })).rejects.toThrow();
  });

  it("warns while next month has no theme, and stops once one covers its first day", async () => {
    const t = testConvex();
    const c = await cast(t);
    as(c.pastoralHod);
    const gap = await t.query(api.themes.getNextMonthThemeGap, {});
    expect(gap).toEqual({ missing: true, label: "December 2026" });

    const { startsAt } = kampalaNextMonth(T0);
    // A theme starting on the 10th still leaves the 1st bare.
    await t.mutation(api.themes.createTheme, theme(startsAt + 9 * DAY, startsAt + 30 * DAY));
    expect((await t.query(api.themes.getNextMonthThemeGap, {}))?.missing).toBe(true);
    await t.mutation(api.themes.createTheme, theme(startsAt, startsAt + 30 * DAY));
    expect((await t.query(api.themes.getNextMonthThemeGap, {}))?.missing).toBe(false);
  });
});

describe("Home content (AC-7 to AC-11)", () => {
  it("shows members nothing until Pastoral fills it in, then both cards", async () => {
    const t = testConvex();
    const c = await cast(t);
    as(c.member);
    expect(await t.query(api.homeContent.getHomeContent, {})).toEqual({ welcome: null, vision: null });
    await expect(
      t.mutation(api.homeContent.saveHomeContent, { expectedVersion: 0, ...fullContent })
    ).rejects.toThrow();

    as(c.pastoralHod);
    const { version } = await t.mutation(api.homeContent.saveHomeContent, {
      expectedVersion: 0,
      ...fullContent,
    });
    expect(version).toBe(1);

    as(c.member);
    const home = await t.query(api.homeContent.getHomeContent, {});
    expect(home?.welcome).toMatchObject({ teamLeaderName: "Pastor Jane", photoUrl: null });
    expect(home?.vision?.coreValues.map((v) => v.title)).toEqual(["Prayer", "Love"]);

    const logs = await t.run((ctx) => ctx.db.query("activityLogs").collect());
    const saved = logs.find((l) => l.action === "pastoral.home_content_saved");
    expect(saved?.metadata).toMatchObject({ sections: ["welcome", "vision"], version: 1 });
  });

  it("refuses a save against an older version, and one that changes nothing (AC-9)", async () => {
    const t = testConvex();
    const c = await cast(t);
    as(c.pastoralHod);
    await t.mutation(api.homeContent.saveHomeContent, { expectedVersion: 0, ...fullContent });

    as(c.pastoralDelegate);
    await expect(
      t.mutation(api.homeContent.saveHomeContent, { expectedVersion: 0, ...emptyContent })
    ).rejects.toThrow(/HOME_CONTENT_STALE/);
    await expect(
      t.mutation(api.homeContent.saveHomeContent, { expectedVersion: 1, ...fullContent })
    ).rejects.toThrow(/HOME_CONTENT_NOTHING_CHANGED/);

    // Clearing both sections hides both cards again.
    await t.mutation(api.homeContent.saveHomeContent, { expectedVersion: 1, ...emptyContent });
    expect(await t.query(api.homeContent.getHomeContent, {})).toEqual({ welcome: null, vision: null });
  });

  it("refuses what the shared schema refuses, with its words (AC-10)", async () => {
    const t = testConvex();
    const c = await cast(t);
    as(c.pastoralHod);
    await expect(
      t.mutation(api.homeContent.saveHomeContent, {
        expectedVersion: 0,
        welcome: { teamLeaderName: "Pastor Jane", welcomeMessage: "" },
        vision: { vision: "", coreValues: [] },
      })
    ).rejects.toThrow("Enter the welcome message.");
    await expect(
      t.mutation(api.homeContent.saveHomeContent, {
        expectedVersion: 0,
        welcome: { teamLeaderName: "", welcomeMessage: "" },
        vision: { vision: "V", coreValues: [{ title: "Love" }, { title: "love" }] },
      })
    ).rejects.toThrow();
  });
});

describe("church overview reads only (AC-3, AC-16, AC-17, AC-18)", () => {
  it("lets Pastoral read departments, clans and membership totals", async () => {
    const t = testConvex();
    const c = await cast(t);
    as(c.pastoralDelegate);
    const departments = await t.query(api.departments.listForAdministration, {});
    expect(departments?.map((d) => d.name)).toEqual([
      "Administration",
      "Pastoral",
      "Media",
      "Education",
    ]);
    expect(departments?.at(-1)?.paused).toBe(true);
    expect(await t.query(api.clans.listForAdministration, {})).toHaveLength(2);
    const analytics = await t.query(api.memberProfiles.listProfilesForAnalytics, {});
    expect(analytics?.length).toBeGreaterThan(0);
    // No names in the analytics read.
    expect(JSON.stringify(analytics)).not.toContain("Pastorhod");

    as(c.mediaHod);
    expect(await t.query(api.departments.listForAdministration, {})).toBeNull();
    expect(await t.query(api.pastoral.getClanMembers, { clanId: c.d.clanA })).toBeNull();
  });

  it("shows a roster and a clan with contact details only", async () => {
    const t = testConvex();
    const c = await cast(t);
    const singer = await createUser(t, "Singer", { clanId: c.d.clanA });
    await seat(t, singer, c.d.media, "Choir lead");
    await createUser(t, "Newcomer", { clanId: c.d.clanA, status: "pending_verification" });
    await createUser(t, "Returned", { clanId: c.d.clanA, status: "sent_back" });

    as(c.pastoralHod);
    const roster = await t.query(api.pastoral.getDepartmentRoster, { departmentId: c.d.media });
    expect(roster?.members).toEqual([
      expect.objectContaining({
        name: "Singer Test",
        positionTitle: "Choir lead",
        phone: "+256700000000",
        email: "singer@test.org",
      }),
    ]);
    const clan = await t.query(api.pastoral.getClanMembers, { clanId: c.d.clanA });
    expect(clan?.verified.map((p) => p.name)).toEqual(["Singer Test"]);
    expect(clan?.pending.map((p) => p.name)).toEqual(["Newcomer Test"]);
    // Nothing private rides along.
    expect(JSON.stringify([roster, clan])).not.toContain("Private Person");
  });

  it("refuses Pastoral every Administration write it can now read around", async () => {
    const t = testConvex();
    const c = await cast(t);
    const singer = await createUser(t, "Singer", { clanId: c.d.clanA });
    const membershipId = await seat(t, singer, c.d.media);
    const pending = await createUser(t, "Newcomer", { status: "pending_verification" });
    const profile = await t.run((ctx) =>
      ctx.db
        .query("memberProfiles")
        .withIndex("by_userId", (q) => q.eq("userId", pending.userId))
        .unique()
    );

    for (const holder of [c.pastoralHod, c.pastoralDelegate]) {
      as(holder);
      await expect(
        t.mutation(api.roles.assignRole, {
          roleType: "hod",
          userId: singer.userId,
          departmentId: c.d.media,
        })
      ).rejects.toThrow();
      await expect(
        t.mutation(api.roles.assignRole, {
          roleType: "clan_elder",
          userId: singer.userId,
          clanId: c.d.clanA,
        })
      ).rejects.toThrow();
      await expect(
        t.mutation(api.memberProfiles.verifyProfile, {
          profileId: profile!._id,
          seenUpdatedAt: profile!.updatedAt,
        })
      ).rejects.toThrow();
      await expect(
        t.mutation(api.departmentMemberships.removeDepartmentMember, { membershipId })
      ).rejects.toThrow();
    }
    const roles = await t.run((ctx) => ctx.db.query("roleAssignments").collect());
    expect(roles.some((r) => r.userId === singer.userId)).toBe(false);
  });
});

describe("Pastoral dashboard (AC-20)", () => {
  it("says nothing where there is nothing, and counts what there is", async () => {
    const t = testConvex();
    const c = await cast(t);
    as(c.mediaHod);
    expect(await t.query(api.pastoral.getPastoralDashboard, {})).toBeNull();

    as(c.pastoralHod);
    const first = await t.query(api.pastoral.getPastoralDashboard, {});
    expect(first).toMatchObject({ inbox: null, listening: null });
    expect(first?.themes.nextMonthMissing).toBe("December 2026");
    // Paused Education is not counted; Administration and Media have no HOD in
    // this cast except Media, so Administration shows.
    expect(first?.leaderless?.departments).toEqual(["Administration"]);
    expect(first?.leaderless?.clans).toEqual(["Judah", "Levi"]);
    expect(first?.membership?.verified).toBeGreaterThan(0);

    const broadcastId = await t.run(async (ctx) => {
      const id = await ctx.db.insert("radioBroadcasts", {
        oneOffName: "Morning Glory",
        origin: "oneOff",
        startsAt: T0 - DAY,
        endsAt: T0 - DAY + 3600_000,
        isRecorded: false,
        status: "scheduled",
        adjusted: true,
      });
      for (const [type, hidden] of [
        ["prayer_request", false],
        ["prayer_request", true],
        ["testimony", false],
      ] as const) {
        await ctx.db.insert("radioInboxItems", {
          broadcastId: id,
          senderUserId: c.member.userId,
          type,
          body: "x",
          createdAt: T0 - DAY,
          ...(hidden ? { hiddenAt: T0, hiddenBy: c.pastoralHod.userId } : {}),
        });
      }
      await ctx.db.insert("listeningSessions", {
        userId: c.member.userId,
        deviceId: "d1",
        broadcastId: id,
        startedAt: T0 - DAY,
        lastBeatAt: T0 - DAY,
        seconds: 5400,
      });
      return id;
    });
    expect(broadcastId).toBeTruthy();

    const after = await t.query(api.pastoral.getPastoralDashboard, {});
    expect(after?.inbox).toEqual({ prayerRequests: 1, testimonies: 1, awaitingPrayer: 1 });
    expect(after?.listening).toEqual({ uniqueListeners: 1, hours: 1.5 });
  });
});
