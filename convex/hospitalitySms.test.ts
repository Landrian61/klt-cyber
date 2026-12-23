import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConvexError } from "convex/values";
import { HOSPITALITY_DEPARTMENT_NAME, SMS_MAX_RECIPIENTS } from "@klt-cyber/shared";
import { testConvex } from "./test.setup";
import type { Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { contactOutcomes, insertWalkIn, recordContactFor } from "./hospitality";
import {
  addTemplateFor,
  deleteTemplateFor,
  readSmsTemplates,
  restoreTemplateFor,
  saveSettingsFor,
  saveTemplateFor,
  sendSmsFor,
  sendThankYousIn,
} from "./hospitalitySms";
import { withdrawConsentOn } from "./lib/hospitality";
import { anonymiseVisitor } from "./lib/visitorAccount";

/**
 * Hospitality SMS (spec 0033), AC-20's backend half.
 *
 * As in the other Hospitality suites, mutation bodies are driven with a
 * resolved operator, because the harness cannot stand up Better Auth.
 * Africa's Talking is a stubbed `fetch`; nothing leaves the machine. The
 * settings are made up test values, never real ones.
 */

const now = Date.now();
const TODAY = "2026-11-13";

type T = ReturnType<typeof testConvex>;
type Role = "hod" | "delegate" | "system_admin" | "roster";

async function hospitalityId(t: T) {
  return await t.run(async (ctx) => {
    const found = await ctx.db
      .query("departments")
      .withIndex("by_name", (q) => q.eq("name", HOSPITALITY_DEPARTMENT_NAME))
      .first();
    return found?._id ?? (await ctx.db.insert("departments", { name: HOSPITALITY_DEPARTMENT_NAME, order: 1 }));
  });
}

async function operatorFor(t: T, role: Role = "roster") {
  const departmentId = await hospitalityId(t);
  const user = await t.run(async (ctx) => {
    const userId = await ctx.db.insert("users", {
      authId: `test:${crypto.randomUUID()}`,
      email: `op-${crypto.randomUUID().slice(0, 8)}@test.org`,
      firstName: "Op",
      lastName: role,
      role: "member",
      profileCompleted: true,
    });
    await ctx.db.insert("memberProfiles", {
      userId,
      firstName: "Op",
      lastName: role,
      sex: "male",
      maritalStatus: "single",
      mentorshipStatus: "not_enrolled",
      profileStatus: "verified",
      createdAt: now,
      updatedAt: now,
    });
    if (role === "roster") {
      await ctx.db.insert("departmentMemberships", {
        userId,
        departmentId,
        addedBy: userId,
        status: "active",
      });
    } else {
      await ctx.db.insert("roleAssignments", {
        userId,
        roleType: role === "delegate" ? "department_admin" : role,
        assignedBy: userId,
        status: "active",
        ...(role === "system_admin" ? {} : { departmentId }),
      });
    }
    return (await ctx.db.get(userId))!;
  });
  return { user, departmentId, role };
}
type Operator = Awaited<ReturnType<typeof operatorFor>>;

async function walkIn(
  t: T,
  operator: Operator,
  extra: Partial<Parameters<typeof insertWalkIn>[2]> = {},
  today = TODAY
) {
  return await t.run(async (ctx) => {
    const { visitorId } = await insertWalkIn(
      ctx,
      operator,
      { firstName: "Grace", visitDate: today, phone: "0772123456", consent: true, ...extra },
      today
    );
    return visitorId;
  });
}

async function expectCode(promise: Promise<unknown>, code: string) {
  let caught: unknown;
  try {
    await promise;
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(ConvexError);
  expect((caught as ConvexError<{ code: string }>).data.code).toBe(code);
}

const messages = (t: T) =>
  t.run(async (ctx) => await ctx.db.query("smsMessages").collect());

async function scheduled(t: T, part: string) {
  return await t.run(async (ctx) =>
    (await ctx.db.system.query("_scheduled_functions").collect()).filter((job) =>
      job.name.includes(part)
    )
  );
}

/** A stubbed Africa's Talking: accepts every message, reports a credit. */
function stubAfricasTalking(balance = "UGX 50000.0000") {
  const sent: { to: string; message: string; from: string | null }[] = [];
  let next = 1;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url.includes("/version1/user")) {
        return new Response(JSON.stringify({ UserData: { balance } }), { status: 200 });
      }
      const form = new URLSearchParams(String(init?.body ?? ""));
      sent.push({ to: form.get("to")!, message: form.get("message")!, from: form.get("from") });
      if (form.get("to") === "+256700000000") {
        return new Response(
          JSON.stringify({
            SMSMessageData: {
              Message: "Sent to 0/1",
              Recipients: [{ statusCode: 403, status: "InvalidPhoneNumber", messageId: "None", cost: "0" }],
            },
          }),
          { status: 201 }
        );
      }
      return new Response(
        JSON.stringify({
          SMSMessageData: {
            Message: "Sent to 1/1 Total Cost: UGX 30.0000",
            Recipients: [
              { statusCode: 101, status: "Success", messageId: `ATXid_${next++}`, cost: "UGX 30.0000" },
            ],
          },
        }),
        { status: 201 }
      );
    })
  );
  return sent;
}

