/**
 * Hospitality SMS's shared contract (spec 0033).
 *
 * The pure rules both sides of the church SMS depend on: how many SMS parts a
 * text takes, the placeholders, the next service day, the cost estimate, the
 * statuses, and how Africa's Talking's answers and delivery reports are read.
 * The Convex functions call these to decide; the portal calls the same ones
 * to show the counter and the estimate before anything is sent, so the two
 * can never disagree.
 *
 * Reuses rather than redefines:
 * - the caps and error codes in `./hospitality` (they sit there so the error
 *   sentences can name them without an import cycle).
 * - `fillHospitalityBody` and `HOSPITALITY_MESSAGE_TEMPLATES` from
 *   `./hospitality` for the wordings.
 * - `KAMPALA_UTC_OFFSET_MS` from `./weeklyPrograms` and `addDaysToDateKey`
 *   from `../schemas/dateKey` for days.
 */

import { addDaysToDateKey, isValidDateKey } from '../schemas/dateKey';
import {
  HOSPITALITY_MESSAGE_TEMPLATES,
  HOSPITALITY_TEMPLATE_KEYS,
  SMS_MAX_PARTS,
  fillHospitalityBody,
  type HospitalityTemplateKey,
  type HospitalityTemplateValues,
} from './hospitality';
import { KAMPALA_UTC_OFFSET_MS } from './weeklyPrograms';

// -- Limits and defaults ---------------------------------------------------

/** History rows per page (AC-11). */
export const SMS_HISTORY_PAGE_SIZE = 25;

/** Church SMS shown on one visitor's record (AC-11). */
export const SMS_VISITOR_HISTORY_LIMIT = 20;

/** The low credit level until the HOD sets one, in shillings (AC-15, AC-18). */
export const SMS_DEFAULT_LOW_CREDIT_UGX = 20_000;

/** Sunday, the default service day (AC-18). 0 is Sunday, as in `Date#getUTCDay`. */
export const SMS_DEFAULT_SERVICE_DAY = 0;

/** When the automatic thank you goes out, Kampala time (AC-17). */
export const SMS_THANK_YOU_TIME = '18:30';

/** Africa's Talking's live address; a deployment may point elsewhere (sandbox). */
export const AT_DEFAULT_API_BASE = 'https://api.africastalking.com';

/** The Convex site path Africa's Talking posts delivery reports to (AC-10). */
export const SMS_DELIVERY_REPORT_PATH = '/sms/delivery-report';

// -- Placeholders ------------------------------------------------------------

export const SMS_PLACEHOLDERS = ['firstName', 'visitDate', 'nextService', 'appLink'] as const;
export type SmsPlaceholder = (typeof SMS_PLACEHOLDERS)[number];

/** What each placeholder becomes, for the insert buttons (AC-12). */
export const SMS_PLACEHOLDER_LABELS: Record<SmsPlaceholder, string> = {
  firstName: 'First name',
  visitDate: 'Visit date',
  nextService: 'Next service',
  appLink: 'App link',
};

/**
 * Values long enough to count parts honestly in the editor (AC-12), where no
 * visitor is chosen yet. The first name is a longish one on purpose, so the
 * counter errs on the side of more parts.
 */
export const SMS_SAMPLE_VALUES: Required<HospitalityTemplateValues> = {
  firstName: 'Christopher',
  visitDate: '2026-12-20',
  nextService: 'Sunday 27 December at 10:00 AM',
  appLink: 'https://kltcyber.church/app',
};

/** Whether a wording uses a placeholder, e.g. `{appLink}` (AC-8). */
export function usesPlaceholder(body: string, name: SmsPlaceholder): boolean {
  return body.includes(`{${name}}`);
}

// -- SMS parts (AC-14) ---------------------------------------------------

/** The GSM 03.38 basic set: one septet each. */
const GSM_BASIC = new Set(
  Array.from(
    '@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&\'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà',
  ),
);

