import { describe, expect, it } from "vitest";
import type { Id } from "./_generated/dataModel";
import { testConvex } from "./test.setup";
import { departmentCapabilities } from "./lib/authz";
import {
  createCategoryOp,
  createMethodOp,
  reorderCategoriesOp,
  setCategoryActiveOp,
  setMethodActiveOp,
  setReferenceFormatOp,
  updateCategoryOp,
  updateMethodOp,
  activePastoralHodIds,
} from "./lib/giving";

/**
 * Giving's permission and data rules (spec 0028, AC-19, AC-21 to AC-24,
 * AC-26, AC-31).
 *
 * The harness cannot stand up Better Auth, so the public mutations can't be
 * called as a signed in person. Each mutation is a thin wrapper over an op in
 * `convex/lib/giving.ts` that takes the caller's id, and these tests drive the
 * ops directly as named people, inside a real transaction against the real
 * schema. What they don't cover (that each wrapper passes `requireUser`'s id)
 * is one line per mutation, for `/check verify` to confirm on the real app.
 */

type T = ReturnType<typeof testConvex>;

const MTN = {
  kind: "mtn" as const,
  dialPattern: "*165*3*{PAY_NUMBER}*{AMOUNT}#",
  payNumber: "774821",
  recipientName: "KINGDOM LIFE TABERNACLE",
};
const BANK = {
  kind: "bank" as const,
  bankName: "Absa",
  accountName: "Main account",
  accountNumber: "6001234567",
  branch: "Kampala Road",
};

async function setup(t: T) {
  return await t.run(async (ctx) => {
    const dept = async (name: string, order: number) => ctx.db.insert("departments", { name, order });
    const finance = await dept("Finance", 1);
    const pastoral = await dept("Pastoral", 2);
    const library = await dept("Library & Information", 3);

    const user = async (firstName: string) =>
      ctx.db.insert("users", {
        authId: `test:${crypto.randomUUID()}`,
        email: `${firstName.toLowerCase()}-${crypto.randomUUID()}@test.org`,
        firstName,
        lastName: "Tester",
        role: "member",
        profileCompleted: true,
      });
    const grant = async (
      userId: Id<"users">,
      roleType: "hod" | "department_admin" | "system_admin",
      departmentId?: Id<"departments">
    ) =>
      ctx.db.insert("roleAssignments", {
        userId,
        roleType,
        assignedBy: userId,
        status: "active",
        ...(departmentId ? { departmentId } : {}),
      });

    const hod = await user("Hod");
    await grant(hod, "hod", finance);
    const delegate = await user("Delegate");
    await grant(delegate, "department_admin", finance);
    const admin = await user("Admin");
    await grant(admin, "system_admin");
    const admin2 = await user("AdminTwo");
    await grant(admin2, "system_admin");
    const pastoralHod = await user("Pastor");
    await grant(pastoralHod, "hod", pastoral);
    const libraryHod = await user("Librarian");
    await grant(libraryHod, "hod", library);
    const rosterMember = await user("Roster");
    await ctx.db.insert("departmentMemberships", {
      userId: rosterMember,
      departmentId: finance,
      addedBy: hod,
      status: "active",
    });
    return { finance, pastoral, hod, delegate, admin, admin2, pastoralHod, libraryHod, rosterMember };
  });
}

async function changeCount(t: T) {
  return await t.run(async (ctx) => (await ctx.db.query("givingChanges").collect()).length);
}

async function scheduledDispatches(t: T) {
  return await t.run(async (ctx) =>
    (await ctx.db.system.query("_scheduled_functions").collect()).filter((f) =>
      f.name.includes("dispatch")
    )
  );
}

async function newMtn(t: T, hod: Id<"users">) {
  return await t.run(async (ctx) => createMethodOp(ctx, hod, { details: MTN, confirmNumber: "774821" }));
}