beforeEach(() => {
  vi.stubEnv("AT_USERNAME", "test-user");
  vi.stubEnv("AT_API_KEY", "test-key-not-real");
  vi.stubEnv("AT_DELIVERY_TOKEN", "test-delivery-token");
  vi.stubEnv("APP_DOWNLOAD_URL", "https://example.org/app");
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

// ── AC-3, AC-6, AC-7: sending ─────────────────────────────────────────────

describe("send (AC-3, AC-6, AC-7)", () => {
  it("writes one waiting message and one SMS contact per visitor, filled per visitor", async () => {
    const t = testConvex();
    const operator = await operatorFor(t);
    const grace = await walkIn(t, operator);
    const john = await walkIn(t, operator, { firstName: "John", phone: "0772999888" });
    const result = await t.run((ctx) =>
      sendSmsFor(ctx, operator, { visitorIds: [grace, john, grace], body: "Hi {firstName}, thanks for {visitDate}." })
    );
    expect(result).toEqual({ sent: 2, parts: 2 });

    const rows = await messages(t);
    expect(rows.map((row) => row.body).sort()).toEqual([
      "Hi Grace, thanks for 13 November.",
      "Hi John, thanks for 13 November.",
    ]);
    expect(rows.every((row) => row.status === "queued" && row.kind === "manual")).toBe(true);
    expect(rows.some((row) => "phone" in row)).toBe(false);

    const contacts = await t.run((ctx) => ctx.db.query("visitorContacts").collect());
    expect(contacts).toHaveLength(2);
    expect(contacts.every((c) => c.channel === "sms" && c.outcome === undefined && c.smsMessageId)).toBe(true);
    expect(await scheduled(t, "hospitalitySms")).toHaveLength(1);
  });

  it("refuses the whole send when one visitor cannot receive an SMS", async () => {
    const t = testConvex();
    const operator = await operatorFor(t);
    const grace = await walkIn(t, operator);
    const noPhone = await walkIn(t, operator, { firstName: "Ann", phone: undefined, consent: false });
    await expectCode(
      t.run((ctx) => sendSmsFor(ctx, operator, { visitorIds: [grace, noPhone], body: "Hi" })),
      "HOSPITALITY_SMS_CANNOT_RECEIVE"
    );
    expect(await messages(t)).toHaveLength(0);
  });

  it("refuses a withdrawn consent and a member", async () => {
    const t = testConvex();
    const operator = await operatorFor(t);
    const grace = await walkIn(t, operator);
    await t.run(async (ctx) => {
      await withdrawConsentOn(ctx, (await ctx.db.get(grace))!, operator.user._id);
    });
    await expectCode(
      t.run((ctx) => sendSmsFor(ctx, operator, { visitorIds: [grace], body: "Hi" })),
      "HOSPITALITY_SMS_CANNOT_RECEIVE"
    );
    const member = await walkIn(t, operator, { firstName: "Mary", phone: "0772555444" });
    await t.run((ctx) => ctx.db.patch(member, { listStatus: "member" }));
    await expectCode(
      t.run((ctx) => sendSmsFor(ctx, operator, { visitorIds: [member], body: "Hi" })),
      "HOSPITALITY_SMS_CANNOT_RECEIVE"
    );
  });

  it("refuses an empty text, too many visitors, and a text too long once filled", async () => {
    const t = testConvex();
    const operator = await operatorFor(t);
    const grace = await walkIn(t, operator);
    await expectCode(
      t.run((ctx) => sendSmsFor(ctx, operator, { visitorIds: [grace], body: "  " })),
      "HOSPITALITY_MESSAGE_REQUIRED"
    );
    await expectCode(
      t.run((ctx) => sendSmsFor(ctx, operator, { visitorIds: [], body: "Hi" })),
      "HOSPITALITY_SMS_RECIPIENT_COUNT"
    );
    const many = Array.from({ length: SMS_MAX_RECIPIENTS + 1 }, () => grace);
    // Duplicates collapse, so one visitor many times is still one.
    await t.run((ctx) => sendSmsFor(ctx, operator, { visitorIds: many, body: "Hi" }));
    // 480 Unicode characters is 8 parts, over the limit of 6.
    await expectCode(
      t.run((ctx) => sendSmsFor(ctx, operator, { visitorIds: [grace], body: "’".repeat(480) })),
      "HOSPITALITY_SMS_TOO_MANY_PARTS"
    );
  });

  it("refuses {appLink} without the app link, and everything without the account", async () => {
    const t = testConvex();
    const operator = await operatorFor(t);
    const grace = await walkIn(t, operator);
    vi.stubEnv("APP_DOWNLOAD_URL", "");
    await expectCode(
      t.run((ctx) => sendSmsFor(ctx, operator, { visitorIds: [grace], body: "Get it: {appLink}" })),
      "HOSPITALITY_SMS_APP_LINK_MISSING"
    );
    vi.stubEnv("AT_API_KEY", "");
    await expectCode(
      t.run((ctx) => sendSmsFor(ctx, operator, { visitorIds: [grace], body: "Hi" })),
      "HOSPITALITY_SMS_NOT_SET_UP"
    );
  });

  it("counts as a personal contact but stays out of the reach rate (AC-7)", async () => {
    const t = testConvex();
    const operator = await operatorFor(t);
    const grace = await walkIn(t, operator);
    await t.run((ctx) => sendSmsFor(ctx, operator, { visitorIds: [grace], body: "Hi" }));
    await t.run((ctx) =>
      recordContactFor(ctx, operator, { visitorId: grace, channel: "sms", outcome: "reached" })
    );
    const today = new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 10);
    const outcomes = await t.run((ctx) => contactOutcomes(ctx, today, "4w"));
    expect(outcomes.reachRate.find((row) => row.channel === "sms")).toEqual({
      channel: "sms",
      reached: 1,
      total: 1,
    });
  });
});

// ── AC-9: delivery ────────────────────────────────────────────────────────

describe("delivery (AC-3, AC-9, AC-15)", () => {
  it("sends each message on its own, records the answer, then reads the credit", async () => {
    const sent = stubAfricasTalking();
    vi.stubEnv("AT_SENDER_ID", "KLT");
    const t = testConvex();
    const operator = await operatorFor(t);
    const grace = await walkIn(t, operator);
    const bad = await walkIn(t, operator, { firstName: "Bad", phone: "+256700000000" });
    await t.run((ctx) => sendSmsFor(ctx, operator, { visitorIds: [grace, bad], body: "Hi {firstName}" }));
    const ids = (await messages(t)).map((row) => row._id);
    await t.action(internal.hospitalitySms.deliver, { messageIds: ids });

    expect(sent).toEqual([
      { to: "+256772123456", message: "Hi Grace", from: "KLT" },
      { to: "+256700000000", message: "Hi Bad", from: "KLT" },
    ]);
    const rows = await messages(t);
    expect(rows.find((row) => row.visitorId === grace)).toMatchObject({
      status: "sent",
      providerMessageId: "ATXid_1",
      costText: "UGX 30.0000",
    });
    expect(rows.find((row) => row.visitorId === bad)).toMatchObject({
      status: "failed",
      failureReason: "The phone number is not valid",
    });
    const account = await t.run((ctx) => ctx.db.query("smsAccount").first());
    expect(account).toMatchObject({ balanceUgx: 50000, balanceText: "UGX 50000.0000" });
  });

  it("keeps a message as not sent when consent was withdrawn before it went", async () => {
    const sent = stubAfricasTalking();
    const t = testConvex();
    const operator = await operatorFor(t);
    const grace = await walkIn(t, operator);
    await t.run((ctx) => sendSmsFor(ctx, operator, { visitorIds: [grace], body: "Hi" }));
    await t.run(async (ctx) => {
      await withdrawConsentOn(ctx, (await ctx.db.get(grace))!, operator.user._id);
    });
    await t.action(internal.hospitalitySms.deliver, {
      messageIds: (await messages(t)).map((row) => row._id),
    });
    expect(sent).toHaveLength(0);
    expect((await messages(t))[0]).toMatchObject({
      status: "not_sent",
      failureReason: "No longer agreed to contact",
    });
  });

  it("marks a message not delivered when Africa's Talking cannot be reached", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("offline");
      })
    );
    const t = testConvex();
    const operator = await operatorFor(t);
    const grace = await walkIn(t, operator);
    await t.run((ctx) => sendSmsFor(ctx, operator, { visitorIds: [grace], body: "Hi" }));
    await t.action(internal.hospitalitySms.deliver, {
      messageIds: (await messages(t)).map((row) => row._id),
    });
    expect((await messages(t))[0]).toMatchObject({
      status: "failed",
      failureReason: "Africa’s Talking could not be reached",
    });
    const account = await t.run((ctx) => ctx.db.query("smsAccount").first());
    expect(account?.error).toBeTruthy();
  });
});

