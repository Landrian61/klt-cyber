/**
 * Giving (spec 0028): the rules the phone, the portal and Convex must agree on.
 *
 * The phone builds the dial code and the bank reference with these functions,
 * and the portal previews with the very same ones, so the Finance HOD's preview
 * is exactly what a member gets. Convex uses the same normalisation and field
 * diff, so "nothing changed" and "the number was retyped" mean the same thing
 * on both ends of a save.
 *
 * Pure functions only: no React, React Native, Node or Convex imports.
 */

/** The department that owns giving (SRS 4.11). Matches the seeded `departments.name`. */
export const FINANCE_DEPARTMENT_NAME = 'Finance';

/** The method kinds Finance can set up. Banks come first on the Give tab, then MTN, then Airtel. */
export const GIVING_METHOD_KINDS = ['bank', 'mtn', 'airtel'] as const;
export type GivingMethodKind = (typeof GIVING_METHOD_KINDS)[number];

export const MOBILE_MONEY_KINDS = ['mtn', 'airtel'] as const;
export type MobileMoneyKind = (typeof MOBILE_MONEY_KINDS)[number];

export const MOBILE_MONEY_LABELS: Record<MobileMoneyKind, string> = {
  mtn: 'MTN',
  airtel: 'Airtel',
};

/** The reference format used until the Finance HOD first saves one (AC-20). */
export const DEFAULT_REFERENCE_FORMAT = '{CATEGORY}-{SURNAME}';
export const REFERENCE_CATEGORY_TOKEN = '{CATEGORY}';
export const REFERENCE_SURNAME_TOKEN = '{SURNAME}';
export const DIAL_PAY_NUMBER_TOKEN = '{PAY_NUMBER}';
export const DIAL_AMOUNT_TOKEN = '{AMOUNT}';

/** A finished bank reference is at most this long; the surname is shortened to fit (AC-5). */
export const BANK_REFERENCE_MAX = 40;
/** A cleaned surname is capped at this many letters (AC-5). */
export const REFERENCE_SURNAME_MAX = 20;

/** Category limits (AC-15). */
export const GIVING_CATEGORY_NAME_MAX = 60;
export const GIVING_CATEGORY_DESCRIPTION_MAX = 200;
export const GIVING_REFERENCE_CODE_MIN = 2;
export const GIVING_REFERENCE_CODE_MAX = 12;

/** Bank limits (AC-16). */
export const GIVING_BANK_NAME_MAX = 60;
export const GIVING_ACCOUNT_NAME_MAX = 80;
export const GIVING_ACCOUNT_NUMBER_MIN = 6;
export const GIVING_ACCOUNT_NUMBER_MAX = 20;
export const GIVING_BRANCH_MAX = 60;
export const GIVING_NOTE_MAX = 200;

/** Mobile money limits (AC-17). */
export const GIVING_PAY_NUMBER_MIN = 4;
export const GIVING_PAY_NUMBER_MAX = 15;
export const GIVING_RECIPIENT_NAME_MAX = 60;

/** Reference format limits (AC-20). */
export const REFERENCE_FORMAT_MIN = 3;
export const REFERENCE_FORMAT_MAX = 40;

/** The largest amount the app accepts, in whole Uganda shillings (AC-7). */
export const GIVING_AMOUNT_MAX = 999_999_999;
/** The portal's sample amount for the live dial code preview (AC-18). */
export const GIVING_SAMPLE_AMOUNT_DEFAULT = '10000';

/** Change history (AC-24, AC-25). */
export const GIVING_ACTOR_ROLES = ['hod', 'delegate', 'system_admin'] as const;
export type GivingActorRole = (typeof GIVING_ACTOR_ROLES)[number];

export const GIVING_ACTOR_ROLE_LABELS: Record<GivingActorRole, string> = {
  hod: 'Finance HOD',
  delegate: 'Finance delegate',
  system_admin: 'System Admin',
};

export const GIVING_ENTITY_TYPES = ['category', 'method', 'settings'] as const;
export type GivingEntityType = (typeof GIVING_ENTITY_TYPES)[number];