async function version(t: T, id: Id<"givingMethods">) {
  return await t.run(async (ctx) => (await ctx.db.get(id))!.version);
}

describe("viewGiving (AC-13)", () => {
  it("opens the pages inside Finance only", () => {
    expect(departmentCapabilities("hod", "Finance").viewGiving).toBe(true);
    expect(departmentCapabilities("delegate", "Finance").viewGiving).toBe(true);
    expect(departmentCapabilities("system_admin", "Finance").viewGiving).toBe(true);
    expect(departmentCapabilities("hod", "Pastoral").viewGiving).toBe(false);
    expect(departmentCapabilities("hod", "Library & Information").viewGiving).toBe(false);
  });
});

describe("the security model (AC-22)", () => {
  it("lets only the Finance HOD create a method", async () => {
    const t = testConvex();
    const p = await setup(t);
    for (const who of [p.delegate, p.admin, p.pastoralHod, p.libraryHod, p.rosterMember]) {
      await expect(
        t.run(async (ctx) => createMethodOp(ctx, who, { details: MTN, confirmNumber: "774821" }))
      ).rejects.toThrow();
    }
    expect(await changeCount(t)).toBe(0);
    await newMtn(t, p.hod);
    expect(await changeCount(t)).toBe(1);
  });

  it("refuses a delegate's method edit and writes nothing", async () => {
    const t = testConvex();
    const p = await setup(t);
    const id = await newMtn(t, p.hod);
    await expect(
      t.run(async (ctx) =>
        updateMethodOp(ctx, p.delegate, {
          methodId: id,
          expectedVersion: 1,
          details: { ...MTN, recipientName: "SOMEONE ELSE" },
        })
      )
    ).rejects.toThrow();
    expect(await changeCount(t)).toBe(1);
  });

  it("lets a System Admin switch a method off but never on", async () => {
    const t = testConvex();
    const p = await setup(t);
    const id = await newMtn(t, p.hod);
    await expect(
      t.run(async (ctx) => setMethodActiveOp(ctx, p.admin, { methodId: id, expectedVersion: 1, active: true }))
    ).rejects.toThrow();
    expect(await changeCount(t)).toBe(1);

    await t.run(async (ctx) => setMethodActiveOp(ctx, p.hod, { methodId: id, expectedVersion: 1, active: true }));
    await t.run(async (ctx) => setMethodActiveOp(ctx, p.admin, { methodId: id, expectedVersion: 2, active: false }));
    expect(await t.run(async (ctx) => (await ctx.db.get(id))!.active)).toBe(false);
  });

  it("lets a System Admin who is also a Finance delegate switch a method off, recorded as System Admin", async () => {
    const t = testConvex();
    const p = await setup(t);
    const id = await newMtn(t, p.hod);
    await t.run(async (ctx) => setMethodActiveOp(ctx, p.hod, { methodId: id, expectedVersion: 1, active: true }));
    await t.run(async (ctx) =>
      ctx.db.insert("roleAssignments", {
        userId: p.admin,
        roleType: "department_admin",
        departmentId: p.finance,
        assignedBy: p.hod,
        status: "active",
      })
    );
    await t.run(async (ctx) => setMethodActiveOp(ctx, p.admin, { methodId: id, expectedVersion: 2, active: false }));
    expect(await t.run(async (ctx) => (await ctx.db.get(id))!.active)).toBe(false);
    const latest = await t.run(async (ctx) =>
      ctx.db.query("givingChanges").withIndex("by_entityId_at", (q) => q.eq("entityId", id)).order("desc").first()
    );
    expect(latest?.actorRole).toBe("system_admin");
    // Still a delegate for categories, and still not allowed to switch on.
    await t.run(async (ctx) => createCategoryOp(ctx, p.admin, { name: "Tithe", referenceCode: "TITHE" }));
    await expect(
      t.run(async (ctx) => setMethodActiveOp(ctx, p.admin, { methodId: id, expectedVersion: 3, active: true }))
    ).rejects.toThrow();
  });

  it("refuses delegates on switches and the reference format", async () => {
    const t = testConvex();
    const p = await setup(t);
    const id = await newMtn(t, p.hod);
    await expect(
      t.run(async (ctx) => setMethodActiveOp(ctx, p.delegate, { methodId: id, expectedVersion: 1, active: true }))
    ).rejects.toThrow();
    await expect(
      t.run(async (ctx) => setReferenceFormatOp(ctx, p.delegate, { expectedVersion: 0, referenceFormat: "{CATEGORY}" }))
    ).rejects.toThrow();
    await expect(
      t.run(async (ctx) => setReferenceFormatOp(ctx, p.admin, { expectedVersion: 0, referenceFormat: "{CATEGORY}" }))
    ).rejects.toThrow();
  });

  it("lets the HOD and delegates manage categories, and nobody else", async () => {
    const t = testConvex();
    const p = await setup(t);
    for (const who of [p.admin, p.libraryHod, p.pastoralHod, p.rosterMember]) {
      await expect(
        t.run(async (ctx) => createCategoryOp(ctx, who, { name: "Tithe", referenceCode: "TITHE" }))
      ).rejects.toThrow();
    }
    expect(await changeCount(t)).toBe(0);
    await t.run(async (ctx) => createCategoryOp(ctx, p.delegate, { name: "Tithe", referenceCode: "tithe" }));
    await t.run(async (ctx) => createCategoryOp(ctx, p.hod, { name: "Seed", referenceCode: "SEED" }));
    expect(await changeCount(t)).toBe(2);
  });
});

