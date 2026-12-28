// Radio Insights (spec 0032, SRS RI1): the filters, the range rules and the
// one pure function that turns listening stretches and a few facts about the
// people in them into totals. The backend runs it and sends back only its
// result, which holds totals and labels and never a person (AC-16).
//
// Kampala is UTC+3 all year with no daylight saving, so a Kampala hour starts
// on a UTC hour boundary and an hour bucket is plain arithmetic.

import { AGE_BRACKETS, SEX, USER_ROLES, type AgeBracket, type Sex, type UserRole } from '../enums/user';
import { addDaysToDateKey, isValidDateKey } from '../schemas/dateKey';
import { daysInRange, VISITOR_AGE_BRACKET_LABELS, VISITOR_SEX_LABELS } from './hospitality';
import {
  superTClanIndexForSlot,
  superTGateStart,
  SUPER_T_SLOTS,
} from './superT';

const HOUR_MS = 60 * 60 * 1000;
const KAMPALA_OFFSET_MS = 3 * HOUR_MS;

/** A breakdown row with fewer listeners than this shows no numbers (AC-9). */
export const RADIO_INSIGHTS_MIN_GROUP = 3;
/** The range the page opens on, ending today (AC-3). */
export const RADIO_INSIGHTS_DEFAULT_DAYS = 30;
/** The longest range allowed (AC-3; rationale, decision 4). */
export const RADIO_INSIGHTS_MAX_DAYS = 366;

/** The membership filter's values: the account's role (rationale, decision 6). */
export const RADIO_INSIGHTS_MEMBERSHIP_LABELS: Record<UserRole, string> = {
  visitor: 'Visitor',
  member: 'Member',
};

export const RADIO_INSIGHTS_GENDER_LABELS: Record<Sex, string> = VISITOR_SEX_LABELS;
export const RADIO_INSIGHTS_AGE_LABELS: Record<AgeBracket, string> = VISITOR_AGE_BRACKET_LABELS;

/** Row labels for people with no value in a breakdown (AC-8). */
export const RADIO_INSIGHTS_NONE_LABELS = {
  clan: 'No clan',
  gender: 'Gender not given',
  age: 'Age not given',
  department: 'No department',
} as const;

export const RADIO_INSIGHTS_HIDDEN_LABEL = `Fewer than ${RADIO_INSIGHTS_MIN_GROUP} listeners`;

// -- Filters ------------------------------------------------------------------

/**
 * Everything the page lets someone choose (AC-3). `program` is a program key:
 * `program:<id>` for a program, `oneoff:<name>` for a one-off broadcast.
 */
export interface RadioInsightsFilters {
  from: string;
  to: string;
  program?: string;
  clanId?: string;
  sex?: Sex;
  ageBracket?: AgeBracket;
  departmentId?: string;
  membership?: UserRole;
}

export const RADIO_INSIGHTS_RANGE_ERRORS = {
  INVALID: 'RADIO_INSIGHTS_RANGE_INVALID',
  ORDER: 'RADIO_INSIGHTS_RANGE_ORDER',
  FUTURE: 'RADIO_INSIGHTS_RANGE_FUTURE',
  TOO_LONG: 'RADIO_INSIGHTS_RANGE_TOO_LONG',
} as const;
export type RadioInsightsRangeError =
  (typeof RADIO_INSIGHTS_RANGE_ERRORS)[keyof typeof RADIO_INSIGHTS_RANGE_ERRORS];

export const RADIO_INSIGHTS_RANGE_ERROR_MESSAGES: Record<RadioInsightsRangeError, string> = {
  RADIO_INSIGHTS_RANGE_INVALID: 'Choose a real start and end date.',
  RADIO_INSIGHTS_RANGE_ORDER: 'The start date must be on or before the end date.',
  RADIO_INSIGHTS_RANGE_FUTURE: 'The end date cannot be after today.',
  RADIO_INSIGHTS_RANGE_TOO_LONG: `Choose a range of ${RADIO_INSIGHTS_MAX_DAYS} days or fewer.`,
};

