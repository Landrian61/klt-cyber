import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PushNotifications } from "@convex-dev/expo-push-notifications";
import { testConvex } from "./test.setup";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { authComponent } from "./auth";
import { sendPushOnly } from "./notifications";
import { backfillChannelsFor } from "./notificationChannelsMigration";

/**
 * Notification channels, mutes and the web bell (spec 0027).
 *
 * The caller is chosen by stubbing the Better Auth lookup, as
 * convex/radioInbox.test.ts does. Pushes are captured by spying on the push
 * component's batch send, so "who was pushed" is read directly rather than
 * inferred from rows (a mute never changes the row, invariant 2).
 */

const DAY = 24 * 60 * 60 * 1000;
const T0 = Date.UTC(2026, 11, 1, 9, 0, 0);

let currentAuthId: string | null = null;
let pushed: Id<"users">[][] = [];

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  currentAuthId = null;
  pushed = [];
  vi.spyOn(authComponent, "safeGetAuthUser").mockImplementation(
    async () => (currentAuthId ? ({ _id: currentAuthId } as never) : undefined) as never
  );
  vi.spyOn(PushNotifications.prototype, "sendPushNotificationBatch").mockImplementation(
    async (_ctx, args) => {
      pushed.push(args.notifications.map((n) => n.userId as Id<"users">));
      return [] as never;
    }
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

type T = ReturnType<typeof testConvex>;

async function createUser(t: T, firstName = "Test") {
  const authId = `test:${crypto.randomUUID()}`;
  const userId = await t.run(async (ctx) =>
    ctx.db.insert("users", {
      authId,
      email: `${authId}@test.org`,
      firstName,
      lastName: "User",
      role: "member",
      profileCompleted: true,
    })
  );
  return { userId, authId };
}

async function grantRole(
  t: T,
  userId: Id<"users">,
  roleType: "system_admin" | "hod",
  departmentId?: Id<"departments">
) {
  return await t.run((ctx) =>
    ctx.db.insert("roleAssignments", {
      userId,
      roleType,
      ...(departmentId ? { departmentId } : {}),
      assignedBy: userId,
      status: "active",
    })
  );
}

const as = (authId: string | null) => {
  currentAuthId = authId;
};

async function send(
  t: T,
  args: {
    kind?: Parameters<typeof backfillChannelsFor>[0]["kind"];
    userIds: Id<"users">[];
    deepLink?: { type: string; id: string };
    imageUrl?: string;
    channels?: Array<"push" | "inApp" | "bell">;
    title?: string;
  }
) {
  await t.mutation(internal.notifications.dispatch, {
    title: args.title ?? `Notice ${args.kind ?? "legacy"}`,
    body: "Body",
    audience: { type: "users", userIds: args.userIds },
    deepLink: args.deepLink ?? { type: "profile", id: "x" },
    ...(args.kind ? { kind: args.kind } : {}),
    ...(args.imageUrl ? { imageUrl: args.imageUrl } : {}),
    ...(args.channels ? { channels: args.channels } : {}),
  });
}

const rows = (t: T) => t.run((ctx) => ctx.db.query("notifications").collect());

describe("dispatch channels (AC-1, AC-2)", () => {
  it("stamps the catalogue's channels for the kind", async () => {
    const t = testConvex();
    const { userId } = await createUser(t);
    await send(t, { kind: "N04", userIds: [userId] });
    await send(t, { kind: "N21", userIds: [userId] });
    await send(t, { kind: "N13", userIds: [userId] });
    const byKind = Object.fromEntries((await rows(t)).map((r) => [r.kind, r.channels]));
    expect(byKind).toEqual({
      N04: ["push", "bell"],
      N21: ["push", "inApp"],
      N13: ["push", "inApp", "bell"],
    });
  });

  it("stores push and in app for a reminder queued with the old shape, and pushes it", async () => {
    const t = testConvex();
    const { userId } = await createUser(t);
    await send(t, { userIds: [userId] });
    const [row] = await rows(t);
    expect(row.channels).toEqual(["push", "inApp"]);
    expect(row.kind).toBeUndefined();
    expect(pushed).toEqual([[userId]]);
  });

  it("writes nothing and does not throw for an email or SMS only code", async () => {
    const t = testConvex();
    const { userId } = await createUser(t);
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await send(t, { kind: "N39", userIds: [userId] });
    expect(await rows(t)).toHaveLength(0);
    expect(pushed).toEqual([]);
    expect(error).toHaveBeenCalled();
  });

  it("honours a channels override (the N37 elder copy)", async () => {
    const t = testConvex();
    const { userId } = await createUser(t);
    await send(t, {
      kind: "N37",
      userIds: [userId],
      deepLink: { type: "clan_member", id: "c" },
      channels: ["push", "inApp", "bell"],
    });
    expect((await rows(t))[0].channels).toEqual(["push", "inApp", "bell"]);
  });

  it("stores the image value as given (AC-17)", async () => {
    const t = testConvex();
    const { userId } = await createUser(t);
    await send(t, { kind: "N21", userIds: [userId], imageUrl: "https://example.org/a.jpg" });
    expect((await rows(t))[0].imageUrl).toBe("https://example.org/a.jpg");
  });

  it("does not push a code without the push channel", async () => {
    const t = testConvex();
    const { userId } = await createUser(t);
    await send(t, { kind: "N21", userIds: [userId], channels: ["bell"] });
    expect(pushed).toEqual([]);
  });
});

describe("mutes (AC-4, AC-5, AC-7, AC-8)", () => {
  it("drops a muted user from the push only, keeping the row and the count", async () => {
    const t = testConvex();
    const muted = await createUser(t, "Muted");
    const other = await createUser(t, "Other");
    as(muted.authId);
    await t.mutation(api.notificationPreferences.setCategoryMuted, {
      category: "announcements",
      muted: true,
    });

    await send(t, { kind: "N21", userIds: [muted.userId, other.userId] });
    expect(pushed).toEqual([[other.userId]]);
    const [row] = await rows(t);
    expect(row.recipientCount).toBe(2);

    const list = await t.query(api.notifications.listMyNotifications, {});
    expect(list?.map((n) => n.kind)).toEqual(["N21"]);
    expect(list?.[0].read).toBe(false);
    expect(await t.query(api.notifications.getMyUnreadNotificationCount, {})).toBe(1);
  });

  it("never mutes a code the SRS keeps always on", async () => {
    const t = testConvex();
    const user = await createUser(t);
    as(user.authId);
    for (const category of [
      "church_events",
      "announcements",
      "reminders",
      "radio_live",
      "group_messages",
      "mentorship",
      "prayer",
    ] as const) {
      await t.mutation(api.notificationPreferences.setCategoryMuted, { category, muted: true });
    }
    await send(t, { kind: "N05", userIds: [user.userId] });
    expect(pushed).toEqual([[user.userId]]);
  });

  it("rejects any category outside the seven", async () => {
    const t = testConvex();
    const user = await createUser(t);
    as(user.authId);
    await expect(
      t.mutation(api.notificationPreferences.setCategoryMuted, {
        category: "portal_work" as never,
        muted: true,
      })
    ).rejects.toThrow();
  });

  it("keeps one deduplicated row and deletes it when the last mute is lifted", async () => {
    const t = testConvex();
    const user = await createUser(t);
    as(user.authId);
    const set = (category: "prayer" | "reminders", muted: boolean) =>
      t.mutation(api.notificationPreferences.setCategoryMuted, { category, muted });

    expect(await t.query(api.notificationPreferences.getMine, {})).toEqual({ mutedCategories: [] });
    await set("prayer", true);
    await set("prayer", true);
    await set("reminders", true);
    expect(await t.query(api.notificationPreferences.getMine, {})).toEqual({
      mutedCategories: ["reminders", "prayer"],
    });
    await set("prayer", false);
    await set("reminders", false);
    const all = await t.run((ctx) => ctx.db.query("notificationPreferences").collect());
    expect(all).toHaveLength(0);
  });

  it("returns null to a signed out caller", async () => {
    const t = testConvex();
    expect(await t.query(api.notificationPreferences.getMine, {})).toBeNull();
  });

  it("stops the radio live push for a user who muted it, leaving others", async () => {
    const t = testConvex();
    const muted = await createUser(t);
    const other = await createUser(t);
    as(muted.authId);
    await t.mutation(api.notificationPreferences.setCategoryMuted, {
      category: "radio_live",
      muted: true,
    });
    await t.run((ctx) =>
      sendPushOnly(
        ctx,
        [muted.userId, other.userId],
        { title: "Live", body: "Now", deepLink: { type: "radio_broadcast", id: "b" } },
        "radio_live"
      )
    );
    expect(pushed).toEqual([[other.userId]]);
  });
});

describe("surfaces (AC-3, AC-10 to AC-16, AC-21)", () => {
  async function portalUser(t: T) {
    const user = await createUser(t, "Hod");
    const dept = await t.run((ctx) => ctx.db.insert("departments", { name: "Media", order: 1 }));
    await grantRole(t, user.userId, "hod", dept);
    return { ...user, dept };
  }

  it("keeps portal work out of the phone centre and in the bell", async () => {
    const t = testConvex();
    const hod = await portalUser(t);
    await send(t, {
      kind: "N10",
      userIds: [hod.userId],
      deepLink: { type: "department_claim", id: hod.dept },
    });
    await send(t, { kind: "N21", userIds: [hod.userId] });
    as(hod.authId);

    const phone = await t.query(api.notifications.listMyNotifications, {});
    expect(phone?.map((n) => n.kind)).toEqual(["N21"]);

    const bell = await t.query(api.notifications.listMyBellNotifications, {});
    expect(bell?.items.map((n) => n.kind)).toEqual(["N10"]);
    expect(bell?.items[0].target).toEqual({
      type: "department",
      departmentName: "Media",
      page: "roster",
    });
    expect(await t.query(api.notifications.getMyBellUnreadCount, {})).toBe(1);
  });

  it("treats a row with no channels as push and in app, never the bell", async () => {
    const t = testConvex();
    const hod = await portalUser(t);
    await t.run((ctx) =>
      ctx.db.insert("notifications", {
        title: "Old",
        body: "Old",
        audience: { type: "all" },
        deepLink: { type: "profile_review", id: "p" },
      })
    );
    as(hod.authId);
    expect((await t.query(api.notifications.listMyNotifications, {}))?.length).toBe(1);
    expect((await t.query(api.notifications.listMyBellNotifications, {}))?.items).toEqual([]);
  });

  it("marks all read on one surface without touching the other", async () => {
    const t = testConvex();
    const hod = await portalUser(t);
    await send(t, {
      kind: "N10",
      userIds: [hod.userId],
      deepLink: { type: "department_claim", id: hod.dept },
    });
    await send(t, { kind: "N21", userIds: [hod.userId] });
    as(hod.authId);

    await t.mutation(api.notifications.markAllBellNotificationsRead, {});
    expect(await t.query(api.notifications.getMyBellUnreadCount, {})).toBe(0);
    expect(await t.query(api.notifications.getMyUnreadNotificationCount, {})).toBe(1);

    await send(t, {
      kind: "N10",
      userIds: [hod.userId],
      deepLink: { type: "department_claim", id: hod.dept },
    });
    await t.mutation(api.notifications.markAllNotificationsRead, {});
    expect(await t.query(api.notifications.getMyUnreadNotificationCount, {})).toBe(0);
    expect(await t.query(api.notifications.getMyBellUnreadCount, {})).toBe(1);
  });

  it("shares read and dismissed state across surfaces", async () => {
    const t = testConvex();
    const hod = await portalUser(t);
    await send(t, { kind: "N13", userIds: [hod.userId] });
    await send(t, { kind: "N22", userIds: [hod.userId] });
    as(hod.authId);
    const bell = await t.query(api.notifications.listMyBellNotifications, {});
    const n13 = bell!.items.find((n) => n.kind === "N13")!;
    const n22 = bell!.items.find((n) => n.kind === "N22")!;

    await t.mutation(api.notifications.markNotificationRead, { notificationId: n13._id });
    const phone = await t.query(api.notifications.listMyNotifications, {});
    expect(phone?.find((n) => n._id === n13._id)?.read).toBe(true);

    await t.mutation(api.notifications.dismissNotification, { notificationId: n22._id });
    const after = await t.query(api.notifications.listMyBellNotifications, {});
    expect(after?.items.map((n) => n.kind)).toEqual(["N13"]);
  });

  it("gives the bell nothing without portal access, and null signed out", async () => {
    const t = testConvex();
    const visitor = await createUser(t);
    await send(t, { kind: "N13", userIds: [visitor.userId] });
    expect(await t.query(api.notifications.listMyBellNotifications, {})).toBeNull();
    expect(await t.query(api.notifications.getMyBellUnreadCount, {})).toBe(0);

    await t.run(async (ctx) => {
      const profile = await ctx.db.insert("memberProfiles", {
        userId: visitor.userId,
        firstName: "V",
        lastName: "V",
        sex: "male",
        maritalStatus: "single",
        mentorshipStatus: "not_enrolled",
        profileStatus: "pending_verification",
        createdAt: T0,
        updatedAt: T0,
      });
      return profile;
    });
    as(visitor.authId);
    expect(await t.query(api.notifications.listMyBellNotifications, {})).toEqual({
      items: [],
      hasMore: false,
    });
    expect(await t.query(api.notifications.getMyBellUnreadCount, {})).toBe(0);
  });

  it("drops rows older than 90 days from both lists and counts", async () => {
    const t = testConvex();
    const hod = await portalUser(t);
    await send(t, { kind: "N13", userIds: [hod.userId] });
    vi.setSystemTime(T0 + 91 * DAY);
    await send(t, { kind: "N21", userIds: [hod.userId] });
    as(hod.authId);
    expect((await t.query(api.notifications.listMyNotifications, {}))?.map((n) => n.kind)).toEqual([
      "N21",
    ]);
    expect((await t.query(api.notifications.listMyBellNotifications, {}))?.items).toEqual([]);
    expect(await t.query(api.notifications.getMyBellUnreadCount, {})).toBe(0);
  });

  it("lists the newest 30 and says there are more, while the count covers them all", async () => {
    const t = testConvex();
    const hod = await portalUser(t);
    for (let i = 0; i < 32; i++) {
      vi.setSystemTime(T0 + i * 1000);
      await send(t, { kind: "N13", userIds: [hod.userId], title: `n${i}` });
    }
    as(hod.authId);
    const bell = await t.query(api.notifications.listMyBellNotifications, {});
    expect(bell?.items).toHaveLength(30);
    expect(bell?.hasMore).toBe(true);
    expect(bell?.items[0].title).toBe("n31");
    expect(await t.query(api.notifications.getMyBellUnreadCount, {})).toBe(32);
  });

  it("resolves bell destinations from the deep link", async () => {
    const t = testConvex();
    const hod = await portalUser(t);
    const admin = await grantRole(t, hod.userId, "system_admin");
    const links = [
      { type: "profile_review", id: "p1" },
      { type: "hod_notice", id: "n1" },
      { type: "library_low_stock", id: "i1" },
      { type: "radio_inbox", id: "b1" },
      { type: "costService", id: "s1" },
      { type: "role_assignment", id: admin },
      { type: "clan_member", id: "c1" },
    ];
    for (const [i, deepLink] of links.entries()) {
      vi.setSystemTime(T0 + i * 1000);
      await send(t, { kind: "N13", userIds: [hod.userId], deepLink });
    }
    as(hod.authId);
    const bell = await t.query(api.notifications.listMyBellNotifications, {});
    expect(bell?.items.map((n) => n.target).reverse()).toEqual([
      { type: "profile_review", id: "p1" },
      { type: "department", departmentName: "Media", page: "messages" },
      { type: "department", departmentName: "Library & Information", page: "stock" },
      { type: "radio_inbox" },
      { type: "costs" },
      { type: "system_admin" },
      null,
    ]);
  });
});

describe("backfill batching", () => {
  it("works through more rows than one batch by scheduling itself", async () => {
    const t = testConvex();
    await t.run(async (ctx) => {
      for (let i = 0; i < 450; i++) {
        await ctx.db.insert("notifications", {
          title: `n${i}`,
          body: "",
          audience: { type: "all" },
          deepLink: { type: "hod_notice", id: "" },
        });
      }
    });
    expect(await t.mutation(internal.notificationChannelsMigration.backfillChannels, {})).toEqual({ updated: 200, more: true });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await t.query(internal.notificationChannelsMigration.verify, {})).toEqual({ missing: 0 });
  });
});