describe("categories (AC-15)", () => {
  it("keeps codes unique across all and names unique among active, ignoring case", async () => {
    const t = testConvex();
    const p = await setup(t);
    const tithe = await t.run(async (ctx) => createCategoryOp(ctx, p.hod, { name: "Tithe", referenceCode: "TITHE" }));
    await expect(
      t.run(async (ctx) => createCategoryOp(ctx, p.hod, { name: "Other", referenceCode: "tithe" }))
    ).rejects.toThrow(/reference code/);
    await expect(
      t.run(async (ctx) => createCategoryOp(ctx, p.hod, { name: "TITHE", referenceCode: "TITHE2" }))
    ).rejects.toThrow(/already called/);

    const updatedAt = await t.run(async (ctx) => (await ctx.db.get(tithe))!.updatedAt);
    await t.run(async (ctx) => setCategoryActiveOp(ctx, p.hod, { categoryId: tithe, expectedUpdatedAt: updatedAt, active: false }));
    // Off, its name is free again; its code is not.
    await t.run(async (ctx) => createCategoryOp(ctx, p.hod, { name: "Tithe", referenceCode: "TITHE2" }));
  });

  it("rejects an edit that changes nothing, and a stale one", async () => {
    const t = testConvex();
    const p = await setup(t);
    const id = await t.run(async (ctx) => createCategoryOp(ctx, p.hod, { name: "Tithe", referenceCode: "TITHE" }));
    const updatedAt = await t.run(async (ctx) => (await ctx.db.get(id))!.updatedAt);
    await expect(
      t.run(async (ctx) => updateCategoryOp(ctx, p.hod, { categoryId: id, expectedUpdatedAt: updatedAt, name: " Tithe " }))
    ).rejects.toThrow(/Nothing changed/);
    await expect(
      t.run(async (ctx) => updateCategoryOp(ctx, p.hod, { categoryId: id, expectedUpdatedAt: updatedAt - 1, name: "Tithes" }))
    ).rejects.toThrow(/changed since you opened it/);
    expect(await changeCount(t)).toBe(1);
  });

  it("records a reorder as one row listing only the moves", async () => {
    const t = testConvex();
    const p = await setup(t);
    const a = await t.run(async (ctx) => createCategoryOp(ctx, p.hod, { name: "A", referenceCode: "AA" }));
    const b = await t.run(async (ctx) => createCategoryOp(ctx, p.hod, { name: "B", referenceCode: "BB" }));
    const c = await t.run(async (ctx) => createCategoryOp(ctx, p.hod, { name: "C", referenceCode: "CC" }));
    await t.run(async (ctx) => reorderCategoriesOp(ctx, p.delegate, { orderedIds: [c, a, b] }));
    const row = await t.run(async (ctx) =>
      ctx.db.query("givingChanges").withIndex("by_entityId_at", (q) => q.eq("entityId", "categories")).unique()
    );
    expect(row?.action).toBe("reordered");
    expect(row?.changes).toEqual([
      { field: "C", old: "3", new: "1" },
      { field: "A", old: "1", new: "2" },
      { field: "B", old: "2", new: "3" },
    ]);
    await expect(t.run(async (ctx) => reorderCategoriesOp(ctx, p.hod, { orderedIds: [c, a] }))).rejects.toThrow();
  });
});

