import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { kampalaKeyStart, superTGateStart } from "@klt-cyber/shared";
import { testConvex } from "./test.setup";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { authComponent } from "./auth";

/**
 * Radio Insights (spec 0032, AC-1, AC-5, AC-12, AC-13, AC-16, AC-18): who may
 * see it, the live card, and the report worked out from real rows. The
 * counting itself is tested in packages/shared radioInsights.test.ts.
 */

const HOUR = 60 * 60 * 1000;
// Wednesday 2026-12-23, noon in Kampala.
const T0 = Date.UTC(2026, 11, 23, 9, 0, 0);
const at = (key: string, hour: number) => kampalaKeyStart(key) + hour * HOUR;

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
  return await t.run(async (ctx) => {
    const media = await ctx.db.insert("departments", { name: "Media", order: 2 });
    const pastoral = await ctx.db.insert("departments", { name: "Pastoral", order: 1 });
    const reuben = await ctx.db.insert("clans", { name: "Reuben", order: 1 });
    const judah = await ctx.db.insert("clans", { name: "Judah", order: 2 });
    const program = await ctx.db.insert("radioPrograms", {
      name: "Morning Glory",
      nameKey: "morning glory",
      description: "",
      days: [3],
      startTime: "08:00",
      durationMinutes: 120,
      recurrence: "weekly",
      recordByDefault: true,
      followedByDefault: false,
      isActive: true,
      updatedAt: T0,
    });
    const superT = await ctx.db.insert("radioPrograms", {
      name: "Super T",
      nameKey: "super t",
      seedKey: "super-t",
      description: "",
      days: [2],
      startTime: "06:00",
      durationMinutes: 1440,
      recurrence: "weekly",
      recordByDefault: false,
      followedByDefault: false,
      isActive: true,
      updatedAt: T0,
    });
    return { media, pastoral, reuben, judah, program, superT };
  });
}

async function createUser(
  t: T,
  firstName: string,
  opts: { clanId?: Id<"clans">; sex?: "male" | "female"; year?: number; role?: "visitor" | "member"; profile?: boolean } = {}
): Promise<Person> {
  const authId = `test:${crypto.randomUUID()}`;
  return await t.run(async (ctx) => {
    const userId = await ctx.db.insert("users", {
      authId,
      email: `${firstName.toLowerCase()}@test.org`,
      firstName,
      lastName: "Test",
      role: opts.role ?? "member",
      profileCompleted: true,
    });
    if (opts.profile !== false) {
      await ctx.db.insert("memberProfiles", {
        userId,
        firstName,
        lastName: "Test",
        phone: "+256700000000",
        sex: opts.sex ?? "female",
        ...(opts.year ? { dateOfBirth: { day: 1, month: 1, year: opts.year } } : {}),
        maritalStatus: "single",
        mentorshipStatus: "enrolled",
        profileStatus: "verified",
        ...(opts.clanId ? { clanId: opts.clanId } : {}),
        createdAt: T0,
        updatedAt: T0,
      } as never);
    }
    return { userId, authId };
  });
}

async function grant(t: T, person: Person, roleType: string, departmentId?: Id<"departments">) {
  await t.run((ctx) =>
    ctx.db.insert("roleAssignments", {
      userId: person.userId,
      roleType,
      assignedBy: person.userId,
      status: "active",
      ...(departmentId ? { departmentId } : {}),
    } as never)
  );
}

async function broadcast(t: T, startsAt: number, hours: number, programId?: Id<"radioPrograms">) {
  return await t.run((ctx) =>
    ctx.db.insert("radioBroadcasts", {
      ...(programId ? { programId } : { oneOffName: "Crusade night" }),
      origin: programId ? "scheduled" : "oneOff",
      startsAt,
      endsAt: startsAt + hours * HOUR,
      isRecorded: false,
      status: "scheduled",
      adjusted: false,
    })
  );
}

async function listen(t: T, person: Person, broadcastId: Id<"radioBroadcasts">, startedAt: number, seconds: number) {
  await t.run((ctx) =>
    ctx.db.insert("listeningSessions", {
      userId: person.userId,
      deviceId: "device",
      broadcastId,
      startedAt,
      lastBeatAt: startedAt + seconds * 1000,
      seconds,
      closedAt: startedAt + seconds * 1000,
    })
  );
}

