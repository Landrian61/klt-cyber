import { v, type ObjectType } from "convex/values";
import { paginationOptsValidator } from "convex/server";
import {
  action,
  internalAction,
  internalMutation,
  internalQuery,
  mutation,
  query,
  type ActionCtx,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import {
  HOSPITALITY_MESSAGE_TEMPLATES,
  REMOVED_VISITOR_LABEL,
  SMS_DEFAULT_LOW_CREDIT_UGX,
  SMS_DEFAULT_SERVICE_DAY,
  SMS_HISTORY_PAGE_SIZE,
  SMS_LOW_CREDIT_MAX_UGX,
  SMS_MAX_CUSTOM_TEMPLATES,
  SMS_MAX_PARTS,
  SMS_MAX_RECIPIENTS,
  SMS_NOT_SENT_REASONS,
  SMS_PRICE_PER_PART_MAX_UGX,
  SMS_TEMPLATE_BODY_MAX,
  SMS_TEMPLATE_LABEL_MAX,
  SMS_VISITOR_HISTORY_LIMIT,
  describeNextService,
  estimateSmsCost,
  fillSmsFor,
  isBuiltInTemplateId,
  isFinalSmsStatus,
  isValidServiceTime,
  lowCreditAction,
  mergeSmsTemplates,
  parseAtDeliveryReport,
  thankYouVisitDays,
  usesPlaceholder,
  visitorDisplayName,
  type SmsStatus,
  type SmsTemplateView,
} from "@klt-cyber/shared";
import { logActivity } from "./lib/authz";
import { notificationCommon } from "./lib/reminders";
import {
  getHospitalityDepartmentId,
  hasLiveConsent,
  hospitalityOperatorOrNull,
  isHospitalityLead,
  refuse,
  requireHospitalityOperator,
  staffName,
  type HospitalityOperator,
} from "./lib/hospitality";
import {
  appDownloadUrl,
  fetchSmsBalance,
  sendOneSms,
  smsConfigured,
} from "./lib/africasTalking";
import { vHospitalityTemplateKey, vSmsStatus } from "./lib/hospitalityValidators";

// Hospitality SMS (spec 0033). The church's own SMS to visitors through
// Africa's Talking: sending from the Visitors list, the HOD's wordings, the
// delivery status, the credit and the automatic thank you.
//
// As in `hospitality.ts`, every mutation's body is an exported `...For`
// function that runs after the authority check, so the tests can drive it
// without standing up Better Auth.

type Operator = Pick<HospitalityOperator, "user" | "departmentId" | "role">;

// -- Shared reads ------------------------------------------------------------

/** Whether a visitor can receive a church SMS right now (AC-3). */
export function canReceiveSms(visitor: Doc<"visitors"> | null): visitor is Doc<"visitors"> & {
  phone: string;
} {
  return (
    visitor !== null &&
    visitor.listStatus === "active" &&
    hasLiveConsent(visitor) &&
    typeof visitor.phone === "string" &&
    visitor.phone.length > 0
  );
}

export interface SmsSettingsView {
  thankYouOn: boolean;
  pricePerPartUgx?: number;
  lowCreditUgx: number;
  serviceDay: number;
  serviceTime?: string;
}

/** The settings, with the defaults while nobody has saved any (AC-18). */
export async function readSmsSettings(ctx: QueryCtx | MutationCtx): Promise<SmsSettingsView> {
  const row = await ctx.db.query("smsSettings").first();
  return {
    thankYouOn: row?.thankYouOn ?? true,
    pricePerPartUgx: row?.pricePerPartUgx,
    lowCreditUgx: row?.lowCreditUgx ?? SMS_DEFAULT_LOW_CREDIT_UGX,
    serviceDay: row?.serviceDay ?? SMS_DEFAULT_SERVICE_DAY,
    serviceTime: row?.serviceTime,
  };
}

/** Every wording, built in ones first (AC-12). */
export async function readSmsTemplates(ctx: QueryCtx | MutationCtx): Promise<SmsTemplateView[]> {
  const rows = await ctx.db.query("smsTemplates").collect();
  return mergeSmsTemplates(
    rows.map((row) => ({ _id: row._id, systemKey: row.systemKey, label: row.label, body: row.body }))
  );
}

/** The thank you wording, as the HOD last left it (AC-17). */
async function thankYouBody(ctx: MutationCtx): Promise<string> {
  const edit = await ctx.db
    .query("smsTemplates")
    .withIndex("by_systemKey", (q) => q.eq("systemKey", "first_visit_thanks"))
    .first();
  return edit?.body ?? HOSPITALITY_MESSAGE_TEMPLATES.first_visit_thanks.body;
}

function requireLead(operator: Operator): void {
  if (!isHospitalityLead(operator.role)) refuse("HOSPITALITY_SMS_LEAD_ONLY");
}

// -- Status and settings (AC-15, AC-16, AC-18) -------------------------------

export const getStatus = query({
  args: {},
  handler: async (ctx) => {
    const operator = await hospitalityOperatorOrNull(ctx);
    if (!operator) return null;
    const settings = await readSmsSettings(ctx);
    const account = await ctx.db.query("smsAccount").first();
    const balanceUgx = account?.balanceUgx;
    return {
      configured: smsConfigured(),
      appLinkSet: appDownloadUrl() !== undefined,
      isLead: isHospitalityLead(operator.role),
      settings,
      credit: account
        ? {
            balanceUgx,
            balanceText: account.balanceText,
            checkedAt: account.checkedAt,
            error: account.error,
            low: balanceUgx !== undefined && balanceUgx < settings.lowCreditUgx,
          }
        : null,
    };
  },
});

const saveSettingsArgs = {
  thankYouOn: v.boolean(),
  pricePerPartUgx: v.optional(v.number()),
  lowCreditUgx: v.number(),
  serviceDay: v.number(),
  serviceTime: v.optional(v.string()),
};

export const saveSettings = mutation({
  args: saveSettingsArgs,
  handler: async (ctx, args) => {
    const operator = await requireHospitalityOperator(ctx);
    return await saveSettingsFor(ctx, operator, args);
  },
});

/** The body of {@link saveSettings}, after the authority check. */
export async function saveSettingsFor(
  ctx: MutationCtx,
  operator: Operator,
  args: ObjectType<typeof saveSettingsArgs>
): Promise<void> {
  requireLead(operator);
  const wholeIn = (value: number, max: number) =>
    Number.isInteger(value) && value >= 0 && value <= max;
  const time = args.serviceTime?.trim() || undefined;
  if (
    (args.pricePerPartUgx !== undefined && !wholeIn(args.pricePerPartUgx, SMS_PRICE_PER_PART_MAX_UGX)) ||
    !wholeIn(args.lowCreditUgx, SMS_LOW_CREDIT_MAX_UGX) ||
    !Number.isInteger(args.serviceDay) ||
    args.serviceDay < 0 ||
    args.serviceDay > 6 ||
    (time !== undefined && !isValidServiceTime(time))
  ) {
    refuse("HOSPITALITY_SMS_SETTINGS_INVALID");
  }
  const values = {
    thankYouOn: args.thankYouOn,
    pricePerPartUgx: args.pricePerPartUgx,
    lowCreditUgx: args.lowCreditUgx,
    serviceDay: args.serviceDay,
    serviceTime: time,
    updatedBy: operator.user._id,
    updatedAt: Date.now(),
  };
  const existing = await ctx.db.query("smsSettings").first();
  if (existing) await ctx.db.replace(existing._id, values);
  else await ctx.db.insert("smsSettings", values);

  // A new level may change whether the last reading counts as low.
  const account = await ctx.db.query("smsAccount").first();
  if (account?.lowWarnedAt !== undefined && account.balanceUgx !== undefined) {
    if (account.balanceUgx >= args.lowCreditUgx) {
      await ctx.db.patch(account._id, { lowWarnedAt: undefined });
    }
  }
  await logActivity(ctx, {
    actorUserId: operator.user._id,
    action: "hospitality.sms_settings_saved",
    targetType: "smsSettings",
    departmentId: operator.departmentId,
  });
}

// -- Wordings (AC-12) ------------------------------------------------------------

export const listTemplates = query({
  args: {},
  handler: async (ctx) => {
    const operator = await hospitalityOperatorOrNull(ctx);
    if (!operator) return null;
    return await readSmsTemplates(ctx);
  },
});

function cleanTemplate(label: string, body: string): { label: string; body: string } {
  const cleanLabel = label.trim();
  const cleanBody = body.trim();
  if (!cleanLabel) refuse("HOSPITALITY_SMS_TEMPLATE_LABEL_REQUIRED");
  if (cleanLabel.length > SMS_TEMPLATE_LABEL_MAX) refuse("HOSPITALITY_SMS_TEMPLATE_LABEL_TOO_LONG");
  if (!cleanBody) refuse("HOSPITALITY_SMS_TEMPLATE_BODY_REQUIRED");
  if (cleanBody.length > SMS_TEMPLATE_BODY_MAX) refuse("HOSPITALITY_SMS_TEMPLATE_BODY_TOO_LONG");
  return { label: cleanLabel, body: cleanBody };
}

const saveTemplateArgs = { id: v.string(), label: v.string(), body: v.string() };

export const saveTemplate = mutation({
  args: saveTemplateArgs,
  handler: async (ctx, args) => {
    const operator = await requireHospitalityOperator(ctx);
    return await saveTemplateFor(ctx, operator, args);
  },
});

/**
 * Save a wording (AC-12). A built in key stores (or updates) its edit row;
 * any other id must be one of the HOD's own rows.
 */
export async function saveTemplateFor(
  ctx: MutationCtx,
  operator: Operator,
  args: ObjectType<typeof saveTemplateArgs>
): Promise<void> {
  requireLead(operator);
  const { label, body } = cleanTemplate(args.label, args.body);
  const now = Date.now();
  const builtInKey = isBuiltInTemplateId(args.id) ? args.id : null;
  if (builtInKey) {
    const edit = await ctx.db
      .query("smsTemplates")
      .withIndex("by_systemKey", (q) => q.eq("systemKey", builtInKey))
      .first();
    if (edit) await ctx.db.patch(edit._id, { label, body, updatedBy: operator.user._id, updatedAt: now });
    else
      await ctx.db.insert("smsTemplates", {
        systemKey: builtInKey,
        label,
        body,
        updatedBy: operator.user._id,
        updatedAt: now,
      });
  } else {
    const id = ctx.db.normalizeId("smsTemplates", args.id);
    const row = id ? await ctx.db.get(id) : null;
    if (!row || row.systemKey !== undefined) refuse("HOSPITALITY_SMS_TEMPLATE_NOT_FOUND");
    await ctx.db.patch(row._id, { label, body, updatedBy: operator.user._id, updatedAt: now });
  }
  await logActivity(ctx, {
    actorUserId: operator.user._id,
    action: "hospitality.sms_template_saved",
    targetType: "smsTemplate",
    targetId: args.id,
    departmentId: operator.departmentId,
  });
}

const restoreTemplateArgs = { key: vHospitalityTemplateKey };

export const restoreTemplate = mutation({
  args: restoreTemplateArgs,
  handler: async (ctx, args) => {
    const operator = await requireHospitalityOperator(ctx);
    return await restoreTemplateFor(ctx, operator, args);
  },
});

/** Put a built in wording back as it shipped (AC-12). */
export async function restoreTemplateFor(
  ctx: MutationCtx,
  operator: Operator,
  args: ObjectType<typeof restoreTemplateArgs>
): Promise<void> {
  requireLead(operator);
  const edits = await ctx.db
    .query("smsTemplates")
    .withIndex("by_systemKey", (q) => q.eq("systemKey", args.key))
    .collect();
  for (const edit of edits) await ctx.db.delete(edit._id);
  await logActivity(ctx, {
    actorUserId: operator.user._id,
    action: "hospitality.sms_template_restored",
    targetType: "smsTemplate",
    targetId: args.key,
    departmentId: operator.departmentId,
  });
}

const addTemplateArgs = { label: v.string(), body: v.string() };

export const addTemplate = mutation({
  args: addTemplateArgs,
  handler: async (ctx, args) => {
    const operator = await requireHospitalityOperator(ctx);
    return await addTemplateFor(ctx, operator, args);
  },
});

/** Add a wording of the HOD's own (AC-12). */
export async function addTemplateFor(
  ctx: MutationCtx,
  operator: Operator,
  args: ObjectType<typeof addTemplateArgs>
): Promise<Id<"smsTemplates">> {
  requireLead(operator);
  const { label, body } = cleanTemplate(args.label, args.body);
  const custom = (await ctx.db.query("smsTemplates").collect()).filter(
    (row) => row.systemKey === undefined
  );
  if (custom.length >= SMS_MAX_CUSTOM_TEMPLATES) refuse("HOSPITALITY_SMS_TEMPLATE_LIMIT");
  const id = await ctx.db.insert("smsTemplates", {
    label,
    body,
    updatedBy: operator.user._id,
    updatedAt: Date.now(),
  });
  await logActivity(ctx, {
    actorUserId: operator.user._id,
    action: "hospitality.sms_template_added",
    targetType: "smsTemplate",
    targetId: id,
    departmentId: operator.departmentId,
  });
  return id;
}

const deleteTemplateArgs = { id: v.string() };

export const deleteTemplate = mutation({
  args: deleteTemplateArgs,
  handler: async (ctx, args) => {
    const operator = await requireHospitalityOperator(ctx);
    return await deleteTemplateFor(ctx, operator, args);
  },
});

/** Delete one of the HOD's own wordings; built in ones cannot go (AC-12). */
export async function deleteTemplateFor(
  ctx: MutationCtx,
  operator: Operator,
  args: ObjectType<typeof deleteTemplateArgs>
): Promise<void> {
  requireLead(operator);
  const id = ctx.db.normalizeId("smsTemplates", args.id);
  const row = id ? await ctx.db.get(id) : null;
  if (!row || row.systemKey !== undefined) refuse("HOSPITALITY_SMS_TEMPLATE_NOT_FOUND");
  await ctx.db.delete(row._id);
  await logActivity(ctx, {
    actorUserId: operator.user._id,
    action: "hospitality.sms_template_deleted",
    targetType: "smsTemplate",
    targetId: row._id,
    departmentId: operator.departmentId,
  });
}

// -- Preview and send (AC-3 to AC-8) -------------------------------------------

interface Prepared {
  visitorId: Id<"visitors">;
  text: string;
  parts: number;
  unicode: boolean;
}

/**
 * Fill the text for each visitor who can receive it. Shared by the preview
 * and the send, so the confirm step shows exactly what the send writes.
 */
async function prepareMessages(
  ctx: QueryCtx | MutationCtx,
  visitorIds: readonly Id<"visitors">[],
  body: string
): Promise<{ ready: Prepared[]; cannotReceive: number; tooLong: number }> {
  const settings = await readSmsSettings(ctx);
  const shared = {
    nextService: describeNextService(Date.now(), settings.serviceDay, settings.serviceTime),
    appLink: appDownloadUrl(),
  };
  const ready: Prepared[] = [];
  let cannotReceive = 0;
  let tooLong = 0;
  for (const visitorId of visitorIds) {
    const visitor = await ctx.db.get(visitorId);
    if (!canReceiveSms(visitor)) {
      cannotReceive += 1;
      continue;
    }
    const filled = fillSmsFor(
      body,
      { firstName: visitor.firstName, visitDate: visitor.lastVisitDate },
      shared
    );
    if (filled.parts < 1 || filled.parts > SMS_MAX_PARTS) tooLong += 1;
    ready.push({ visitorId, text: filled.text, parts: filled.parts, unicode: filled.unicode });
  }
  return { ready, cannotReceive, tooLong };
}

export const previewSend = query({
  args: { visitorIds: v.array(v.id("visitors")), body: v.string() },
  handler: async (ctx, args) => {
    const operator = await hospitalityOperatorOrNull(ctx);
    if (!operator) return null;
    const visitorIds = [...new Set(args.visitorIds)].slice(0, SMS_MAX_RECIPIENTS);
    const body = args.body.trim();
    const { ready, cannotReceive, tooLong } = await prepareMessages(ctx, visitorIds, body);
    const settings = await readSmsSettings(ctx);
    const account = await ctx.db.query("smsAccount").first();
    const totalParts = ready.reduce((sum, row) => sum + row.parts, 0);
    return {
      configured: smsConfigured(),
      messages: ready.length,
      cannotReceive,
      tooLong,
      totalParts,
      maxParts: ready.reduce((max, row) => Math.max(max, row.parts), 0),
      unicode: ready.some((row) => row.unicode),
      sample: ready[0]?.text ?? null,
      appLinkMissing: usesPlaceholder(body, "appLink") && appDownloadUrl() === undefined,
      pricePerPartUgx: settings.pricePerPartUgx,
      estimateUgx: estimateSmsCost(totalParts, settings.pricePerPartUgx),
      balanceUgx: account?.balanceUgx,
      balanceText: account?.balanceText,
    };
  },
});

const sendArgs = { visitorIds: v.array(v.id("visitors")), body: v.string() };

export const send = mutation({
  args: sendArgs,
  handler: async (ctx, args) => {
    const operator = await requireHospitalityOperator(ctx);
    return await sendSmsFor(ctx, operator, args);
  },
});

/**
 * The body of {@link send} (AC-6, AC-7). All or nothing: every visitor must
 * still be able to receive an SMS and every filled message must fit, or
 * nothing is written. The messages and the contact rows are written here and
 * the delivery is scheduled after, so a provider failure never undoes them.
 */
export async function sendSmsFor(
  ctx: MutationCtx,
  { user, departmentId }: Operator,
  args: ObjectType<typeof sendArgs>
): Promise<{ sent: number; parts: number }> {
  if (!smsConfigured()) refuse("HOSPITALITY_SMS_NOT_SET_UP");
  const visitorIds = [...new Set(args.visitorIds)];
  if (visitorIds.length < 1 || visitorIds.length > SMS_MAX_RECIPIENTS) {
    refuse("HOSPITALITY_SMS_RECIPIENT_COUNT");
  }
  const body = args.body.trim();
  if (!body) refuse("HOSPITALITY_MESSAGE_REQUIRED");
  if (body.length > SMS_TEMPLATE_BODY_MAX) refuse("HOSPITALITY_SMS_TEMPLATE_BODY_TOO_LONG");
  if (usesPlaceholder(body, "appLink") && appDownloadUrl() === undefined) {
    refuse("HOSPITALITY_SMS_APP_LINK_MISSING");
  }

  const { ready, cannotReceive, tooLong } = await prepareMessages(ctx, visitorIds, body);
  if (cannotReceive > 0) refuse("HOSPITALITY_SMS_CANNOT_RECEIVE");
  if (tooLong > 0) refuse("HOSPITALITY_SMS_TOO_MANY_PARTS");

  const now = Date.now();
  const messageIds: Id<"smsMessages">[] = [];
  for (const row of ready) {
    const messageId = await ctx.db.insert("smsMessages", {
      visitorId: row.visitorId,
      kind: "manual",
      body: row.text,
      parts: row.parts,
      unicode: row.unicode,
      status: "queued",
      sentBy: user._id,
      createdAt: now,
      updatedAt: now,
    });
    messageIds.push(messageId);
    // The message is the note, so the record shows what was said; no outcome,
    // so the reach rate leaves it out (AC-7).
    await ctx.db.insert("visitorContacts", {
      visitorId: row.visitorId,
      channel: "sms",
      note: row.text,
      smsMessageId: messageId,
      byUserId: user._id,
      at: now,
    });
    await logActivity(ctx, {
      actorUserId: user._id,
      action: "hospitality.sms_sent",
      targetType: "visitor",
      targetId: row.visitorId,
      metadata: { recipients: ready.length },
      departmentId,
    });
  }
  await ctx.scheduler.runAfter(0, internal.hospitalitySms.deliver, { messageIds });
  return { sent: ready.length, parts: ready.reduce((sum, row) => sum + row.parts, 0) };
}

// -- Delivery (AC-9) -------------------------------------------------------------

/**
 * The phone and text for one waiting message, or null when it must not go.
 * Re-checks AC-3 at the last moment: a consent withdrawn since the send
 * cleared the phone, so the message is kept as not sent.
 */
export const takeForDelivery = internalMutation({
  args: { messageId: v.id("smsMessages") },
  handler: async (ctx, { messageId }) => {
    const message = await ctx.db.get(messageId);
    if (!message || message.status !== "queued") return null;
    const now = Date.now();
    if (!smsConfigured()) {
      await ctx.db.patch(messageId, {
        status: "not_sent",
        failureReason: SMS_NOT_SENT_REASONS.notSetUp,
        updatedAt: now,
      });
      return null;
    }
    const visitor = await ctx.db.get(message.visitorId);
    if (!canReceiveSms(visitor)) {
      await ctx.db.patch(messageId, {
        status: "not_sent",
        failureReason: SMS_NOT_SENT_REASONS.noConsent,
        updatedAt: now,
      });
      return null;
    }
    return { phone: visitor.phone, body: message.body };
  },
});

/** Record what Africa's Talking said about one message (AC-9). */
export const recordSendResult = internalMutation({
  args: {
    messageId: v.id("smsMessages"),
    accepted: v.boolean(),
    providerStatus: v.string(),
    providerMessageId: v.optional(v.string()),
    costText: v.optional(v.string()),
    reason: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const message = await ctx.db.get(args.messageId);
    if (!message || message.status !== "queued") return;
    const now = Date.now();
    await ctx.db.patch(args.messageId, {
      status: args.accepted ? "sent" : "failed",
      providerStatus: args.providerStatus,
      providerMessageId: args.providerMessageId,
      costText: args.costText,
      failureReason: args.accepted ? undefined : args.reason,
      sentAt: now,
      updatedAt: now,
    });
  },
});

/** Send each waiting message on its own, then check the credit (AC-9, AC-15). */
export const deliver = internalAction({
  args: { messageIds: v.array(v.id("smsMessages")) },
  handler: async (ctx, { messageIds }) => {
    let attempted = 0;
    for (const messageId of messageIds) {
      const job = await ctx.runMutation(internal.hospitalitySms.takeForDelivery, { messageId });
      if (!job) continue;
      attempted += 1;
      const result = await sendOneSms(job.phone, job.body);
      await ctx.runMutation(internal.hospitalitySms.recordSendResult, {
        messageId,
        accepted: result.accepted,
        providerStatus: result.status,
        providerMessageId: result.messageId,
        costText: result.cost,
        reason: result.reason,
      });
    }
    if (attempted > 0) await refreshCreditIn(ctx);
  },
});

// -- Delivery reports (AC-10) ----------------------------------------------------

/** Apply one delivery report. Unknown ids and backwards moves change nothing. */
export const applyDeliveryReport = internalMutation({
  args: {
    messageId: v.string(),
    status: v.union(v.literal("sent"), v.literal("delivered"), v.literal("failed"), v.null()),
    providerStatus: v.string(),
    reason: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const message = await ctx.db
      .query("smsMessages")
      .withIndex("by_providerMessageId", (q) => q.eq("providerMessageId", args.messageId))
      .first();
    if (!message || args.status === null) return false;
    if (isFinalSmsStatus(message.status)) return false;
    await ctx.db.patch(message._id, {
      status: args.status,
      providerStatus: args.providerStatus,
      failureReason: args.status === "failed" ? args.reason : undefined,
      updatedAt: Date.now(),
    });
    return true;
  },
});

/** Turn posted fields into a report, for the HTTP route (AC-10). */
export function reportFromFields(fields: Record<string, unknown>) {
  const report = parseAtDeliveryReport(fields);
  if (!report) return null;
  return {
    messageId: report.messageId,
    status: report.status,
    providerStatus: report.providerStatus,
    reason: report.reason,
  };
}

// -- Credit (AC-15, N38) -----------------------------------------------------------

/** Who N38 goes to: Hospitality's active HOD and delegates with live accounts. */
async function lowCreditRecipients(ctx: MutationCtx): Promise<Id<"users">[]> {
  const departmentId = await getHospitalityDepartmentId(ctx);
  if (!departmentId) return [];
  const rows = await ctx.db
    .query("roleAssignments")
    .withIndex("by_departmentId", (q) => q.eq("departmentId", departmentId))
    .filter((q) =>
      q.and(
        q.eq(q.field("status"), "active"),
        q.or(q.eq(q.field("roleType"), "hod"), q.eq(q.field("roleType"), "department_admin"))
      )
    )
    .collect();
  const live = new Set<Id<"users">>();
  for (const row of rows) {
    const user = await ctx.db.get(row.userId);
    if (user && user.deletedAt === undefined) live.add(row.userId);
  }
  return [...live];
}

/** Store a reading and warn once below the level (AC-15). */
export const recordBalance = internalMutation({
  args: {
    balanceUgx: v.optional(v.number()),
    balanceText: v.optional(v.string()),
    error: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const now = Date.now();
    const account = await ctx.db.query("smsAccount").first();
    if (args.error !== undefined) {
      // Keep the last good figure; say the check failed.
      if (account) await ctx.db.patch(account._id, { error: args.error, checkedAt: now });
      else await ctx.db.insert("smsAccount", { error: args.error, checkedAt: now });
      return { warned: false };
    }
    const settings = await readSmsSettings(ctx);
    const action = lowCreditAction(
      args.balanceUgx,
      settings.lowCreditUgx,
      account?.lowWarnedAt !== undefined
    );
    const values = {
      balanceUgx: args.balanceUgx,
      balanceText: args.balanceText,
      checkedAt: now,
      error: undefined,
      lowWarnedAt:
        action === "warn" ? now : action === "clear" ? undefined : account?.lowWarnedAt,
    };
    if (account) await ctx.db.replace(account._id, values);
    else await ctx.db.insert("smsAccount", values);

    if (action !== "warn") return { warned: false };
    const departmentId = await getHospitalityDepartmentId(ctx);
    const userIds = await lowCreditRecipients(ctx);
    if (!departmentId || userIds.length === 0) return { warned: false };
    await ctx.scheduler.runAfter(0, internal.notifications.dispatch, {
      title: "SMS credit is running low",
      body: `Hospitality has ${args.balanceText ?? "little"} of SMS credit left. Top it up before the next send.`,
      ...notificationCommon({
        audience: { type: "users", userIds },
        deepLink: { type: "hospitality_sms_credit", id: departmentId },
        kind: "N38",
      }),
    });
    return { warned: true };
  },
});

/** Read the credit and store it; a failure is stored as the reading's error. */
async function refreshCreditIn(ctx: ActionCtx): Promise<void> {
  try {
    const balance = await fetchSmsBalance();
    await ctx.runMutation(internal.hospitalitySms.recordBalance, {
      balanceUgx: balance.amountUgx,
      balanceText: balance.text,
    });
  } catch (error) {
    await ctx.runMutation(internal.hospitalitySms.recordBalance, {
      error: error instanceof Error ? error.message : "The credit could not be read",
    });
  }
}

/** The hourly check (AC-15). Does nothing until the account is set up. */
export const refreshCredit = internalAction({
  args: {},
  handler: async (ctx) => {
    if (!smsConfigured()) return;
    await refreshCreditIn(ctx);
  },
});

/** Whether the caller is a Hospitality operator, for the action below. */
export const callerIsOperator = internalQuery({
  args: {},
  handler: async (ctx) => (await hospitalityOperatorOrNull(ctx)) !== null,
});

/** "Check now" (AC-15). */
export const checkCredit = action({
  args: {},
  handler: async (ctx) => {
    const allowed = await ctx.runQuery(internal.hospitalitySms.callerIsOperator, {});
    if (!allowed) refuse("HOSPITALITY_NOT_ALLOWED");
    if (!smsConfigured()) refuse("HOSPITALITY_SMS_NOT_SET_UP");
    await refreshCreditIn(ctx);
  },
});

// -- The automatic thank you (AC-17, N39) --------------------------------------

/** The most thank yous one evening writes, a guard against a runaway list. */
const THANK_YOU_BATCH_MAX = 200;

/**
 * The evening job (AC-17): a thank you to each consenting walk in whose first
 * visit was today or yesterday and who has never had one. Exported for tests;
 * the cron calls {@link sendThankYous}.
 */
export async function sendThankYousIn(ctx: MutationCtx, now: number): Promise<number> {
  if (!smsConfigured()) return 0;
  const settings = await readSmsSettings(ctx);
  if (!settings.thankYouOn) return 0;
  const { today, yesterday } = thankYouVisitDays(now);
  const candidates = await ctx.db
    .query("visitors")
    .withIndex("by_listStatus_firstVisitDate", (q) =>
      q.eq("listStatus", "active").gte("firstVisitDate", yesterday).lte("firstVisitDate", today)
    )
    .take(THANK_YOU_BATCH_MAX);

  const body = await thankYouBody(ctx);
  const shared = {
    nextService: describeNextService(now, settings.serviceDay, settings.serviceTime),
    appLink: appDownloadUrl(),
  };
  const messageIds: Id<"smsMessages">[] = [];
  for (const visitor of candidates) {
    if (visitor.kind !== "walk_in" || !canReceiveSms(visitor)) continue;
    const earlier = await ctx.db
      .query("smsMessages")
      .withIndex("by_visitorId_kind", (q) => q.eq("visitorId", visitor._id).eq("kind", "thank_you"))
      .first();
    if (earlier) continue;
    const filled = fillSmsFor(
      body,
      { firstName: visitor.firstName, visitDate: visitor.firstVisitDate },
      shared
    );
    const fits = filled.parts >= 1 && filled.parts <= SMS_MAX_PARTS;
    const messageId = await ctx.db.insert("smsMessages", {
      visitorId: visitor._id,
      kind: "thank_you",
      body: filled.text,
      parts: filled.parts,
      unicode: filled.unicode,
      status: fits ? "queued" : "not_sent",
      ...(fits ? {} : { failureReason: SMS_NOT_SENT_REASONS.tooLong }),
      createdAt: now,
      updatedAt: now,
    });
    if (fits) messageIds.push(messageId);
  }
  if (messageIds.length > 0) {
    await ctx.scheduler.runAfter(0, internal.hospitalitySms.deliver, { messageIds });
  }
  return messageIds.length;
}

export const sendThankYous = internalMutation({
  args: {},
  handler: async (ctx) => {
    await sendThankYousIn(ctx, Date.now());
  },
});

// -- History (AC-11) ---------------------------------------------------------------

export interface SmsHistoryRow {
  _id: Id<"smsMessages">;
  visitorId: Id<"visitors">;
  visitorName: string;
  /** False once the visitor was removed or merged: no record page to open. */
  visitorOpen: boolean;
  kind: Doc<"smsMessages">["kind"];
  body: string;
  parts: number;
  status: SmsStatus;
  providerStatus?: string;
  failureReason?: string;
  costText?: string;
  sentBy: string | null;
  createdAt: number;
}

async function historyRow(
  ctx: QueryCtx,
  message: Doc<"smsMessages">
): Promise<SmsHistoryRow> {
  const visitor = await ctx.db.get(message.visitorId);
  return {
    _id: message._id,
    visitorId: message.visitorId,
    visitorName: visitor ? visitorDisplayName(visitor.firstName, visitor.lastName) : REMOVED_VISITOR_LABEL,
    visitorOpen: visitor !== null && (visitor.listStatus === "active" || visitor.listStatus === "member"),
    kind: message.kind,
    body: message.body,
    parts: message.parts,
    status: message.status,
    providerStatus: message.providerStatus,
    failureReason: message.failureReason,
    costText: message.costText,
    sentBy: await staffName(ctx, message.sentBy),
    createdAt: message.createdAt,
  };
}

export const listHistory = query({
  args: { paginationOpts: paginationOptsValidator, status: v.optional(vSmsStatus) },
  handler: async (ctx, args) => {
    const operator = await hospitalityOperatorOrNull(ctx);
    if (!operator) return { page: [] as SmsHistoryRow[], isDone: true, continueCursor: "" };
    const opts = {
      ...args.paginationOpts,
      numItems: Math.min(args.paginationOpts.numItems, SMS_HISTORY_PAGE_SIZE),
    };
    const result = args.status
      ? await ctx.db
          .query("smsMessages")
          .withIndex("by_status_createdAt", (q) => q.eq("status", args.status!))
          .order("desc")
          .paginate(opts)
      : await ctx.db.query("smsMessages").withIndex("by_createdAt").order("desc").paginate(opts);
    return {
      ...result,
      page: await Promise.all(result.page.map((message) => historyRow(ctx, message))),
    };
  },
});

export const listForVisitor = query({
  args: { visitorId: v.id("visitors") },
  handler: async (ctx, args) => {
    const operator = await hospitalityOperatorOrNull(ctx);
    if (!operator) return [];
    const messages = await ctx.db
      .query("smsMessages")
      .withIndex("by_visitorId_createdAt", (q) => q.eq("visitorId", args.visitorId))
      .order("desc")
      .take(SMS_VISITOR_HISTORY_LIMIT);
    return await Promise.all(messages.map((message) => historyRow(ctx, message)));
  },
});