describe("method safeguards (AC-19, AC-21, AC-23)", () => {
  it("rejects a create whose number was not retyped to match", async () => {
    const t = testConvex();
    const p = await setup(t);
    await expect(
      t.run(async (ctx) => createMethodOp(ctx, p.hod, { details: MTN, confirmNumber: "774822" }))
    ).rejects.toThrow(/again/);
    await t.run(async (ctx) => createMethodOp(ctx, p.hod, { details: MTN, confirmNumber: "77 48 21" }));
  });

  it("requires a retype when the pay number changes, and not otherwise", async () => {
    const t = testConvex();
    const p = await setup(t);
    const id = await newMtn(t, p.hod);
    await expect(
      t.run(async (ctx) =>
        updateMethodOp(ctx, p.hod, { methodId: id, expectedVersion: 1, details: { ...MTN, payNumber: "777730" } })
      )
    ).rejects.toThrow(/again/);
    await t.run(async (ctx) =>
      updateMethodOp(ctx, p.hod, { methodId: id, expectedVersion: 1, details: { ...MTN, recipientName: "KLT CHURCH" } })
    );
    await t.run(async (ctx) =>
      updateMethodOp(ctx, p.hod, {
        methodId: id,
        expectedVersion: 2,
        details: { ...MTN, recipientName: "KLT CHURCH", payNumber: "777730" },
        confirmNumber: "777730",
      })
    );
    expect(await version(t, id)).toBe(3);
  });

  it("rejects unchanged details, including a number differing only in spaces, with no row", async () => {
    const t = testConvex();
    const p = await setup(t);
    const id = await newMtn(t, p.hod);
    for (const details of [MTN, { ...MTN, payNumber: "77 48 21" }]) {
      await expect(
        t.run(async (ctx) => updateMethodOp(ctx, p.hod, { methodId: id, expectedVersion: 1, details }))
      ).rejects.toThrow(/Nothing changed/);
    }
    expect(await changeCount(t)).toBe(1);
  });

  it("rejects a stale save and a change of kind", async () => {
    const t = testConvex();
    const p = await setup(t);
    const id = await newMtn(t, p.hod);
    await t.run(async (ctx) =>
      updateMethodOp(ctx, p.hod, { methodId: id, expectedVersion: 1, details: { ...MTN, recipientName: "KLT" } })
    );
    await expect(
      t.run(async (ctx) =>
        updateMethodOp(ctx, p.hod, { methodId: id, expectedVersion: 1, details: { ...MTN, recipientName: "KLT 2" } })
      )
    ).rejects.toThrow(/changed since you opened it/);
    await expect(
      t.run(async (ctx) =>
        updateMethodOp(ctx, p.hod, { methodId: id, expectedVersion: 2, details: { ...MTN, kind: "airtel" } })
      )
    ).rejects.toThrow(/type can't be changed/);
  });

  it("allows one active method per network and names the active one", async () => {
    const t = testConvex();
    const p = await setup(t);
    const first = await newMtn(t, p.hod);
    const second = await t.run(async (ctx) =>
      createMethodOp(ctx, p.hod, { details: { ...MTN, payNumber: "998877" }, confirmNumber: "998877" })
    );
    const airtel = await t.run(async (ctx) =>
      createMethodOp(ctx, p.hod, { details: { ...MTN, kind: "airtel", payNumber: "112233" }, confirmNumber: "112233" })
    );
    await t.run(async (ctx) => setMethodActiveOp(ctx, p.hod, { methodId: first, expectedVersion: 1, active: true }));
    await expect(
      t.run(async (ctx) => setMethodActiveOp(ctx, p.hod, { methodId: second, expectedVersion: 1, active: true }))
    ).rejects.toThrow(/MTN already has an active method \(pay number ••4821/);
    await t.run(async (ctx) => setMethodActiveOp(ctx, p.hod, { methodId: airtel, expectedVersion: 1, active: true }));
  });

  it("allows several active banks", async () => {
    const t = testConvex();
    const p = await setup(t);
    const a = await t.run(async (ctx) => createMethodOp(ctx, p.hod, { details: BANK, confirmNumber: BANK.accountNumber }));
    const b = await t.run(async (ctx) =>
      createMethodOp(ctx, p.hod, { details: { ...BANK, accountNumber: "7001234567" }, confirmNumber: "7001234567" })
    );
    await t.run(async (ctx) => setMethodActiveOp(ctx, p.hod, { methodId: a, expectedVersion: 1, active: true }));
    await t.run(async (ctx) => setMethodActiveOp(ctx, p.hod, { methodId: b, expectedVersion: 1, active: true }));
  });
});

describe("history and alerts (AC-24, AC-26)", () => {
  it("writes one row and one activity entry per change, holding only the change id", async () => {
    const t = testConvex();
    const p = await setup(t);
    const id = await newMtn(t, p.hod);
    const { rows, logs } = await t.run(async (ctx) => ({
      rows: await ctx.db.query("givingChanges").collect(),
      logs: (await ctx.db.query("activityLogs").collect()).filter((l) => l.action.startsWith("giving.")),
    }));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      actorUserId: p.hod,
      actorRole: "hod",
      entityType: "method",
      entityId: id,
      entityLabel: "MTN",
      action: "created",
    });
    expect(rows[0].changes).toEqual([
      { field: "Dial pattern", new: MTN.dialPattern },
      { field: "Pay number", new: "774821" },
      { field: "Recipient name", new: MTN.recipientName },
    ]);
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ action: "giving.method.created", departmentId: p.finance });
    expect(logs[0].metadata).toEqual({ changeId: rows[0]._id });
  });

  it("alerts the Pastoral HOD and System Admins, minus the actor, on payment changes only", async () => {
    const t = testConvex();
    const p = await setup(t);
    const id = await newMtn(t, p.hod);
    let dispatches = await scheduledDispatches(t);
    expect(dispatches).toHaveLength(1);
    const args = dispatches[0].args[0] as { audience: { userIds: string[] }; kind: string; body: string };
    expect(args.kind).toBe("N42");
    expect(new Set(args.audience.userIds)).toEqual(new Set([p.pastoralHod, p.admin, p.admin2]));

    // A System Admin switching it off is not alerted about their own change.
    await t.run(async (ctx) => setMethodActiveOp(ctx, p.hod, { methodId: id, expectedVersion: 1, active: true }));
    await t.run(async (ctx) => setMethodActiveOp(ctx, p.admin, { methodId: id, expectedVersion: 2, active: false }));
    dispatches = await scheduledDispatches(t);
    const last = dispatches[dispatches.length - 1].args[0] as { audience: { userIds: string[] } };
    expect(new Set(last.audience.userIds)).toEqual(new Set([p.pastoralHod, p.admin2]));

    // A pay number change masks the numbers.
    await t.run(async (ctx) =>
      updateMethodOp(ctx, p.hod, {
        methodId: id,
        expectedVersion: 3,
        details: { ...MTN, payNumber: "777730" },
        confirmNumber: "777730",
      })
    );
    dispatches = await scheduledDispatches(t);
    const body = (dispatches[dispatches.length - 1].args[0] as { body: string }).body;
    expect(body).toContain("••4821 → ••7730");
    expect(body).not.toContain("774821");

    // A category change alerts nobody.
    const before = dispatches.length;
    await t.run(async (ctx) => createCategoryOp(ctx, p.hod, { name: "Tithe", referenceCode: "TITHE" }));
    expect(await scheduledDispatches(t)).toHaveLength(before);
  });

  it("schedules nothing and records notified false when nobody is left to tell", async () => {
    const t = testConvex();
    const p = await setup(t);
    await t.run(async (ctx) => {
      for (const row of await ctx.db.query("roleAssignments").collect()) {
        if (row.userId === p.pastoralHod || row.userId === p.admin2) {
          await ctx.db.patch(row._id, { status: "revoked" });
        }
      }
      // The only System Admin is also Finance's HOD here.
      await ctx.db.insert("roleAssignments", {
        userId: p.admin,
        roleType: "hod",
        departmentId: p.finance,
        assignedBy: p.admin,
        status: "active",
      });
    });
    await t.run(async (ctx) => createMethodOp(ctx, p.admin, { details: MTN, confirmNumber: "774821" }));
    expect(await scheduledDispatches(t)).toHaveLength(0);
    const row = await t.run(async (ctx) => ctx.db.query("givingChanges").first());
    expect(row?.notified).toBe(false);
  });

  it("alerts on the reference format", async () => {
    const t = testConvex();
    const p = await setup(t);
    const result = await t.run(async (ctx) =>
      setReferenceFormatOp(ctx, p.hod, { expectedVersion: 0, referenceFormat: "KLT {CATEGORY}" })
    );
    expect(result).toEqual({ notified: true });
    const row = await t.run(async (ctx) => ctx.db.query("givingChanges").first());
    expect(row).toMatchObject({ entityType: "settings", entityId: "settings", entityLabel: "Reference format", notified: true });
    expect(row?.changes).toEqual([{ field: "Reference format", old: "{CATEGORY}-{SURNAME}", new: "KLT {CATEGORY}" }]);
    await expect(
      t.run(async (ctx) => setReferenceFormatOp(ctx, p.hod, { expectedVersion: 0, referenceFormat: "{CATEGORY}" }))
    ).rejects.toThrow(/changed since you opened it/);
  });
});

describe("Pastoral HOD seat (AC-29)", () => {
  it("doesn't count a deleted account still holding the seat", async () => {
    const t = testConvex();
    const p = await setup(t);
    expect(await t.run(async (ctx) => activePastoralHodIds(ctx))).toEqual([p.pastoralHod]);
    await t.run(async (ctx) => ctx.db.patch(p.pastoralHod, { deletedAt: Date.now() }));
    expect(await t.run(async (ctx) => activePastoralHodIds(ctx))).toEqual([]);
  });
});

describe("data rules (AC-31)", () => {
  it("keeps the history when the actor's account is anonymised", async () => {
    const t = testConvex();
    const p = await setup(t);
    await newMtn(t, p.hod);
    await t.run(async (ctx) => {
      await ctx.db.patch(p.hod, { firstName: undefined, lastName: undefined, deletedAt: Date.now() });
    });
    const row = await t.run(async (ctx) => ctx.db.query("givingChanges").first());
    expect(row?.actorUserId).toBe(p.hod);
    expect(row?.actorRole).toBe("hod");
  });
});