export const GIVING_CHANGE_ACTIONS = [
  'created',
  'updated',
  'switched_on',
  'switched_off',
  'reordered',
] as const;
export type GivingChangeAction = (typeof GIVING_CHANGE_ACTIONS)[number];

/** The Change history filter (AC-25). Mobile money and Bank accounts split the `method` rows by kind. */
export const GIVING_HISTORY_FILTERS = ['categories', 'banks', 'mobile_money', 'reference_format'] as const;
export type GivingHistoryFilter = (typeof GIVING_HISTORY_FILTERS)[number];

/** One field in a change row. Values are plain strings; an empty value is absent. */
export type GivingFieldChange = { field: string; old?: string; new?: string };

/** The labels used in history rows and review dialogs, matching the form labels. */
export const GIVING_FIELD_LABELS = {
  name: 'Name',
  description: 'Description',
  referenceCode: 'Reference code',
  bankName: 'Bank name',
  accountName: 'Account name',
  accountNumber: 'Account number',
  branch: 'Branch',
  note: 'Note',
  dialPattern: 'Dial pattern',
  payNumber: 'Pay number',
  recipientName: 'Recipient name',
  status: 'Status',
  referenceFormat: 'Reference format',
} as const;

export type BankDetails = {
  kind: 'bank';
  bankName: string;
  accountName: string;
  accountNumber: string;
  branch: string;
  note?: string;
};

export type MobileMoneyDetails = {
  kind: MobileMoneyKind;
  dialPattern: string;
  payNumber: string;
  recipientName: string;
};

export type GivingMethodDetails = BankDetails | MobileMoneyDetails;

/** The fields that hold a number a member sends money to. Retype rule (AC-19) and masking (AC-27) apply. */
const NUMBER_FIELDS = new Set(['accountNumber', 'payNumber']);

const BANK_FIELDS = ['bankName', 'accountName', 'accountNumber', 'branch', 'note'] as const;
const MOBILE_MONEY_FIELDS = ['dialPattern', 'payNumber', 'recipientName'] as const;

/** Strips every whitespace character, so "0772 123 456" and "0772123456" are the same number. */
export function normaliseDigits(value: string): string {
  return value.replace(/\s+/g, '');
}

/** "••" plus the last four digits, for lock screen safe alerts (AC-27). */
export function maskDigits(value: string): string {
  const digits = normaliseDigits(value);
  return `••${digits.slice(-4)}`;
}

/** True for a whole shilling amount from 1 to 999,999,999, digits only, no leading zero (AC-7). */
export function isValidGivingAmount(value: string): boolean {
  return /^[1-9]\d{0,8}$/.test(value) && Number(value) <= GIVING_AMOUNT_MAX;
}

