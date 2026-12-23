import { describe, expect, it } from 'vitest';
import {
  SUPER_T_ERRORS,
  hourLabel,
  superTClanIndexForSlot,
  superTDeadline,
  superTErrorMessage,
  superTGateEnd,
  superTGateLabel,
  superTGateStart,
  superTShiftWeek,
  superTSlotsForClanIndex,
  superTWeekEnd,
  superTWeekKey,
  superTWeekLabel,
} from '../superT';

// Kampala wall clock as a UTC instant (UTC+3, no DST).
const kla = (y: number, m: number, d: number, h: number, min = 0) =>
  Date.UTC(y, m - 1, d, h - 3, min);

// 2026-12-29 is a Tuesday.
const WEEK = '2026-12-29';

describe('Super T plan (spec 0031, AC-13)', () => {
  it('starts gate 0 at Tuesday 6AM Kampala and gate 23 at Wednesday 5AM', () => {
    expect(superTGateStart(WEEK, 0)).toBe(kla(2026, 12, 29, 6));
    expect(superTGateEnd(WEEK, 0)).toBe(kla(2026, 12, 29, 7));
    expect(superTGateStart(WEEK, 23)).toBe(kla(2026, 12, 30, 5));
    expect(superTWeekEnd(WEEK)).toBe(kla(2026, 12, 30, 6));
  });

  it('puts the deadline on the Monday before at 4PM', () => {
    expect(superTDeadline(WEEK)).toBe(kla(2026, 12, 28, 16));
  });

  it('gives each of 12 clans two gates 12 hours apart, Reuben first', () => {
    expect(superTSlotsForClanIndex(0, 12)).toEqual([0, 12]);
    expect(superTSlotsForClanIndex(11, 12)).toEqual([11, 23]);
    expect(superTClanIndexForSlot(13, 12)).toBe(1);
    expect(superTClanIndexForSlot(5, 0)).toBe(-1);
    expect(superTSlotsForClanIndex(-1, 12)).toEqual([]);
  });

  it('turns the week over at Wednesday 6AM, not at midnight', () => {
    // Sunday before: the coming Tuesday.
    expect(superTWeekKey(kla(2026, 12, 27, 13))).toBe(WEEK);
    // During the Super T, past midnight: still this week.
    expect(superTWeekKey(kla(2026, 12, 30, 5, 59))).toBe(WEEK);
    // Wednesday 6AM: next week.
    expect(superTWeekKey(kla(2026, 12, 30, 6))).toBe('2027-01-05');
    // Tuesday 5AM, before it starts: this Tuesday.
    expect(superTWeekKey(kla(2026, 12, 29, 5))).toBe(WEEK);
    // Late Monday night in Kampala is still Monday, even though UTC agrees.
    expect(superTWeekKey(kla(2026, 12, 28, 23, 30))).toBe(WEEK);
  });

  it('shifts weeks across a year end', () => {
    expect(superTShiftWeek(WEEK, 1)).toBe('2026-12-22');
    expect(superTShiftWeek(WEEK, -1)).toBe('2027-01-05');
  });

  it('labels hours and gates in plain words', () => {
    expect(hourLabel(0)).toBe('12AM');
    expect(hourLabel(12)).toBe('12PM');
    expect(hourLabel(13)).toBe('1PM');
    expect(superTGateLabel(0)).toBe('Tuesday 6AM to 7AM');
    expect(superTGateLabel(17)).toBe('Tuesday 11PM to 12AM');
    expect(superTGateLabel(18)).toBe('Wednesday 12AM to 1AM');
    expect(superTWeekLabel(WEEK)).toBe('Tue 29 Dec 2026');
  });

  it('maps an error code inside a thrown error to its message', () => {
    expect(superTErrorMessage(new Error(`Uncaught Error: ${SUPER_T_ERRORS.GATE_FULL}`))).toMatch(
      /at most 2/
    );
    expect(superTErrorMessage(new Error('something else'))).toBeNull();
  });
});