const RANGE = { from: "2026-12-01", to: "2026-12-23" };

describe("who may see Radio Insights (AC-1)", () => {
  it("lets Media, Pastoral's leaders and the System Admin in, and nobody else", async () => {
    const t = testConvex();
    const s = await seed(t);
    const mediaHod = await createUser(t, "Mediahod");
    await grant(t, mediaHod, "hod", s.media);
    const pastoralDelegate = await createUser(t, "Pastor");
    await grant(t, pastoralDelegate, "department_admin", s.pastoral);
    const admin = await createUser(t, "Admin");
    await grant(t, admin, "system_admin");
    const nobody = await createUser(t, "Nobody");
    const pastoralRoster = await createUser(t, "Roster");
    await t.run((ctx) =>
      ctx.db.insert("departmentMemberships", {
        userId: pastoralRoster.userId,
        departmentId: s.pastoral,
        addedBy: pastoralRoster.userId,
        status: "active",
      })
    );

    for (const viewer of [mediaHod, pastoralDelegate, admin]) {
      as(viewer);
      expect(await t.query(api.radioInsights.getLive, {})).not.toBeNull();
      expect(await t.query(api.radioInsights.getFilterOptions, RANGE)).not.toBeNull();
      await expect(t.action(api.radioInsights.getReport, { filters: RANGE })).resolves.toBeTruthy();
    }
    for (const outsider of [nobody, pastoralRoster, null]) {
      as(outsider);
      expect(await t.query(api.radioInsights.getLive, {})).toBeNull();
      expect(await t.query(api.radioInsights.getFilterOptions, RANGE)).toBeNull();
      await expect(t.action(api.radioInsights.getReport, { filters: RANGE })).rejects.toThrow(
        /RADIO_INSIGHTS_NOT_AUTHORIZED/
      );
    }
  });

  it("refuses a range that ends after today", async () => {
    const t = testConvex();
    await seed(t);
    const admin = await createUser(t, "Admin");
    await grant(t, admin, "system_admin");
    as(admin);
    await expect(
      t.action(api.radioInsights.getReport, { filters: { from: "2026-12-01", to: "2026-12-24" } })
    ).rejects.toThrow(/RADIO_INSIGHTS_RANGE_FUTURE/);
  });
});

describe("the live card (AC-5)", () => {
  it("shows the probe's listener count and what is on air", async () => {
    const t = testConvex();
    const s = await seed(t);
    const admin = await createUser(t, "Admin");
    await grant(t, admin, "system_admin");
    await broadcast(t, T0 - HOUR, 2, s.program);
    await t.run((ctx) =>
      ctx.db.insert("radioStatus", {
        detected: "live",
        lastLiveAt: T0 - 1000,
        lastProbeAt: T0 - 1000,
        lastProbeOk: true,
        inAppListeners: 7,
      } as never)
    );
    as(admin);
    expect(await t.query(api.radioInsights.getLive, {})).toEqual({
      listenersNow: 7,
      onAir: "Morning Glory",
    });
  });
});