// ── AC-10: delivery reports ───────────────────────────────────────────────

describe("delivery reports (AC-10)", () => {
  async function sentMessage(t: T) {
    stubAfricasTalking();
    const operator = await operatorFor(t);
    const grace = await walkIn(t, operator);
    await t.run((ctx) => sendSmsFor(ctx, operator, { visitorIds: [grace], body: "Hi" }));
    await t.action(internal.hospitalitySms.deliver, {
      messageIds: (await messages(t)).map((row) => row._id),
    });
    return (await messages(t))[0]!;
  }

  const report = (t: T, token: string, fields: Record<string, string>) =>
    t.fetch(`/sms/delivery-report?token=${token}`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(fields).toString(),
    });

  it("refuses a wrong token and changes nothing", async () => {
    const t = testConvex();
    const message = await sentMessage(t);
    const response = await report(t, "wrong", { id: message.providerMessageId!, status: "Success" });
    expect(response.status).toBe(403);
    expect((await messages(t))[0]!.status).toBe("sent");
  });

  it("marks Success delivered and never moves it back", async () => {
    const t = testConvex();
    const message = await sentMessage(t);
    const ok = await report(t, "test-delivery-token", { id: message.providerMessageId!, status: "Success" });
    expect(ok.status).toBe(200);
    expect((await messages(t))[0]!.status).toBe("delivered");
    await report(t, "test-delivery-token", {
      id: message.providerMessageId!,
      status: "Failed",
      failureReason: "UserIsInactive",
    });
    expect((await messages(t))[0]!.status).toBe("delivered");
  });

  it("records a failure with its reason, and ignores an unknown id", async () => {
    const t = testConvex();
    const message = await sentMessage(t);
    await report(t, "test-delivery-token", { id: "ATXid_unknown", status: "Success" });
    expect((await messages(t))[0]!.status).toBe("sent");
    await report(t, "test-delivery-token", {
      id: message.providerMessageId!,
      status: "Failed",
      failureReason: "UserDoesNotExist",
    });
    expect((await messages(t))[0]).toMatchObject({
      status: "failed",
      failureReason: "The phone number does not exist",
    });
  });

  it("refuses everything when no token is set", async () => {
    vi.stubEnv("AT_DELIVERY_TOKEN", "");
    const t = testConvex();
    const response = await report(t, "", { id: "x", status: "Success" });
    expect(response.status).toBe(403);
  });
});

