import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SUPER_T_ERRORS, superTGateStart } from "@klt-cyber/shared";
import { testConvex } from "./test.setup";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { authComponent } from "./auth";

/**
 * Super T (spec 0031, AC-13 to AC-24, AC-27): the elder's rota, the member's
 * reminders, the record and Media's view of it.
 */

const HOUR = 60 * 60 * 1000;
// Sunday 2026-12-27, 13:00 in Kampala. The coming Super T is Tuesday the 29th.
const T0 = Date.UTC(2026, 11, 27, 10, 0, 0);
const WEEK = "2026-12-29";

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

/**
 * Judah is the 4th clan, so it holds gates 3 (Tuesday 9AM) and 15 (Tuesday
 * 9PM). An elder, two verified members, one waiting, a Media HOD.
 */
async function setup(t: T) {
  const { media, clans } = await seed(t);
  const clanId = clans[3] as Id<"clans">;
  const elder = await createUser(t, "Elder", { clanId });
  await grant(t, elder, "clan_elder", { clanId });
  const amy = await createUser(t, "Amy", { clanId, phone: "+256701111111" });
  const ben = await createUser(t, "Ben", { clanId });
  const cara = await createUser(t, "Cara", { clanId });
  const waiting = await createUser(t, "Wes", { clanId, status: "pending_verification" });
  const outsider = await createUser(t, "Olu", { clanId: clans[0] });
  const mediaHod = await createUser(t, "Mona");
  await grant(t, mediaHod, "hod", { departmentId: media });
  return { media, clans, clanId, elder, amy, ben, cara, waiting, outsider, mediaHod };
}

async function gate(t: T, slot: number) {
  return await t.run((ctx) =>
    ctx.db
      .query("superTGates")
      .withIndex("by_week_slot", (q) => q.eq("weekKey", WEEK).eq("slot", slot))
      .unique()
  );
}

describe("the elder's week (AC-13, AC-14)", () => {
  it("shows the clan's two gates 12 hours apart with the Monday deadline", async () => {
    const t = testConvex();
    const { clanId, elder } = await setup(t);
    as(elder);
    const week = await t.query(api.superT.getClanWeek, { clanId, now: T0 });
    expect(week?.weekKey).toBe(WEEK);
    expect(week?.gates.map((g) => [g.slot, g.label, g.canChange])).toEqual([
      [3, "Tuesday 9AM to 10AM", true],
      [15, "Tuesday 9PM to 10PM", true],
    ]);
    expect(week?.deadline).toBe(Date.UTC(2026, 11, 28, 13));
    expect(week?.pastDeadline).toBe(false);
    // Verified members only can be chosen.
    expect(week?.candidates.map((c) => c.name)).toEqual(["Amy Test", "Ben Test", "Cara Test", "Elder Test"]);
  });
});