/** The GSM extension set: an escape plus the character, so two septets each. */
const GSM_EXTENSION = new Set(Array.from('^{}\\[~]|€\f'));

export interface SmsPartCount {
  /** Characters as the network counts them: septets for GSM, UTF-16 units for Unicode. */
  characters: number;
  parts: number;
  /** True when any character is outside GSM, so the text goes as Unicode. */
  unicode: boolean;
  /** How many characters fit in each part at this length. */
  perPart: number;
}

/**
 * How many SMS parts a text takes (AC-14). GSM text fits 160 characters in
 * one part, or 153 a part when longer, with the extension characters
 * counting as two. Any other character makes the whole text Unicode, at 70
 * in one part or 67 a part. An empty text is no parts.
 */
export function countSmsParts(text: string): SmsPartCount {
  let septets = 0;
  let unicode = false;
  for (const char of Array.from(text)) {
    if (GSM_BASIC.has(char)) septets += 1;
    else if (GSM_EXTENSION.has(char)) septets += 2;
    else {
      unicode = true;
      break;
    }
  }
  if (unicode) {
    const characters = text.length;
    const parts = characters === 0 ? 0 : characters <= 70 ? 1 : Math.ceil(characters / 67);
    return { characters, parts, unicode, perPart: parts <= 1 ? 70 : 67 };
  }
  const parts = septets === 0 ? 0 : septets <= 160 ? 1 : Math.ceil(septets / 153);
  return { characters: septets, parts, unicode, perPart: parts <= 1 ? 160 : 153 };
}

/** Whether a filled text may be sent: something to say and not too long (AC-6). */
export function smsFitsParts(text: string): boolean {
  const { parts } = countSmsParts(text);
  return parts >= 1 && parts <= SMS_MAX_PARTS;
}

// -- Wordings (AC-12) ----------------------------------------------------

export interface SmsTemplateRowLike {
  _id: string;
  systemKey?: HospitalityTemplateKey;
  label: string;
  body: string;
}

export interface SmsTemplateView {
  /** The built in key, or the stored row's id for a wording of the HOD's own. */
  id: string;
  systemKey?: HospitalityTemplateKey;
  label: string;
  body: string;
  /** A built in wording someone has changed, so "Restore the original" applies. */
  edited: boolean;
}

/**
 * The wordings in the order the team sees them: the three built in ones
 * (with any edit applied), then the HOD's own, A to Z.
 */
export function mergeSmsTemplates(rows: readonly SmsTemplateRowLike[]): SmsTemplateView[] {
  const builtIn = HOSPITALITY_TEMPLATE_KEYS.map((key): SmsTemplateView => {
    const edit = rows.find((row) => row.systemKey === key);
    const original = HOSPITALITY_MESSAGE_TEMPLATES[key];
    return edit
      ? { id: key, systemKey: key, label: edit.label, body: edit.body, edited: true }
      : { id: key, systemKey: key, label: original.label, body: original.body, edited: false };
  });
  const custom = rows
    .filter((row) => !row.systemKey)
    .map((row): SmsTemplateView => ({ id: row._id, label: row.label, body: row.body, edited: false }))
    .sort((a, b) => a.label.localeCompare(b.label));
  return [...builtIn, ...custom];
}

/** Whether an id names a built in wording rather than a stored row. */
export function isBuiltInTemplateId(id: string): id is HospitalityTemplateKey {
  return (HOSPITALITY_TEMPLATE_KEYS as readonly string[]).includes(id);
}

// -- The next service (AC-8, AC-18) --------------------------------------

export const SMS_SERVICE_DAY_LABELS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