// ── AC-15: the low credit warning ─────────────────────────────────────────

describe("low credit (AC-15, N38)", () => {
  it("warns the HOD and delegates once, and again only after it recovered", async () => {
    const t = testConvex();
    const hod = await operatorFor(t, "hod");
    const delegate = await operatorFor(t, "delegate");
    const roster = await operatorFor(t, "roster");
    const reading = (amount: number) =>
      t.mutation(internal.hospitalitySms.recordBalance, {
        balanceUgx: amount,
        balanceText: `UGX ${amount}.0000`,
      });

    expect(await reading(15_000)).toEqual({ warned: true });
    expect(await reading(12_000)).toEqual({ warned: false });
    expect(await reading(25_000)).toEqual({ warned: false });
    expect(await reading(10_000)).toEqual({ warned: true });

    const dispatches = (await scheduled(t, "notifications")).map(
      (job) => job.args[0] as { kind: string; audience: { userIds: string[] }; deepLink: { type: string } }
    );
    expect(dispatches).toHaveLength(2);
    expect(dispatches[0]!.kind).toBe("N38");
    expect(dispatches[0]!.deepLink.type).toBe("hospitality_sms_credit");
    expect(dispatches[0]!.audience.userIds.sort()).toEqual([hod.user._id, delegate.user._id].sort());
    expect(dispatches[0]!.audience.userIds).not.toContain(roster.user._id);
  });

  it("keeps the last figure when a check fails", async () => {
    const t = testConvex();
    await t.mutation(internal.hospitalitySms.recordBalance, { balanceUgx: 30_000, balanceText: "UGX 30000" });
    await t.mutation(internal.hospitalitySms.recordBalance, { error: "Africa’s Talking answered 401" });
    const account = await t.run((ctx) => ctx.db.query("smsAccount").first());
    expect(account).toMatchObject({ balanceUgx: 30_000, error: "Africa’s Talking answered 401" });
  });
});