/** Why a range is not allowed, or null when it is (AC-3). */
export function radioInsightsRangeError(
  from: string,
  to: string,
  today: string
): RadioInsightsRangeError | null {
  if (!isValidDateKey(from) || !isValidDateKey(to)) return RADIO_INSIGHTS_RANGE_ERRORS.INVALID;
  if (from > to) return RADIO_INSIGHTS_RANGE_ERRORS.ORDER;
  if (to > today) return RADIO_INSIGHTS_RANGE_ERRORS.FUTURE;
  if (daysInRange(from, to) > RADIO_INSIGHTS_MAX_DAYS) return RADIO_INSIGHTS_RANGE_ERRORS.TOO_LONG;
  return null;
}

/** The page's opening range: the last 30 days, ending today (AC-3). */
export function defaultRadioInsightsRange(today: string): { from: string; to: string } {
  return { from: addDaysToDateKey(today, -(RADIO_INSIGHTS_DEFAULT_DAYS - 1)), to: today };
}

/** The period of the same length just before the range (AC-6). */
export function previousRadioInsightsRange(from: string, to: string): { from: string; to: string } {
  const days = daysInRange(from, to);
  return { from: addDaysToDateKey(from, -days), to: addDaysToDateKey(from, -1) };
}

/** The instant Kampala midnight starts on a day key. */
export function kampalaKeyStart(key: string): number {
  return Date.parse(`${key}T00:00:00Z`) - KAMPALA_OFFSET_MS;
}

/** The instants a range covers: from its first midnight to the midnight after its end. */
export function radioInsightsRangeWindow(from: string, to: string): { start: number; end: number } {
  return { start: kampalaKeyStart(from), end: kampalaKeyStart(addDaysToDateKey(to, 1)) };
}

/** The Tuesdays (Super T week keys) inside a range (AC-12). */
export function superTWeekKeysInRange(from: string, to: string): string[] {
  const keys: string[] = [];
  const first = new Date(`${from}T00:00:00Z`);
  const shift = (2 - first.getUTCDay() + 7) % 7; // 2 is Tuesday
  for (let key = addDaysToDateKey(from, shift); key <= to; key = addDaysToDateKey(key, 7)) {
    keys.push(key);
  }
  return keys;
}

const FILTER_PARAM_KEYS = ['program', 'clanId', 'sex', 'ageBracket', 'departmentId', 'membership'] as const;

/** The filters as page address parameters, so a link and the PDF match (AC-3). */
export function radioInsightsFiltersToParams(filters: RadioInsightsFilters): URLSearchParams {
  const params = new URLSearchParams({ from: filters.from, to: filters.to });
  for (const key of FILTER_PARAM_KEYS) {
    const value = filters[key];
    if (value) params.set(key, value);
  }
  return params;
}

/**
 * The filters read back from page address parameters. Anything unknown is
 * dropped to "All"; a missing range falls back to the default.
 */
export function radioInsightsFiltersFromParams(
  params: { get(name: string): string | null },
  today: string
): RadioInsightsFilters {
  const fallback = defaultRadioInsightsRange(today);
  const from = params.get('from') ?? fallback.from;
  const to = params.get('to') ?? fallback.to;
  const filters: RadioInsightsFilters = { from, to };
  const program = params.get('program');
  if (program && /^(program|oneoff):.+/.test(program)) filters.program = program;
  const clanId = params.get('clanId');
  if (clanId) filters.clanId = clanId;
  const sex = params.get('sex');
  if (sex && (SEX as readonly string[]).includes(sex)) filters.sex = sex as Sex;
  const age = params.get('ageBracket');
  if (age && (AGE_BRACKETS as readonly string[]).includes(age)) filters.ageBracket = age as AgeBracket;
  const departmentId = params.get('departmentId');
  if (departmentId) filters.departmentId = departmentId;
  const membership = params.get('membership');
  if (membership && (USER_ROLES as readonly string[]).includes(membership)) {
    filters.membership = membership as UserRole;
  }
  return filters;
}

/** The program filter key of a broadcast (AC-7). */
export function radioInsightsProgramKey(broadcast: {
  programId?: string | null;
  oneOffName?: string | null;
}): string {
  return broadcast.programId ? `program:${broadcast.programId}` : `oneoff:${broadcast.oneOffName ?? ''}`;
}