describe("account deletion (AC-22)", () => {
  it("deletes the leaving user's preferences row and nobody else's", async () => {
    const t = testConvex();
    const leaving = await createUser(t);
    const staying = await createUser(t);
    for (const user of [leaving, staying]) {
      as(user.authId);
      await t.mutation(api.notificationPreferences.setCategoryMuted, {
        category: "prayer",
        muted: true,
      });
    }
    // The audit scrub is passed as finished, as convex/radioCore.test.ts does,
    // so this exercises only the per user deletion page.
    await t.mutation(internal.accountDeletion.continueCleanup, {
      userId: leaving.userId,
      scrub: { actorCursor: null, targetCursor: null, actorDone: true, targetDone: true },
    });
    const left = await t.run((ctx) => ctx.db.query("notificationPreferences").collect());
    expect(left.map((r) => r.userId)).toEqual([staying.userId]);
  });
});

describe("backfill (AC-18)", () => {
  it("maps old rows by kind, then by deep link, then to push and in app", () => {
    expect(backfillChannelsFor({ kind: "N04", deepLink: { type: "profile_review", id: "" } })).toEqual(["push", "bell"]);
    expect(backfillChannelsFor({ kind: "N37", deepLink: { type: "clan_member", id: "" } })).toEqual(["push", "inApp", "bell"]);
    expect(backfillChannelsFor({ kind: "N37", deepLink: { type: "profile", id: "" } })).toEqual(["push", "inApp"]);
    expect(backfillChannelsFor({ deepLink: { type: "hod_notice", id: "" } })).toEqual(["push", "bell"]);
    expect(backfillChannelsFor({ deepLink: { type: "clan_member", id: "" } })).toEqual(["push", "inApp", "bell"]);
    expect(backfillChannelsFor({ deepLink: { type: "role_assignment", id: "" } })).toEqual(["push", "inApp"]);
    expect(backfillChannelsFor({ deepLink: { type: "whatever", id: "" } })).toEqual(["push", "inApp"]);
  });

  it("is idempotent and leaves nothing missing", async () => {
    const t = testConvex();
    await t.run(async (ctx) => {
      for (const type of ["profile_review", "announcement", "clan_member"]) {
        await ctx.db.insert("notifications", {
          title: type,
          body: "",
          audience: { type: "all" },
          deepLink: { type, id: "" },
        });
      }
    });
    expect(await t.query(internal.notificationChannelsMigration.verify, {})).toEqual({ missing: 3 });
    expect(await t.mutation(internal.notificationChannelsMigration.backfillChannels, {})).toEqual({ updated: 3, more: false });
    expect(await t.mutation(internal.notificationChannelsMigration.backfillChannels, {})).toEqual({ updated: 0, more: false });
    expect(await t.query(internal.notificationChannelsMigration.verify, {})).toEqual({ missing: 0 });
  });
});