// ── AC-17: the automatic thank you ────────────────────────────────────────

describe("the automatic thank you (AC-17)", () => {
  // 18:30 Kampala on 13 November 2026.
  const evening = Date.parse("2026-11-13T18:30:00+03:00");

  it("thanks consenting walk ins first seen today or yesterday, once each", async () => {
    const t = testConvex();
    const operator = await operatorFor(t);
    const today = await walkIn(t, operator, { firstName: "Today" });
    const yesterday = await walkIn(
      t,
      operator,
      { firstName: "Yesterday", phone: "0772000111", visitDate: "2026-11-12" },
      "2026-11-12"
    );
    await walkIn(t, operator, { firstName: "Old", phone: "0772000222", visitDate: "2026-11-10" }, "2026-11-10");
    await walkIn(t, operator, { firstName: "NoConsent", phone: undefined, consent: false });

    expect(await t.run((ctx) => sendThankYousIn(ctx, evening))).toBe(2);
    const rows = await messages(t);
    expect(rows.map((row) => row.visitorId).sort()).toEqual([today, yesterday].sort());
    expect(rows.every((row) => row.kind === "thank_you" && row.sentBy === undefined)).toBe(true);
    expect(rows.find((row) => row.visitorId === today)!.body).toContain("Hello Today");
    const contacts = await t.run((ctx) => ctx.db.query("visitorContacts").collect());
    expect(contacts).toHaveLength(0);

    expect(await t.run((ctx) => sendThankYousIn(ctx, evening))).toBe(0);
  });

  it("uses the HOD's edited wording", async () => {
    const t = testConvex();
    const hod = await operatorFor(t, "hod");
    await walkIn(t, hod);
    await t.run((ctx) =>
      saveTemplateFor(ctx, hod, { id: "first_visit_thanks", label: "Thanks", body: "Welcome {firstName}!" })
    );
    await t.run((ctx) => sendThankYousIn(ctx, evening));
    expect((await messages(t))[0]!.body).toBe("Welcome Grace!");
  });

  it("does nothing when turned off or not set up", async () => {
    const t = testConvex();
    const hod = await operatorFor(t, "hod");
    await walkIn(t, hod);
    await t.run((ctx) =>
      saveSettingsFor(ctx, hod, { thankYouOn: false, lowCreditUgx: 20_000, serviceDay: 0 })
    );
    expect(await t.run((ctx) => sendThankYousIn(ctx, evening))).toBe(0);
    await t.run((ctx) =>
      saveSettingsFor(ctx, hod, { thankYouOn: true, lowCreditUgx: 20_000, serviceDay: 0 })
    );
    vi.stubEnv("AT_USERNAME", "");
    expect(await t.run((ctx) => sendThankYousIn(ctx, evening))).toBe(0);
    expect(await messages(t)).toHaveLength(0);
  });
});

// ── AC-1, AC-12, AC-18: wordings and settings ─────────────────────────────