/** Whether a value is a 24 hour `HH:MM` time. */
export function isValidServiceTime(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

/**
 * The Kampala calendar day of the next service (AC-8): today when today is
 * the service day and its time (if any) has not passed, else the next such
 * day.
 */
export function nextServiceDateKey(
  now: number,
  serviceDay: number,
  serviceTime?: string,
): string {
  const local = new Date(now + KAMPALA_UTC_OFFSET_MS);
  const today = local.toISOString().slice(0, 10);
  const weekday = local.getUTCDay();
  let ahead = (serviceDay - weekday + 7) % 7;
  if (ahead === 0 && serviceTime && isValidServiceTime(serviceTime)) {
    const minutesNow = local.getUTCHours() * 60 + local.getUTCMinutes();
    const [hours, minutes] = serviceTime.split(':').map(Number) as [number, number];
    if (minutesNow >= hours * 60 + minutes) ahead = 7;
  }
  return addDaysToDateKey(today, ahead);
}

/** "9:00 AM" from "09:00". */
export function formatServiceTime(time: string): string {
  const [hours, minutes] = time.split(':').map(Number) as [number, number];
  const suffix = hours < 12 ? 'AM' : 'PM';
  const hour = hours % 12 === 0 ? 12 : hours % 12;
  return `${hour}:${String(minutes).padStart(2, '0')} ${suffix}`;
}

/** "Sunday 28 December", with " at 9:00 AM" when a time is set (AC-8). */
export function formatNextService(dateKey: string, serviceTime?: string): string {
  if (!isValidDateKey(dateKey)) return '';
  const months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];
  const [year, month, day] = dateKey.split('-').map(Number) as [number, number, number];
  const weekday = SMS_SERVICE_DAY_LABELS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
  const date = `${weekday} ${day} ${months[month - 1]}`;
  return serviceTime && isValidServiceTime(serviceTime)
    ? `${date} at ${formatServiceTime(serviceTime)}`
    : date;
}

/** The next service, worded, as `{nextService}` fills in. */
export function describeNextService(now: number, serviceDay: number, serviceTime?: string): string {
  return formatNextService(nextServiceDateKey(now, serviceDay, serviceTime), serviceTime);
}

// -- Filling and the estimate (AC-5, AC-8) --------------------------------

export interface SmsRecipientValues {
  firstName: string;
  /** The visitor's last visit day, `YYYY-MM-DD`. */
  visitDate?: string;
}

export interface SmsFilled {
  text: string;
  parts: number;
  unicode: boolean;
}

/** One visitor's message, filled, with its parts (AC-8). */
export function fillSmsFor(
  body: string,
  recipient: SmsRecipientValues,
  shared: { nextService: string; appLink?: string },
): SmsFilled {
  const text = fillHospitalityBody(body, {
    firstName: recipient.firstName,
    visitDate: recipient.visitDate,
    nextService: shared.nextService,
    appLink: shared.appLink,
  });
  const { parts, unicode } = countSmsParts(text);
  return { text, parts, unicode };
}

/** The estimated cost in shillings, or null when no price per part is set (AC-5). */
export function estimateSmsCost(totalParts: number, pricePerPartUgx?: number): number | null {
  if (pricePerPartUgx === undefined || pricePerPartUgx === null) return null;
  return Math.round(totalParts * pricePerPartUgx);
}

// -- Statuses (AC-9, AC-10) ----------------------------------------------

export const SMS_STATUSES = ['queued', 'sent', 'delivered', 'failed', 'not_sent'] as const;
export type SmsStatus = (typeof SMS_STATUSES)[number];

export const SMS_STATUS_LABELS: Record<SmsStatus, string> = {
  queued: 'Waiting',
  sent: 'Sent',
  delivered: 'Delivered',
  failed: 'Not delivered',
  not_sent: 'Not sent',
};

export const SMS_STATUS_TONES: Record<SmsStatus, 'neutral' | 'positive' | 'concern'> = {
  queued: 'neutral',
  sent: 'neutral',
  delivered: 'positive',
  failed: 'concern',
  not_sent: 'concern',
};