describe("assigning a gate (AC-15, AC-16, AC-25, AC-26)", () => {
  it("assigns up to two verified clan members and tells each new one", async () => {
    const t = testConvex();
    const { clanId, elder, amy, ben } = await setup(t);
    as(elder);
    await t.mutation(api.superT.assignGate, {
      clanId,
      weekKey: WEEK,
      slot: 3,
      assigneeIds: [amy.userId, ben.userId],
    });
    expect((await gate(t, 3))?.assigneeIds).toEqual([amy.userId, ben.userId]);

    const notices = await scheduledNotices(t);
    expect(notices.map((n) => [n.kind, n.audience])).toEqual([
      ["N30", { type: "users", userIds: [amy.userId] }],
      ["N30", { type: "users", userIds: [ben.userId] }],
    ]);
    expect(notices[0]?.body).toContain("Tuesday 9AM to 10AM");

    // Swapping Ben for Amy tells only... nobody new is added, Ben is removed.
    await t.mutation(api.superT.assignGate, { clanId, weekKey: WEEK, slot: 3, assigneeIds: [amy.userId] });
    expect(await scheduledNotices(t)).toHaveLength(2);

    const log = (await logs(t)).filter((l) => l.action === "superT.gate_assigned");
    expect(log).toHaveLength(2);
    expect(JSON.stringify(log)).not.toContain("+2567");
  });

  it("refuses a third person, a waiting member, another clan's member and another clan's gate", async () => {
    const t = testConvex();
    const { clanId, elder, amy, ben, cara, waiting, outsider } = await setup(t);
    as(elder);
    const assign = (slot: number, ids: Id<"users">[]) =>
      t.mutation(api.superT.assignGate, { clanId, weekKey: WEEK, slot, assigneeIds: ids });
    await expect(assign(3, [amy.userId, ben.userId, cara.userId])).rejects.toThrow(SUPER_T_ERRORS.GATE_FULL);
    await expect(assign(3, [waiting.userId])).rejects.toThrow(SUPER_T_ERRORS.NOT_CLAN_MEMBER);
    await expect(assign(3, [outsider.userId])).rejects.toThrow(SUPER_T_ERRORS.NOT_CLAN_MEMBER);
    await expect(assign(4, [amy.userId])).rejects.toThrow(SUPER_T_ERRORS.NOT_CLAN_GATE);
    await expect(
      t.mutation(api.superT.assignGate, { clanId, weekKey: "2027-01-05", slot: 3, assigneeIds: [] })
    ).rejects.toThrow(SUPER_T_ERRORS.NOT_THIS_WEEK);
  });

  it("lets one person hold both gates, allows changes after the deadline, and locks a started gate", async () => {
    const t = testConvex();
    const { clanId, elder, amy } = await setup(t);
    as(elder);
    // Tuesday 8AM: past the Monday deadline, before gate 3 at 9AM.
    vi.setSystemTime(superTGateStart(WEEK, 3) - HOUR);
    await t.mutation(api.superT.assignGate, { clanId, weekKey: WEEK, slot: 3, assigneeIds: [amy.userId] });
    await t.mutation(api.superT.assignGate, { clanId, weekKey: WEEK, slot: 15, assigneeIds: [amy.userId] });

    vi.setSystemTime(superTGateStart(WEEK, 3));
    await expect(
      t.mutation(api.superT.assignGate, { clanId, weekKey: WEEK, slot: 3, assigneeIds: [] })
    ).rejects.toThrow(SUPER_T_ERRORS.GATE_STARTED);
  });

  it("refuses anyone who is not this clan's elder", async () => {
    const t = testConvex();
    const { clanId, amy, mediaHod } = await setup(t);
    for (const who of [amy, mediaHod]) {
      as(who);
      await expect(
        t.mutation(api.superT.assignGate, { clanId, weekKey: WEEK, slot: 3, assigneeIds: [] })
      ).rejects.toThrow(/elder or a System Admin/);
      expect(await t.query(api.superT.getClanWeek, { clanId, now: T0 })).toBeNull();
    }
  });
});

describe("the gate reminder (AC-17)", () => {
  it("reminds an assigned member once, and never someone removed", async () => {
    const t = testConvex();
    const { clanId, elder, amy, ben } = await setup(t);
    as(elder);
    await t.mutation(api.superT.assignGate, {
      clanId,
      weekKey: WEEK,
      slot: 3,
      assigneeIds: [amy.userId, ben.userId],
    });
    const jobs = await t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect());
    const reminderJobs = jobs.filter((j) => j.name.includes("deliverGateReminder"));
    expect(reminderJobs).toHaveLength(2);
    expect(reminderJobs[0]?.scheduledTime).toBe(superTGateStart(WEEK, 3) - HOUR);

    await t.mutation(api.superT.assignGate, { clanId, weekKey: WEEK, slot: 3, assigneeIds: [amy.userId] });
    vi.setSystemTime(superTGateStart(WEEK, 3) - HOUR);

    const args = (userId: Id<"users">) => ({ weekKey: WEEK, slot: 3, userId });
    expect(await t.mutation(internal.superT.deliverGateReminder, args(amy.userId))).toEqual({ delivered: true });
    expect(await t.mutation(internal.superT.deliverGateReminder, args(amy.userId))).toMatchObject({
      delivered: false,
      reason: "already_reminded",
    });
    expect(await t.mutation(internal.superT.deliverGateReminder, args(ben.userId))).toMatchObject({
      delivered: false,
      reason: "not_assigned",
    });
    const n31 = (await scheduledNotices(t)).filter((n) => n.kind === "N31");
    expect(n31).toHaveLength(1);
    expect(n31[0]?.audience).toEqual({ type: "users", userIds: [amy.userId] });
  });
});