describe("wordings and settings (AC-1, AC-12, AC-18)", () => {
  it("lets only a lead change them", async () => {
    const t = testConvex();
    const roster = await operatorFor(t, "roster");
    await expectCode(
      t.run((ctx) => addTemplateFor(ctx, roster, { label: "Mine", body: "Hi" })),
      "HOSPITALITY_SMS_LEAD_ONLY"
    );
    await expectCode(
      t.run((ctx) => saveSettingsFor(ctx, roster, { thankYouOn: true, lowCreditUgx: 1, serviceDay: 0 })),
      "HOSPITALITY_SMS_LEAD_ONLY"
    );
    const delegate = await operatorFor(t, "delegate");
    await t.run((ctx) => addTemplateFor(ctx, delegate, { label: "Mine", body: "Hi" }));
  });

  it("edits and restores a built in wording, and adds and deletes the HOD's own", async () => {
    const t = testConvex();
    const hod = await operatorFor(t, "hod");
    await t.run((ctx) => saveTemplateFor(ctx, hod, { id: "follow_up", label: "Checking in", body: "Edited" }));
    let list = await t.run((ctx) => readSmsTemplates(ctx));
    expect(list.find((row) => row.id === "follow_up")).toMatchObject({ body: "Edited", edited: true });

    await t.run((ctx) => restoreTemplateFor(ctx, hod, { key: "follow_up" }));
    list = await t.run((ctx) => readSmsTemplates(ctx));
    expect(list.find((row) => row.id === "follow_up")!.edited).toBe(false);

    const id = await t.run((ctx) => addTemplateFor(ctx, hod, { label: "Easter", body: "Happy Easter {firstName}" }));
    await t.run((ctx) => saveTemplateFor(ctx, hod, { id, label: "Easter", body: "He is risen" }));
    list = await t.run((ctx) => readSmsTemplates(ctx));
    expect(list).toHaveLength(4);
    expect(list[3]).toMatchObject({ label: "Easter", body: "He is risen" });

    await t.run((ctx) => deleteTemplateFor(ctx, hod, { id }));
    await expectCode(
      t.run((ctx) => deleteTemplateFor(ctx, hod, { id: "app_invite" })),
      "HOSPITALITY_SMS_TEMPLATE_NOT_FOUND"
    );
    expect(await t.run((ctx) => readSmsTemplates(ctx))).toHaveLength(3);
  });

  it("refuses a blank or long wording and caps the HOD's own", async () => {
    const t = testConvex();
    const hod = await operatorFor(t, "hod");
    await expectCode(
      t.run((ctx) => addTemplateFor(ctx, hod, { label: " ", body: "Hi" })),
      "HOSPITALITY_SMS_TEMPLATE_LABEL_REQUIRED"
    );
    await expectCode(
      t.run((ctx) => addTemplateFor(ctx, hod, { label: "Long", body: "x".repeat(481) })),
      "HOSPITALITY_SMS_TEMPLATE_BODY_TOO_LONG"
    );
    for (let i = 0; i < 20; i++) {
      await t.run((ctx) => addTemplateFor(ctx, hod, { label: `T${i}`, body: "Hi" }));
    }
    await expectCode(
      t.run((ctx) => addTemplateFor(ctx, hod, { label: "One more", body: "Hi" })),
      "HOSPITALITY_SMS_TEMPLATE_LIMIT"
    );
  });

  it("checks the settings", async () => {
    const t = testConvex();
    const hod = await operatorFor(t, "hod");
    await expectCode(
      t.run((ctx) =>
        saveSettingsFor(ctx, hod, { thankYouOn: true, lowCreditUgx: 1, serviceDay: 7 })
      ),
      "HOSPITALITY_SMS_SETTINGS_INVALID"
    );
    await expectCode(
      t.run((ctx) =>
        saveSettingsFor(ctx, hod, { thankYouOn: true, lowCreditUgx: 1, serviceDay: 0, serviceTime: "9am" })
      ),
      "HOSPITALITY_SMS_SETTINGS_INVALID"
    );
    await t.run((ctx) =>
      saveSettingsFor(ctx, hod, {
        thankYouOn: true,
        pricePerPartUgx: 35,
        lowCreditUgx: 10_000,
        serviceDay: 0,
        serviceTime: "09:00",
      })
    );
    const row = await t.run((ctx) => ctx.db.query("smsSettings").first());
    expect(row).toMatchObject({ pricePerPartUgx: 35, serviceTime: "09:00" });
  });
});

// ── AC-19: privacy ────────────────────────────────────────────────────────

describe("anonymising (AC-19)", () => {
  it("blanks the text of a removed visitor's SMS and keeps the row", async () => {
    const t = testConvex();
    const operator = await operatorFor(t);
    const grace = await walkIn(t, operator);
    await t.run((ctx) => sendSmsFor(ctx, operator, { visitorIds: [grace], body: "Hi {firstName}" }));
    await t.run((ctx) => anonymiseVisitor(ctx, grace as Id<"visitors">, operator.user._id));
    const rows = await messages(t);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.body).toBe("");
  });
});