/** A status that no report may move again (AC-10). */
export function isFinalSmsStatus(status: SmsStatus): boolean {
  return status === 'delivered' || status === 'failed' || status === 'not_sent';
}

export const SMS_KINDS = ['manual', 'thank_you'] as const;
export type SmsKind = (typeof SMS_KINDS)[number];

/** Why a message never left (AC-3), as History shows it. */
export const SMS_NOT_SENT_REASONS = {
  noConsent: 'No longer agreed to contact',
  notSetUp: 'SMS was not set up when it was due to go',
  requestFailed: 'Africa’s Talking could not be reached',
  tooLong: `The wording is longer than ${SMS_MAX_PARTS} SMS parts once filled in`,
} as const;

// -- Africa's Talking (AC-9, AC-10, AC-15) --------------------------------

/** Send answers that mean Africa's Talking took the message. */
const AT_ACCEPTED_CODES = new Set([100, 101, 102]);

/** Plain words for Africa's Talking's refusal codes. */
const AT_SEND_REASONS: Record<number, string> = {
  401: 'Held by Africa’s Talking’s risk check',
  402: 'The sender name is not approved',
  403: 'The phone number is not valid',
  404: 'This number’s network is not supported',
  405: 'Not enough SMS credit',
  406: 'The number has blocked messages',
  407: 'The message could not be routed',
  409: 'The number has opted out',
  500: 'Africa’s Talking had an error',
  501: 'The network gateway had an error',
  502: 'The network gateway refused it',
};

export interface AtSendResult {
  accepted: boolean;
  statusCode?: number;
  /** Africa's Talking's own word, e.g. "Success" or "InvalidPhoneNumber". */
  status: string;
  messageId?: string;
  /** As Africa's Talking writes it, e.g. "UGX 30.0000". */
  cost?: string;
  /** Plain words when not accepted. */
  reason?: string;
}

/**
 * The first recipient of a send answer (one message a request, AC-9). Any
 * shape it does not recognise reads as not accepted, so a surprise from the
 * provider never marks a message sent.
 */
export function parseAtSendResponse(body: unknown): AtSendResult {
  const data = (body as { SMSMessageData?: { Message?: unknown; Recipients?: unknown } } | null)
    ?.SMSMessageData;
  const recipients = Array.isArray(data?.Recipients) ? data.Recipients : [];
  const first = recipients[0] as
    | { statusCode?: unknown; status?: unknown; messageId?: unknown; cost?: unknown }
    | undefined;
  if (!first) {
    const message = typeof data?.Message === 'string' ? data.Message : '';
    return {
      accepted: false,
      status: message || 'NoRecipients',
      reason: message ? `Africa’s Talking said: ${message.slice(0, 120)}` : 'Africa’s Talking sent no answer for it',
    };
  }
  const statusCode = typeof first.statusCode === 'number' ? first.statusCode : Number(first.statusCode);
  const status = typeof first.status === 'string' ? first.status : 'Unknown';
  const messageId =
    typeof first.messageId === 'string' && first.messageId !== 'None' ? first.messageId : undefined;
  const cost = typeof first.cost === 'string' && first.cost !== '0' ? first.cost : undefined;
  const accepted = AT_ACCEPTED_CODES.has(statusCode) && messageId !== undefined;
  return {
    accepted,
    statusCode: Number.isFinite(statusCode) ? statusCode : undefined,
    status,
    messageId,
    cost,
    reason: accepted ? undefined : (AT_SEND_REASONS[statusCode] ?? `Africa’s Talking said: ${status}`),
  };
}

