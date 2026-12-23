// Super T, the 24 hour prayer program every Tuesday, and the clan portal
// around it (spec 0031, SRS section 4.4).
//
// The rota's plan is pure arithmetic over the clan order, so it lives here and
// is never stored: the backend, the portal and the app all work out which clan
// holds which hour the same way. Kampala is UTC+3 all year, with no daylight
// saving, so a fixed offset is exact.

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const KAMPALA_OFFSET_MS = 3 * HOUR_MS;

/** One-hour gates in a Super T: Tuesday 6AM to Wednesday 6AM. */
export const SUPER_T_SLOTS = 24;
/** Super T starts at this Kampala hour on Tuesday. */
export const SUPER_T_FIRST_HOUR = 6;
/** At most this many people pray in one gate (Section 4.4). */
export const SUPER_T_GATE_CAPACITY = 2;
/** How long before a gate its assignees are reminded (N31; spec 0031 rationale). */
export const SUPER_T_REMINDER_LEAD_MS = HOUR_MS;
/** How many past weeks the history pages show (AC-23). */
export const SUPER_T_HISTORY_WEEKS = 12;
/** How far back the clan Listening page looks (AC-12). */
export const CLAN_LISTENING_DAYS = 30;

export type SuperTOutcome = 'observed' | 'not_observed';

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** "YYYY-MM-DD" for a UTC midnight timestamp. */
function keyOf(utcMidnight: number): string {
  const d = new Date(utcMidnight);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

/** The UTC midnight of a "YYYY-MM-DD" key, used only as a calendar date. */
function midnightOf(weekKey: string): number {
  const [y, m, d] = weekKey.split('-').map((n) => Number.parseInt(n, 10));
  if (!y || !m || !d) throw new Error(`Not a Super T week: ${weekKey}`);
  return Date.UTC(y, m - 1, d);
}

/** The instant a Kampala wall clock hour on a week's Tuesday falls on. */
function kampalaInstant(weekKey: string, dayOffset: number, hour: number): number {
  return midnightOf(weekKey) + dayOffset * DAY_MS + hour * HOUR_MS - KAMPALA_OFFSET_MS;
}

/** When gate `slot` (0 to 23) of a week starts. */
export function superTGateStart(weekKey: string, slot: number): number {
  return kampalaInstant(weekKey, 0, SUPER_T_FIRST_HOUR + slot);
}

/** When gate `slot` of a week ends. */
export function superTGateEnd(weekKey: string, slot: number): number {
  return superTGateStart(weekKey, slot) + HOUR_MS;
}

/** When a week's Super T is over (Wednesday 6AM). */
export function superTWeekEnd(weekKey: string): number {
  return superTGateStart(weekKey, SUPER_T_SLOTS);
}

/** The assignment deadline: the Monday before, at 4PM (Section 4.4). */
export function superTDeadline(weekKey: string): number {
  return kampalaInstant(weekKey, -1, 16);
}

/**
 * The Tuesday of the coming Super T: the one running now, or the next one
 * that has not started. It turns over at Wednesday 6AM, when a Super T ends.
 */
export function superTWeekKey(now: number): string {
  const local = new Date(now + KAMPALA_OFFSET_MS);
  const today = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  const back = (local.getUTCDay() - 2 + 7) % 7; // days since the latest Tuesday
  const lastTuesday = keyOf(today - back * DAY_MS);
  if (now < superTWeekEnd(lastTuesday)) return lastTuesday;
  return keyOf(today - back * DAY_MS + 7 * DAY_MS);
}

/** The week key `weeks` weeks before (positive) or after (negative) this one. */
export function superTShiftWeek(weekKey: string, weeks: number): string {
  return keyOf(midnightOf(weekKey) - weeks * 7 * DAY_MS);
}

/** Which clan, by position in the seeded clan order, holds a slot. */
export function superTClanIndexForSlot(slot: number, clanCount: number): number {
  return clanCount > 0 ? slot % clanCount : -1;
}

/** The slots a clan holds, by its position in the clan order (two, 12 hours apart). */
export function superTSlotsForClanIndex(clanIndex: number, clanCount: number): number[] {
  const slots: number[] = [];
  if (clanIndex < 0 || clanCount <= 0) return slots;
  for (let slot = clanIndex; slot < SUPER_T_SLOTS; slot += clanCount) slots.push(slot);
  return slots;
}

/** "6AM", "12PM", "12AM" for a 0 to 23 Kampala hour. */
export function hourLabel(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  const suffix = h < 12 ? 'AM' : 'PM';
  const twelve = h % 12 === 0 ? 12 : h % 12;
  return `${twelve}${suffix}`;
}

/** "Tuesday 6AM to 7AM", "Wednesday 2AM to 3AM" for a slot. */
export function superTGateLabel(slot: number): string {
  const hour = SUPER_T_FIRST_HOUR + slot;
  const day = hour < 24 ? 'Tuesday' : 'Wednesday';
  return `${day} ${hourLabel(hour)} to ${hourLabel(hour + 1)}`;
}

/** "Tue 15 Dec" for a week key, for history rows and headings. */
export function superTWeekLabel(weekKey: string): string {
  const d = new Date(midnightOf(weekKey));
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `Tue ${d.getUTCDate()} ${months[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export const SUPER_T_ERRORS = {
  GATE_FULL: 'SUPER_T_GATE_FULL',
  GATE_STARTED: 'SUPER_T_GATE_STARTED',
  NOT_CLAN_GATE: 'SUPER_T_NOT_CLAN_GATE',
  NOT_CLAN_MEMBER: 'SUPER_T_NOT_CLAN_MEMBER',
  NOT_STARTED: 'SUPER_T_NOT_STARTED',
  WEEK_OVER: 'SUPER_T_WEEK_OVER',
  GATE_EMPTY: 'SUPER_T_GATE_EMPTY',
  NOT_THIS_WEEK: 'SUPER_T_NOT_THIS_WEEK',
} as const;

export type SuperTError = (typeof SUPER_T_ERRORS)[keyof typeof SUPER_T_ERRORS];

export const SUPER_T_ERROR_MESSAGES: Record<SuperTError, string> = {
  SUPER_T_GATE_FULL: `A gate takes at most ${SUPER_T_GATE_CAPACITY} people.`,
  SUPER_T_GATE_STARTED: 'This gate has started, so it can no longer be changed.',
  SUPER_T_NOT_CLAN_GATE: 'This gate belongs to another clan.',
  SUPER_T_NOT_CLAN_MEMBER: 'Only verified members of this clan can be given a gate.',
  SUPER_T_NOT_STARTED: 'A gate can only be marked once it has started.',
  SUPER_T_WEEK_OVER: "This week's Super T is over, so the record is final.",
  SUPER_T_GATE_EMPTY: 'Nobody was given this gate, so it is already recorded as not observed.',
  SUPER_T_NOT_THIS_WEEK: "Only the coming Super T's gates can be assigned.",
};

/** The message for a Super T error code inside a thrown error, or null. */
export function superTErrorMessage(error: unknown): string | null {
  const text = error instanceof Error ? error.message : String(error ?? '');
  const code = Object.values(SUPER_T_ERRORS).find((c) => text.includes(c));
  return code ? SUPER_T_ERROR_MESSAGES[code] : null;
}