describe("the elder reminder (AC-18)", () => {
  it("reminds only the elders of clans with an empty gate", async () => {
    const t = testConvex();
    const { clans, clanId, elder, amy, ben } = await setup(t);
    // Reuben has an elder and both gates empty; Simeon has no elder.
    const reubenElder = await createUser(t, "Ruth", { clanId: clans[0] });
    await grant(t, reubenElder, "clan_elder", { clanId: clans[0] });
    as(elder);
    await t.mutation(api.superT.assignGate, { clanId, weekKey: WEEK, slot: 3, assigneeIds: [amy.userId] });
    await t.mutation(api.superT.assignGate, { clanId, weekKey: WEEK, slot: 15, assigneeIds: [ben.userId] });

    const result = await t.mutation(internal.superT.remindElders, {});
    expect(result.reminded).toBe(1);
    const n29 = (await scheduledNotices(t)).filter((n) => n.kind === "N29");
    expect(n29).toHaveLength(1);
    expect(n29[0]?.audience).toEqual({ type: "users", userIds: [reubenElder.userId] });
    expect(n29[0]?.body).toContain("Reuben still has 2 gates");
  });
});

describe("the record and Media (AC-20 to AC-24)", () => {
  it("records empty gates not observed and assigned gates observed when they end", async () => {
    const t = testConvex();
    const { clanId, elder, amy } = await setup(t);
    as(elder);
    await t.mutation(api.superT.assignGate, { clanId, weekKey: WEEK, slot: 3, assigneeIds: [amy.userId] });

    vi.setSystemTime(superTGateStart(WEEK, 4) + 5 * 60_000); // gates 0 to 3 have ended
    const first = await t.mutation(internal.superT.recordEndedGates, {});
    expect(first.recorded).toBe(4);
    expect((await gate(t, 3))?.outcome).toBe("observed");
    expect((await gate(t, 0))?.outcome).toBe("not_observed");
    expect((await gate(t, 4))).toBeNull();
    // A second run writes nothing new.
    expect((await t.mutation(internal.superT.recordEndedGates, {})).recorded).toBe(0);
  });

  it("lets Media see the week with phones, mark a no-show, tell the elder, and undo", async () => {
    const t = testConvex();
    const { clanId, elder, amy, mediaHod, outsider } = await setup(t);
    as(elder);
    await t.mutation(api.superT.assignGate, { clanId, weekKey: WEEK, slot: 3, assigneeIds: [amy.userId] });

    as(mediaHod);
    const before = await t.query(api.superT.getMediaWeek, { now: T0 });
    expect(before?.gates).toHaveLength(24);
    expect(before?.gates[3]).toMatchObject({ clanName: "Judah", empty: false, canMark: false });
    expect(before?.gates[3]?.assignees).toEqual([
      { userId: amy.userId, name: "Amy Test", phone: "+256701111111" },
    ]);
    expect(before?.gates[0]?.clanName).toBe("Reuben");
    expect(before?.emptyCount).toBe(23);
    await expect(t.mutation(api.superT.markNotObserved, { weekKey: WEEK, slot: 3 })).rejects.toThrow(
      SUPER_T_ERRORS.NOT_STARTED
    );

    vi.setSystemTime(superTGateStart(WEEK, 3) + 10 * 60_000);
    await t.mutation(api.superT.markNotObserved, { weekKey: WEEK, slot: 3 });
    await expect(t.mutation(api.superT.markNotObserved, { weekKey: WEEK, slot: 2 })).rejects.toThrow(
      SUPER_T_ERRORS.GATE_EMPTY
    );
    const n32 = (await scheduledNotices(t)).filter((n) => n.kind === "N32");
    expect(n32).toHaveLength(1);
    expect(n32[0]?.audience).toEqual({ type: "users", userIds: [elder.userId] });

    // When it ends, the mark makes it not observed.
    vi.setSystemTime(superTGateStart(WEEK, 4) + 60_000);
    await t.mutation(internal.superT.recordEndedGates, {});
    expect((await gate(t, 3))?.outcome).toBe("not_observed");

    // Undo before the week is over puts it back to observed, telling nobody.
    await t.mutation(api.superT.unmarkNotObserved, { weekKey: WEEK, slot: 3 });
    expect((await gate(t, 3))?.outcome).toBe("observed");
    expect((await scheduledNotices(t)).filter((n) => n.kind === "N32")).toHaveLength(1);

    // After the week, the record is final.
    vi.setSystemTime(superTGateStart(WEEK, 24));
    await expect(t.mutation(api.superT.markNotObserved, { weekKey: WEEK, slot: 3 })).rejects.toThrow(
      SUPER_T_ERRORS.WEEK_OVER
    );

    // Nobody without Media's radio work sees any of it.
    as(outsider);
    expect(await t.query(api.superT.getMediaWeek, { now: T0 })).toBeNull();
    await expect(t.mutation(api.superT.unmarkNotObserved, { weekKey: WEEK, slot: 3 })).rejects.toThrow(
      /Not authorized/
    );
  });

  it("shows history to Media for every clan and to the elder for their own", async () => {
    const t = testConvex();
    const { clanId, elder, amy, mediaHod } = await setup(t);
    as(elder);
    await t.mutation(api.superT.assignGate, { clanId, weekKey: WEEK, slot: 3, assigneeIds: [amy.userId] });
    vi.setSystemTime(superTGateStart(WEEK, 24) + 60_000); // the whole Super T is over
    await t.mutation(internal.superT.recordEndedGates, {});

    const later = superTGateStart(WEEK, 24) + 2 * 24 * HOUR;
    const mine = await t.query(api.superT.getClanHistory, { clanId, now: later });
    expect(mine?.map((r) => [r.weekKey, r.slot, r.outcome, r.assignees])).toEqual([
      [WEEK, 3, "observed", ["Amy Test"]],
      [WEEK, 15, "not_observed", []],
    ]);

    as(mediaHod);
    const all = await t.query(api.superT.getMediaHistory, { now: later });
    expect(all?.rows).toHaveLength(24);
    const judahOnly = await t.query(api.superT.getMediaHistory, { now: later, clanId });
    expect(judahOnly?.rows).toHaveLength(2);
  });
});

describe("the member's gate (AC-19)", () => {
  it("shows the member their gate until it ends", async () => {
    const t = testConvex();
    const { clanId, elder, amy, ben } = await setup(t);
    as(elder);
    await t.mutation(api.superT.assignGate, { clanId, weekKey: WEEK, slot: 15, assigneeIds: [amy.userId] });

    as(amy);
    expect(await t.query(api.superT.getMyGate, { now: T0 })).toMatchObject({
      slot: 15,
      label: "Tuesday 9PM to 10PM",
    });
    expect(await t.query(api.superT.getMyGate, { now: superTGateStart(WEEK, 16) })).toBeNull();
    as(ben);
    expect(await t.query(api.superT.getMyGate, { now: T0 })).toBeNull();
  });
});