/** Plain words for the delivery report's failure reasons. */
const AT_FAILURE_REASONS: Record<string, string> = {
  InsufficientCredit: 'Not enough SMS credit',
  InvalidLinkId: 'Africa’s Talking had an error',
  UserIsInactive: 'The phone number is not active',
  UserInBlackList: 'The number has blocked messages',
  UserInBlacklist: 'The number has blocked messages',
  UserAccountSuspended: 'The phone line is suspended',
  NotNetworkSubcriber: 'The number is not on that network',
  NotNetworkSubscriber: 'The number is not on that network',
  UserNotSubscribedToProduct: 'The number does not take these messages',
  UserDoesNotExist: 'The phone number does not exist',
  DeliveryFailure: 'The phone could not be reached',
  AbsentSubscriber: 'The phone was off or out of reach',
  RejectedByGateway: 'The network refused it',
};

export interface AtDeliveryReport {
  messageId: string;
  /** Where the message stands now, or null for a status that changes nothing. */
  status: 'sent' | 'delivered' | 'failed' | null;
  providerStatus: string;
  reason?: string;
}

/**
 * One delivery report (AC-10), from the posted fields. Africa's Talking posts
 * a form; a JSON body reads the same once its fields are strings. Anything
 * without an id is not a report.
 */
export function parseAtDeliveryReport(fields: Record<string, unknown>): AtDeliveryReport | null {
  const messageId = typeof fields.id === 'string' ? fields.id.trim() : '';
  if (!messageId) return null;
  const providerStatus = typeof fields.status === 'string' ? fields.status.trim() : '';
  const failure = typeof fields.failureReason === 'string' ? fields.failureReason.trim() : '';
  let status: AtDeliveryReport['status'] = null;
  if (providerStatus === 'Success') status = 'delivered';
  else if (providerStatus === 'Failed' || providerStatus === 'Rejected') status = 'failed';
  else if (providerStatus === 'Sent' || providerStatus === 'Submitted' || providerStatus === 'Buffered')
    status = 'sent';
  return {
    messageId,
    status,
    providerStatus: providerStatus || 'Unknown',
    reason:
      status === 'failed'
        ? (AT_FAILURE_REASONS[failure] ?? (failure ? `Africa’s Talking said: ${failure.slice(0, 80)}` : 'Not delivered'))
        : undefined,
  };
}

export interface AtBalance {
  /** In shillings when the account's currency is UGX; otherwise undefined. */
  amountUgx?: number;
  /** As Africa's Talking writes it, e.g. "UGX 12345.0000". */
  text: string;
}

/** The credit from `GET /version1/user` (AC-15), or null when unreadable. */
export function parseAtBalance(body: unknown): AtBalance | null {
  const balance = (body as { UserData?: { balance?: unknown } } | null)?.UserData?.balance;
  if (typeof balance !== 'string' || !balance.trim()) return null;
  const text = balance.trim();
  const match = /^([A-Z]{3})\s+(-?[\d,]+(?:\.\d+)?)$/.exec(text);
  if (!match) return { text };
  const [, currency, amount] = match as unknown as [string, string, string];
  return currency === 'UGX'
    ? { amountUgx: Number(amount.replace(/,/g, '')), text }
    : { text };
}

/**
 * Where the low credit warning stands after a reading (AC-15): `warn` the
 * first time it drops below the level, `clear` when it is back at or above
 * after a warning, `none` otherwise. An unknown amount changes nothing.
 */
export function lowCreditAction(
  amountUgx: number | undefined,
  lowCreditUgx: number,
  alreadyWarned: boolean,
): 'warn' | 'clear' | 'none' {
  if (amountUgx === undefined) return 'none';
  if (amountUgx < lowCreditUgx) return alreadyWarned ? 'none' : 'warn';
  return alreadyWarned ? 'clear' : 'none';
}

// -- The automatic thank you (AC-17) ---------------------------------------

/** The first visit days the evening job looks at: today and yesterday, Kampala. */
export function thankYouVisitDays(now: number): { today: string; yesterday: string } {
  const today = new Date(now + KAMPALA_UTC_OFFSET_MS).toISOString().slice(0, 10);
  return { today, yesterday: addDaysToDateKey(today, -1) };
}