// -- People --------------------------------------------------------------------

/** Age in whole years on a Kampala day, from a birth date (AC-8). */
export function ageOn(
  birth: { year: number; month?: number; day?: number },
  onKey: string
): number {
  const [y, m, d] = onKey.split('-').map(Number) as [number, number, number];
  let age = y - birth.year;
  if (birth.month !== undefined && birth.day !== undefined) {
    if (m < birth.month || (m === birth.month && d < birth.day)) age -= 1;
  }
  return age;
}

/** The church's age group for an age (AC-8). */
export function ageBracketFor(age: number): AgeBracket {
  if (age <= 12) return '0-12';
  if (age <= 19) return '13-19';
  if (age <= 35) return '20-35';
  return '36+';
}

// -- The counting --------------------------------------------------------------

export interface RadioInsightsBroadcast {
  id: string;
  startsAt: number;
  programKey: string;
  programName: string;
  oneOff: boolean;
  isSuperT: boolean;
}

export interface RadioInsightsStretch {
  userId: string;
  broadcastId: string;
  startedAt: number;
  seconds: number;
}

export interface RadioInsightsPerson {
  userId: string;
  clanId: string | null;
  sex: Sex | null;
  birth: { year: number; month?: number; day?: number } | null;
  membership: UserRole | null;
  departmentIds: string[];
}

export interface RadioInsightsGateRow {
  weekKey: string;
  slot: number;
  clanId: string;
  outcome: 'observed' | 'not_observed' | null;
}

export interface RadioInsightsInput {
  filters: RadioInsightsFilters;
  /** Broadcasts starting in the range or in the period before it. */
  broadcasts: RadioInsightsBroadcast[];
  /** Every stretch on those broadcasts. */
  stretches: RadioInsightsStretch[];
  /** The people in those stretches. Someone missing here has no facts. */
  people: RadioInsightsPerson[];
  /** Every clan, in the church's clan order (the Super T plan reads it). */
  clans: { id: string; name: string }[];
  departments: { id: string; name: string }[];
  /** Super T rows for the Tuesdays in the range. */
  gates: RadioInsightsGateRow[];
  /** City totals for the range, summed per city. */
  cities: { city: string; seconds: number }[];
}

export interface RadioInsightsTotals {
  seconds: number;
  listeners: number;
  averageSeconds: number;
}

export type RadioInsightsChange = { kind: 'new' } | { kind: 'percent'; value: number };

export interface RadioInsightsRow {
  key: string;
  label: string;
  /** True when fewer than RADIO_INSIGHTS_MIN_GROUP listeners; numbers are then 0. */
  hidden: boolean;
  seconds: number;
  listeners: number;
}

export interface RadioInsightsReport {
  from: string;
  to: string;
  previous: { from: string; to: string };
  totals: RadioInsightsTotals;
  previousTotals: RadioInsightsTotals;
  change: { seconds: RadioInsightsChange; listeners: RadioInsightsChange; averageSeconds: RadioInsightsChange };
  programs: { key: string; name: string; oneOff: boolean; seconds: number; listeners: number }[];
  byClan: RadioInsightsRow[];
  byGender: RadioInsightsRow[];
  byAge: RadioInsightsRow[];
  byDepartment: RadioInsightsRow[];
  days: { dateKey: string; seconds: number; listeners: number }[];
  /** heatmap[weekday][hour] in seconds; weekday 0 is Sunday, Kampala time. */
  heatmap: number[][];
  superT: {
    weekKeys: string[];
    clans: {
      clanId: string;
      name: string;
      gates: number;
      observed: number;
      notObserved: number;
      seconds: number;
      listeners: number;
    }[];
  };
  cities: { city: string; seconds: number }[];
}

/** The change from one figure to the next, as a whole percentage (AC-6). */
export function radioInsightsChange(current: number, previous: number): RadioInsightsChange {
  if (previous <= 0) return current > 0 ? { kind: 'new' } : { kind: 'percent', value: 0 };
  return { kind: 'percent', value: Math.round(((current - previous) / previous) * 100) };
}