/** "10000" becomes "10,000". Anything that isn't digits is returned unchanged. */
export function formatGivingAmount(value: string | number): string {
  const text = String(value);
  if (!/^\d+$/.test(text)) return text;
  return text.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function countOf(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1;
}

/**
 * Checks a dial pattern against AC-17. Returns the first problem in plain words,
 * or null when the pattern is fine.
 */
export function dialPatternProblem(pattern: string): string | null {
  if (!pattern.startsWith('*')) return 'The dial pattern must start with *.';
  if (!pattern.endsWith('#')) return 'The dial pattern must end with #.';
  if (countOf(pattern, DIAL_PAY_NUMBER_TOKEN) !== 1) {
    return 'The dial pattern must contain {PAY_NUMBER} exactly once.';
  }
  if (countOf(pattern, DIAL_AMOUNT_TOKEN) !== 1) {
    return 'The dial pattern must contain {AMOUNT} exactly once.';
  }
  const rest = pattern.replace(DIAL_PAY_NUMBER_TOKEN, '').replace(DIAL_AMOUNT_TOKEN, '');
  if (!/^[0-9*#]+$/.test(rest)) {
    return 'Apart from {PAY_NUMBER} and {AMOUNT}, the dial pattern may only use digits, * and #.';
  }
  return null;
}

/**
 * The exact USSD code a member dials (AC-8, AC-18). The amount goes in as raw
 * digits, with no separators or currency.
 */
export function buildDialCode(pattern: string, payNumber: string, amount: string | number): string {
  const digits = normaliseDigits(String(amount)).replace(/,/g, '');
  return pattern
    .replace(DIAL_PAY_NUMBER_TOKEN, normaliseDigits(payNumber))
    .replace(DIAL_AMOUNT_TOKEN, digits);
}

/** A `tel:` link with every `#` encoded, so Android's dialer shows the full code (AC-8). */
export function buildDialUri(code: string): string {
  return `tel:${code.replace(/#/g, '%23')}`;
}

/**
 * Checks a reference format against AC-20. Returns the first problem in plain
 * words, or null when the format is fine.
 */
export function referenceFormatProblem(format: string): string | null {
  if (format.length < REFERENCE_FORMAT_MIN || format.length > REFERENCE_FORMAT_MAX) {
    return `The reference format must be ${REFERENCE_FORMAT_MIN} to ${REFERENCE_FORMAT_MAX} characters long.`;
  }
  if (countOf(format, REFERENCE_CATEGORY_TOKEN) !== 1) {
    return 'The reference format must contain {CATEGORY} exactly once.';
  }
  if (countOf(format, REFERENCE_SURNAME_TOKEN) > 1) {
    return 'The reference format may contain {SURNAME} at most once.';
  }
  const rest = format.replace(REFERENCE_CATEGORY_TOKEN, '').replace(REFERENCE_SURNAME_TOKEN, '');
  if (!/^[A-Z0-9\-/ ]*$/.test(rest)) {
    return 'Apart from {CATEGORY} and {SURNAME}, use only capital letters A to Z, digits, -, / and spaces.';
  }
  return null;
}

/**
 * Cleans a typed surname for a bank reference (AC-5): strip accents, uppercase,
 * keep only A to Z, cap at 20 letters.
 */
export function cleanReferenceSurname(surname: string): string {
  return surname
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, REFERENCE_SURNAME_MAX);
}

const REFERENCE_SEPARATORS = new Set(['-', '/', ' ']);

function removeSurnameToken(format: string): string {
  const at = format.indexOf(REFERENCE_SURNAME_TOKEN);
  if (at === -1) return format;
  let start = at;
  let end = at + REFERENCE_SURNAME_TOKEN.length;
  if (end < format.length && REFERENCE_SEPARATORS.has(format[end])) {
    end += 1;
  } else if (start > 0 && REFERENCE_SEPARATORS.has(format[start - 1])) {
    start -= 1;
  }
  return format.slice(0, start) + format.slice(end);
}

/**
 * The ready made bank reference (AC-5). `{CATEGORY}` becomes the category's
 * reference code and `{SURNAME}` the cleaned surname. An empty surname drops
 * the token and one separator next to it. A reference longer than 40
 * characters shortens the surname only; the category code is never cut.
 */
export function buildBankReference(format: string, categoryCode: string, surname: string): string {
  const cleaned = cleanReferenceSurname(surname);
  const withCategory = (f: string) => f.replace(REFERENCE_CATEGORY_TOKEN, categoryCode);

  if (!format.includes(REFERENCE_SURNAME_TOKEN)) return withCategory(format);
  if (cleaned === '') return withCategory(removeSurnameToken(format));

  const fixedLength = withCategory(format).length - REFERENCE_SURNAME_TOKEN.length;
  const room = BANK_REFERENCE_MAX - fixedLength;
  if (room <= 0) return withCategory(removeSurnameToken(format));

  return withCategory(format).replace(REFERENCE_SURNAME_TOKEN, cleaned.slice(0, room));
}

/** "MTN", "Airtel", or "<bank name>: <account name>" (AC-27, history labels). */
export function givingMethodLabel(details: GivingMethodDetails): string {
  if (details.kind === 'bank') return `${details.bankName}: ${details.accountName}`;
  return MOBILE_MONEY_LABELS[details.kind];
}

function fieldsFor(kind: GivingMethodKind): readonly string[] {
  return kind === 'bank' ? BANK_FIELDS : MOBILE_MONEY_FIELDS;
}

function plain(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  return value === '' ? undefined : value;
}

function comparable(field: string, value: string | undefined): string {
  if (value === undefined) return '';
  return NUMBER_FIELDS.has(field) ? normaliseDigits(value) : value;
}

/**
 * The field by field change list for a method (AC-19, AC-24). Pass `before`
 * as null for a create, which lists every field as new only. Number fields
 * compare after `normaliseDigits`, so a difference only in spaces is no change.
 */
export function diffGivingMethodDetails(
  before: GivingMethodDetails | null,
  after: GivingMethodDetails,
): GivingFieldChange[] {
  const changes: GivingFieldChange[] = [];
  for (const field of fieldsFor(after.kind)) {
    const label = GIVING_FIELD_LABELS[field as keyof typeof GIVING_FIELD_LABELS];
    const next = plain((after as Record<string, unknown>)[field]);
    if (before === null) {
      if (next !== undefined) changes.push({ field: label, new: next });
      continue;
    }
    const prev = plain((before as Record<string, unknown>)[field]);
    if (comparable(field, prev) !== comparable(field, next)) {
      changes.push({ field: label, old: prev, new: next });
    }
  }
  return changes;
}

/** True when the account or pay number differs after normalisation, which means it must be retyped (AC-19). */
export function givingNumberChanged(
  before: GivingMethodDetails | null,
  after: GivingMethodDetails,
): boolean {
  const field = after.kind === 'bank' ? 'accountNumber' : 'payNumber';
  if (before === null) return true;
  const prev = (before as Record<string, unknown>)[field] as string | undefined;
  const next = (after as Record<string, unknown>)[field] as string;
  return normaliseDigits(prev ?? '') !== normaliseDigits(next);
}

/** The number a retype must match: the account number or the pay number. */
export function givingMethodNumber(details: GivingMethodDetails): string {
  return normaliseDigits(details.kind === 'bank' ? details.accountNumber : details.payNumber);
}

/** True when a dial pattern field changed; N42 then says "dial code changed" and shows no values (AC-27). */
export function isNumberField(label: string): boolean {
  return label === GIVING_FIELD_LABELS.accountNumber || label === GIVING_FIELD_LABELS.payNumber;
}

/**
 * The N42 alert body (AC-27): names the method, what changed and who did it.
 * Numbers are masked to their last four digits; a dial pattern change shows no
 * values; names, bank, branch and status show in full.
 */
export function buildGivingAlertBody(input: {
  methodLabel: string;
  action: 'created' | 'updated' | 'switched_on' | 'switched_off' | 'reference_format';
  changes: GivingFieldChange[];
  actorName: string;
  actorRoleLabel: string;
}): string {
  const by = `by ${input.actorName} (${input.actorRoleLabel})`;
  switch (input.action) {
    case 'created':
      return `${input.methodLabel} payment method added ${by}. It starts switched off.`;
    case 'switched_on':
      return `${input.methodLabel} switched on ${by}.`;
    case 'switched_off':
      return `${input.methodLabel} switched off ${by}.`;
    case 'reference_format': {
      const change = input.changes[0];
      return `Bank reference format changed ${by}: ${change?.old ?? ''} → ${change?.new ?? ''}`;
    }
    case 'updated': {
      const parts = input.changes.map((change) => {
        const field = change.field.toLowerCase();
        if (change.field === GIVING_FIELD_LABELS.dialPattern) return 'dial code changed';
        const show = (value?: string) =>
          value === undefined ? '(none)' : isNumberField(change.field) ? maskDigits(value) : value;
        return `${field} changed: ${show(change.old)} → ${show(change.new)}`;
      });
      if (parts.length === 1) {
        // "MTN pay number changed by Jane Nabirye (Finance HOD): ••4821 → ••7730"
        const [only] = input.changes;
        if (only.field === GIVING_FIELD_LABELS.dialPattern) {
          return `${input.methodLabel} dial code changed ${by}.`;
        }
        const show = (value?: string) =>
          value === undefined ? '(none)' : isNumberField(only.field) ? maskDigits(value) : value;
        return `${input.methodLabel} ${only.field.toLowerCase()} changed ${by}: ${show(only.old)} → ${show(only.new)}`;
      }
      return `${input.methodLabel} payment details changed ${by}: ${parts.join('; ')}`;
    }
  }
}