describe("the report (AC-6 to AC-13, AC-16)", () => {
  it("adds up real listening, ranks programs, filters people and names nobody", async () => {
    const t = testConvex();
    const s = await seed(t);
    const admin = await createUser(t, "Admin");
    await grant(t, admin, "system_admin");
    const ann = await createUser(t, "Ann", { clanId: s.judah, year: 1990 });
    const ben = await createUser(t, "Ben", { clanId: s.judah, sex: "male", year: 2008 });
    const cat = await createUser(t, "Cat", { clanId: s.reuben });
    const vic = await createUser(t, "Vic", { role: "visitor", profile: false });

    const morning = await broadcast(t, at("2026-12-09", 8), 2, s.program);
    const crusade = await broadcast(t, at("2026-12-12", 19), 3);
    const before = await broadcast(t, at("2026-11-20", 8), 2, s.program);
    await listen(t, ann, morning, at("2026-12-09", 8), 3600);
    await listen(t, ben, morning, at("2026-12-09", 8), 1800);
    await listen(t, cat, crusade, at("2026-12-12", 19), 1800);
    await listen(t, vic, crusade, at("2026-12-12", 19), 600);
    await listen(t, ann, before, at("2026-11-20", 8), 3600);

    await t.run(async (ctx) => {
      await ctx.db.insert("listeningByCity", { city: "Kampala", dateKey: "2026-12-09", seconds: 5400 });
      await ctx.db.insert("listeningByCity", { city: "Kampala", dateKey: "2026-12-12", seconds: 1800 });
      await ctx.db.insert("listeningByCity", { city: "Nairobi", dateKey: "2026-12-12", seconds: 600 });
      await ctx.db.insert("listeningByCity", { city: "London", dateKey: "2026-11-20", seconds: 3600 });
    });

    as(admin);
    const report = await t.action(api.radioInsights.getReport, { filters: RANGE });
    expect(report.totals).toEqual({ seconds: 7800, listeners: 4, averageSeconds: 1950 });
    expect(report.previousTotals.seconds).toBe(3600);
    expect(report.programs.map((p) => [p.name, p.oneOff, p.seconds, p.listeners])).toEqual([
      ["Morning Glory", false, 5400, 2],
      ["Crusade night", true, 2400, 2],
    ]);
    expect(report.cities).toEqual([
      { city: "Kampala", seconds: 7200 },
      { city: "Nairobi", seconds: 600 },
    ]);
    // Every clan row has fewer than three listeners, so none shows numbers.
    expect(report.byClan.every((r) => r.hidden && r.seconds === 0)).toBe(true);

    const judahOnly = await t.action(api.radioInsights.getReport, {
      filters: { ...RANGE, clanId: s.judah },
    });
    expect(judahOnly.totals.listeners).toBe(2);
    const visitors = await t.action(api.radioInsights.getReport, {
      filters: { ...RANGE, membership: "visitor" },
    });
    expect(visitors.totals).toMatchObject({ seconds: 600, listeners: 1 });
    const teens = await t.action(api.radioInsights.getReport, {
      filters: { ...RANGE, ageBracket: "13-19" },
    });
    expect(teens.totals).toMatchObject({ seconds: 1800, listeners: 1 });
    const oneOff = await t.action(api.radioInsights.getReport, {
      filters: { ...RANGE, program: "oneoff:Crusade night" },
    });
    expect(oneOff.totals.seconds).toBe(2400);

    // AC-16: nothing that could name a person leaves the server.
    const text = JSON.stringify([report, judahOnly, visitors]);
    for (const p of [ann, ben, cat, vic]) expect(text).not.toContain(p.userId);
    for (const name of ["Ann", "Ben", "Cat", "Vic", "+256", "@test.org"]) expect(text).not.toContain(name);
  });

  it("shows Super T outcomes and listening during each clan's gates (AC-12)", async () => {
    const t = testConvex();
    const s = await seed(t);
    const admin = await createUser(t, "Admin");
    await grant(t, admin, "system_admin");
    const ann = await createUser(t, "Ann", { clanId: s.judah });
    const week = "2026-12-15";
    const st = await broadcast(t, superTGateStart(week, 0), 24, s.superT);
    // An hour in Judah's first gate (slot 1 with two clans).
    await listen(t, ann, st, superTGateStart(week, 1), 3600);
    await t.run(async (ctx) => {
      await ctx.db.insert("superTGates", { weekKey: week, slot: 0, clanId: s.reuben, assigneeIds: [], remindedUserIds: [], outcome: "not_observed", updatedAt: T0 });
      await ctx.db.insert("superTGates", { weekKey: week, slot: 1, clanId: s.judah, assigneeIds: [ann.userId], remindedUserIds: [], outcome: "observed", updatedAt: T0 });
    });

    as(admin);
    const report = await t.action(api.radioInsights.getReport, { filters: RANGE });
    expect(report.superT.clans).toEqual([
      { clanId: s.reuben, name: "Reuben", gates: 1, observed: 0, notObserved: 1, seconds: 0, listeners: 0 },
      { clanId: s.judah, name: "Judah", gates: 1, observed: 1, notObserved: 0, seconds: 3600, listeners: 1 },
    ]);
    const options = await t.query(api.radioInsights.getFilterOptions, RANGE);
    expect(options?.programs.map((p) => p.name)).toEqual(["Super T"]);
    expect(options?.clans.map((c) => c.name)).toEqual(["Reuben", "Judah"]);
  });
});