/**
 * A stretch's seconds, spread evenly from when it started, cut at each hour
 * boundary (AC-17). Each piece is `[hourStart, seconds]`.
 */
export function spreadStretch(startedAt: number, seconds: number): [number, number][] {
  const pieces: [number, number][] = [];
  if (seconds <= 0) return pieces;
  let at = startedAt;
  const end = startedAt + seconds * 1000;
  while (at < end) {
    const hourStart = Math.floor(at / HOUR_MS) * HOUR_MS;
    const pieceEnd = Math.min(end, hourStart + HOUR_MS);
    pieces.push([hourStart, (pieceEnd - at) / 1000]);
    at = pieceEnd;
  }
  return pieces;
}

/** Whether a person passes the five person filters (AC-4). */
function personMatches(
  person: RadioInsightsPerson | undefined,
  filters: RadioInsightsFilters,
  ageOnKey: string
): boolean {
  const { clanId, sex, ageBracket, departmentId, membership } = filters;
  if (!clanId && !sex && !ageBracket && !departmentId && !membership) return true;
  if (!person) return false;
  if (clanId && person.clanId !== clanId) return false;
  if (sex && person.sex !== sex) return false;
  if (membership && person.membership !== membership) return false;
  if (departmentId && !person.departmentIds.includes(departmentId)) return false;
  if (ageBracket) {
    if (!person.birth) return false;
    if (ageBracketFor(ageOn(person.birth, ageOnKey)) !== ageBracket) return false;
  }
  return true;
}

class Tally {
  seconds = 0;
  users = new Set<string>();
  add(userId: string, seconds: number) {
    this.seconds += seconds;
    this.users.add(userId);
  }
}

function totalsOf(tally: Tally): RadioInsightsTotals {
  const listeners = tally.users.size;
  return {
    seconds: Math.round(tally.seconds),
    listeners,
    averageSeconds: listeners === 0 ? 0 : Math.round(tally.seconds / listeners),
  };
}

function rowsOf(
  tallies: Map<string, Tally>,
  label: (key: string) => string
): RadioInsightsRow[] {
  return [...tallies.entries()]
    .map(([key, t]) => {
      const hidden = t.users.size < RADIO_INSIGHTS_MIN_GROUP;
      return {
        key,
        label: label(key),
        hidden,
        seconds: hidden ? 0 : Math.round(t.seconds),
        listeners: hidden ? 0 : t.users.size,
      };
    })
    .sort((a, b) => Number(a.hidden) - Number(b.hidden) || b.seconds - a.seconds || a.label.localeCompare(b.label));
}

function bump(map: Map<string, Tally>, key: string, userId: string, seconds: number) {
  let tally = map.get(key);
  if (!tally) {
    tally = new Tally();
    map.set(key, tally);
  }
  tally.add(userId, seconds);
}

const NONE = '__none__';

/** The whole report from raw stretches and people (AC-6 to AC-13, AC-17). */
export function buildRadioInsights(input: RadioInsightsInput): RadioInsightsReport {
  const { filters } = input;
  const range = radioInsightsRangeWindow(filters.from, filters.to);
  const previous = previousRadioInsightsRange(filters.from, filters.to);
  const prevWindow = radioInsightsRangeWindow(previous.from, previous.to);
  const people = new Map(input.people.map((p) => [p.userId, p]));
  const broadcasts = new Map(input.broadcasts.map((b) => [b.id, b]));
  const clanNames = new Map(input.clans.map((c) => [c.id, c.name]));
  const deptNames = new Map(input.departments.map((d) => [d.id, d.name]));

  const current = new Tally();
  const before = new Tally();
  const programs = new Map<string, Tally>();
  const programInfo = new Map<string, { name: string; oneOff: boolean }>();
  const byClan = new Map<string, Tally>();
  const byGender = new Map<string, Tally>();
  const byAge = new Map<string, Tally>();
  const byDepartment = new Map<string, Tally>();
  const days = new Map<string, Tally>();
  const heatmap = Array.from({ length: 7 }, () => new Array<number>(24).fill(0));
  const gateListening = new Map<string, Tally>(); // by clanId

  const weekKeys = superTWeekKeysInRange(filters.from, filters.to);
  const weekSet = new Set(weekKeys);

  for (const stretch of input.stretches) {
    const broadcast = broadcasts.get(stretch.broadcastId);
    if (!broadcast || stretch.seconds <= 0) continue;
    const inRange = broadcast.startsAt >= range.start && broadcast.startsAt < range.end;
    const inPrevious = broadcast.startsAt >= prevWindow.start && broadcast.startsAt < prevWindow.end;
    if (!inRange && !inPrevious) continue;
    const person = people.get(stretch.userId);
    const ageKey = inRange ? filters.to : previous.to;
    if (!personMatches(person, filters, ageKey)) continue;

    // Super T listening ignores the program filter (AC-12).
    if (inRange && broadcast.isSuperT && input.clans.length > 0) {
      for (const [hourStart, seconds] of spreadStretch(stretch.startedAt, stretch.seconds)) {
        const tuesday = new Date(hourStart - 6 * HOUR_MS + KAMPALA_OFFSET_MS);
        if (tuesday.getUTCDay() !== 2) continue;
        const weekKey = tuesday.toISOString().slice(0, 10);
        if (!weekSet.has(weekKey)) continue;
        const slot = Math.round((hourStart - superTGateStart(weekKey, 0)) / HOUR_MS);
        if (slot < 0 || slot >= SUPER_T_SLOTS) continue;
        const clan = input.clans[superTClanIndexForSlot(slot, input.clans.length)];
        if (!clan) continue;
        if (filters.clanId && filters.clanId !== clan.id) continue;
        bump(gateListening, clan.id, stretch.userId, seconds);
      }
    }

    if (filters.program && broadcast.programKey !== filters.program) continue;

    if (inPrevious) {
      before.add(stretch.userId, stretch.seconds);
      continue;
    }

    current.add(stretch.userId, stretch.seconds);
    bump(programs, broadcast.programKey, stretch.userId, stretch.seconds);
    programInfo.set(broadcast.programKey, { name: broadcast.programName, oneOff: broadcast.oneOff });

    bump(byClan, person?.clanId ?? NONE, stretch.userId, stretch.seconds);
    bump(byGender, person?.sex ?? NONE, stretch.userId, stretch.seconds);
    bump(
      byAge,
      person?.birth ? ageBracketFor(ageOn(person.birth, filters.to)) : NONE,
      stretch.userId,
      stretch.seconds
    );
    const depts = person?.departmentIds.length ? person.departmentIds : [NONE];
    for (const dept of depts) bump(byDepartment, dept, stretch.userId, stretch.seconds);

    const startKey = kampalaKey(broadcast.startsAt);
    for (const [hourStart, seconds] of spreadStretch(stretch.startedAt, stretch.seconds)) {
      const local = new Date(hourStart + KAMPALA_OFFSET_MS);
      heatmap[local.getUTCDay()]![local.getUTCHours()]! += seconds;
      let dayKey = local.toISOString().slice(0, 10);
      if (dayKey < filters.from || dayKey > filters.to) dayKey = startKey;
      bump(days, dayKey, stretch.userId, seconds);
    }
  }

  const totals = totalsOf(current);
  const previousTotals = totalsOf(before);

  const dayList: RadioInsightsReport['days'] = [];
  for (let key = filters.from; key <= filters.to; key = addDaysToDateKey(key, 1)) {
    const tally = days.get(key);
    dayList.push({ dateKey: key, seconds: Math.round(tally?.seconds ?? 0), listeners: tally?.users.size ?? 0 });
  }

  // Super T observation: the recorded outcomes for the range's Tuesdays (AC-12).
  const outcome = new Map<string, { gates: number; observed: number; notObserved: number }>();
  for (const gate of input.gates) {
    if (!weekSet.has(gate.weekKey) || !gate.outcome) continue;
    if (filters.clanId && gate.clanId !== filters.clanId) continue;
    const row = outcome.get(gate.clanId) ?? { gates: 0, observed: 0, notObserved: 0 };
    row.gates += 1;
    if (gate.outcome === 'observed') row.observed += 1;
    else row.notObserved += 1;
    outcome.set(gate.clanId, row);
  }
  const superTClans = input.clans
    .filter((c) => !filters.clanId || c.id === filters.clanId)
    .map((c) => {
      const o = outcome.get(c.id) ?? { gates: 0, observed: 0, notObserved: 0 };
      const listening = gateListening.get(c.id);
      return {
        clanId: c.id,
        name: c.name,
        ...o,
        seconds: Math.round(listening?.seconds ?? 0),
        listeners: listening?.users.size ?? 0,
      };
    });

  return {
    from: filters.from,
    to: filters.to,
    previous,
    totals,
    previousTotals,
    change: {
      seconds: radioInsightsChange(totals.seconds, previousTotals.seconds),
      listeners: radioInsightsChange(totals.listeners, previousTotals.listeners),
      averageSeconds: radioInsightsChange(totals.averageSeconds, previousTotals.averageSeconds),
    },
    programs: [...programs.entries()]
      .map(([key, t]) => ({
        key,
        name: programInfo.get(key)?.name ?? '',
        oneOff: programInfo.get(key)?.oneOff ?? false,
        seconds: Math.round(t.seconds),
        listeners: t.users.size,
      }))
      .sort((a, b) => b.seconds - a.seconds || b.listeners - a.listeners || a.name.localeCompare(b.name)),
    byClan: rowsOf(byClan, (k) => (k === NONE ? RADIO_INSIGHTS_NONE_LABELS.clan : clanNames.get(k) ?? RADIO_INSIGHTS_NONE_LABELS.clan)),
    byGender: rowsOf(byGender, (k) =>
      k === NONE ? RADIO_INSIGHTS_NONE_LABELS.gender : RADIO_INSIGHTS_GENDER_LABELS[k as Sex]
    ),
    byAge: rowsOf(byAge, (k) => (k === NONE ? RADIO_INSIGHTS_NONE_LABELS.age : RADIO_INSIGHTS_AGE_LABELS[k as AgeBracket])),
    byDepartment: rowsOf(byDepartment, (k) =>
      k === NONE ? RADIO_INSIGHTS_NONE_LABELS.department : deptNames.get(k) ?? RADIO_INSIGHTS_NONE_LABELS.department
    ),
    days: dayList,
    heatmap: heatmap.map((row) => row.map((s) => Math.round(s))),
    superT: { weekKeys, clans: superTClans },
    cities: [...input.cities]
      .filter((c) => c.seconds > 0)
      .sort((a, b) => b.seconds - a.seconds || a.city.localeCompare(b.city)),
  };
}

function kampalaKey(instant: number): string {
  return new Date(instant + KAMPALA_OFFSET_MS).toISOString().slice(0, 10);
}

/** Hours with one decimal, for display: 5400 seconds is "1.5". */
export function radioInsightsHours(seconds: number): string {
  const hours = seconds / 3600;
  return hours >= 100 ? Math.round(hours).toLocaleString('en-US') : hours.toFixed(1);
}

/**
 * Each city's share of all city listening in the range, as a whole percent
 * label ("38%"), or "<1%" for a city that listened but rounds to nothing.
 * The city list is the whole "Where people listen" section (spec 0032,
 * AC-13, AC-14: no map), so the share stands in for a map's sense of scale.
 * Shares are of every city in the range, including ones past the list's limit.
 */
export function radioInsightsCityShares(
  cities: readonly { city: string; seconds: number }[],
): Map<string, string> {
  const total = cities.reduce((sum, c) => sum + Math.max(0, c.seconds), 0);
  const shares = new Map<string, string>();
  for (const c of cities) {
    if (total === 0 || c.seconds <= 0) {
      shares.set(c.city, '0%');
      continue;
    }
    const percent = (c.seconds / total) * 100;
    shares.set(c.city, percent < 1 ? '<1%' : `${Math.round(percent)}%`);
  }
  return shares;
}

/** Minutes and hours for an average: "45 min" or "1 h 20 min". */
export function radioInsightsDuration(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}
