import { describe, expect, it } from 'vitest';
import {
  ageBracketFor,
  ageOn,
  buildRadioInsights,
  defaultRadioInsightsRange,
  kampalaKeyStart,
  previousRadioInsightsRange,
  radioInsightsChange,
  radioInsightsDuration,
  radioInsightsFiltersFromParams,
  radioInsightsFiltersToParams,
  radioInsightsHours,
  radioInsightsCityShares,
  radioInsightsProgramKey,
  radioInsightsRangeError,
  spreadStretch,
  superTWeekKeysInRange,
  type RadioInsightsInput,
  type RadioInsightsPerson,
} from '../radioInsights';
import { superTGateStart } from '../superT';

const HOUR = 3_600_000;
const at = (key: string, hour: number, minute = 0) =>
  kampalaKeyStart(key) + hour * HOUR + minute * 60_000;

function person(userId: string, over: Partial<RadioInsightsPerson> = {}): RadioInsightsPerson {
  return {
    userId,
    clanId: 'judah',
    sex: 'female',
    birth: { year: 1990 },
    membership: 'member',
    departmentIds: [],
    ...over,
  };
}

const clans = [
  { id: 'reuben', name: 'Reuben' },
  { id: 'judah', name: 'Judah' },
];

function input(over: Partial<RadioInsightsInput> = {}): RadioInsightsInput {
  return {
    filters: { from: '2026-12-01', to: '2026-12-10' },
    broadcasts: [
      { id: 'b1', startsAt: at('2026-12-02', 8), programKey: 'program:p1', programName: 'Morning Glory', oneOff: false, isSuperT: false },
      { id: 'b2', startsAt: at('2026-12-03', 20), programKey: 'oneoff:Crusade', programName: 'Crusade', oneOff: true, isSuperT: false },
      { id: 'old', startsAt: at('2026-11-25', 8), programKey: 'program:p1', programName: 'Morning Glory', oneOff: false, isSuperT: false },
    ],
    stretches: [],
    people: [],
    clans,
    departments: [
      { id: 'media', name: 'Media' },
      { id: 'pastoral', name: 'Pastoral' },
    ],
    gates: [],
    cities: [],
    ...over,
  };
}

describe('range rules', () => {
  it('accepts a normal range and refuses bad ones', () => {
    expect(radioInsightsRangeError('2026-12-01', '2026-12-10', '2026-12-23')).toBeNull();
    expect(radioInsightsRangeError('2026-13-01', '2026-12-10', '2026-12-23')).toBe('RADIO_INSIGHTS_RANGE_INVALID');
    expect(radioInsightsRangeError('2026-12-11', '2026-12-10', '2026-12-23')).toBe('RADIO_INSIGHTS_RANGE_ORDER');
    expect(radioInsightsRangeError('2026-12-01', '2026-12-24', '2026-12-23')).toBe('RADIO_INSIGHTS_RANGE_FUTURE');
    expect(radioInsightsRangeError('2025-12-01', '2026-12-10', '2026-12-23')).toBe('RADIO_INSIGHTS_RANGE_TOO_LONG');
    expect(radioInsightsRangeError('2025-12-23', '2026-12-23', '2026-12-23')).toBeNull(); // 366 days
  });

  it('defaults to the last 30 days and finds the period before', () => {
    expect(defaultRadioInsightsRange('2026-12-23')).toEqual({ from: '2026-11-24', to: '2026-12-23' });
    expect(previousRadioInsightsRange('2026-12-01', '2026-12-10')).toEqual({ from: '2026-11-21', to: '2026-11-30' });
  });

  it('lists the Tuesdays in a range', () => {
    expect(superTWeekKeysInRange('2026-12-01', '2026-12-15')).toEqual(['2026-12-01', '2026-12-08', '2026-12-15']);
    expect(superTWeekKeysInRange('2026-12-02', '2026-12-07')).toEqual([]);
  });

  it('round trips filters through the page address and drops junk', () => {
    const filters = { from: '2026-12-01', to: '2026-12-10', program: 'oneoff:Crusade', sex: 'male' as const, membership: 'visitor' as const };
    const params = radioInsightsFiltersToParams(filters);
    expect(radioInsightsFiltersFromParams(params, '2026-12-23')).toEqual(filters);
    const junk = new URLSearchParams({ sex: 'other', ageBracket: '99', program: 'nope', membership: 'admin' });
    expect(radioInsightsFiltersFromParams(junk, '2026-12-23')).toEqual(defaultRadioInsightsRange('2026-12-23'));
  });

  it('keys programs and one-offs', () => {
    expect(radioInsightsProgramKey({ programId: 'p1' })).toBe('program:p1');
    expect(radioInsightsProgramKey({ oneOffName: 'Crusade' })).toBe('oneoff:Crusade');
  });
});

describe('ages', () => {
  it('counts a birthday not yet reached', () => {
    expect(ageOn({ year: 2000, month: 12, day: 24 }, '2026-12-23')).toBe(25);
    expect(ageOn({ year: 2000, month: 12, day: 23 }, '2026-12-23')).toBe(26);
    expect(ageOn({ year: 2000 }, '2026-01-01')).toBe(26);
  });
  it('puts ages in the church groups', () => {
    expect([12, 13, 19, 20, 35, 36].map(ageBracketFor)).toEqual(['0-12', '13-19', '13-19', '20-35', '20-35', '36+']);
  });
});

describe('small helpers', () => {
  it('works out the change', () => {
    expect(radioInsightsChange(150, 100)).toEqual({ kind: 'percent', value: 50 });
    expect(radioInsightsChange(10, 0)).toEqual({ kind: 'new' });
    expect(radioInsightsChange(0, 0)).toEqual({ kind: 'percent', value: 0 });
  });
  it('spreads a stretch across an hour boundary', () => {
    expect(spreadStretch(at('2026-12-02', 8, 45), 1800)).toEqual([
      [at('2026-12-02', 8), 900],
      [at('2026-12-02', 9), 900],
    ]);
  });
  it('formats hours and durations', () => {
    expect(radioInsightsHours(5400)).toBe('1.5');
    expect(radioInsightsDuration(2700)).toBe('45 min');
    expect(radioInsightsDuration(4800)).toBe('1 h 20 min');
  });
});

describe('buildRadioInsights', () => {
  const three = ['u1', 'u2', 'u3'].map((u) => person(u));

  it('adds up totals, the period before and the change', () => {
    const report = buildRadioInsights(
      input({
        people: three,
        stretches: [
          { userId: 'u1', broadcastId: 'b1', startedAt: at('2026-12-02', 8), seconds: 3600 },
          { userId: 'u2', broadcastId: 'b1', startedAt: at('2026-12-02', 8), seconds: 1800 },
          { userId: 'u1', broadcastId: 'b2', startedAt: at('2026-12-03', 20), seconds: 1800 },
          { userId: 'u3', broadcastId: 'old', startedAt: at('2026-11-25', 8), seconds: 3600 },
        ],
      })
    );
    expect(report.totals).toEqual({ seconds: 7200, listeners: 2, averageSeconds: 3600 });
    expect(report.previousTotals).toEqual({ seconds: 3600, listeners: 1, averageSeconds: 3600 });
    expect(report.change.seconds).toEqual({ kind: 'percent', value: 100 });
    expect(report.programs).toEqual([
      { key: 'program:p1', name: 'Morning Glory', oneOff: false, seconds: 5400, listeners: 2 },
      { key: 'oneoff:Crusade', name: 'Crusade', oneOff: true, seconds: 1800, listeners: 1 },
    ]);
  });

  it('applies the program filter and every person filter, leaving out people with no value', () => {
    const people = [
      person('u1', { clanId: 'judah', sex: 'male', departmentIds: ['media'], membership: 'member', birth: { year: 2010 } }),
      person('u2', { clanId: 'reuben', sex: 'female', membership: 'visitor', birth: null }),
      // u3 has no profile at all
    ];
    const stretches = ['u1', 'u2', 'u3'].map((u) => ({ userId: u, broadcastId: 'b1', startedAt: at('2026-12-02', 8), seconds: 600 }));
    const run = (f: object) =>
      buildRadioInsights(input({ people, stretches, filters: { from: '2026-12-01', to: '2026-12-10', ...f } })).totals.listeners;
    expect(run({})).toBe(3);
    expect(run({ program: 'oneoff:Crusade' })).toBe(0);
    expect(run({ clanId: 'judah' })).toBe(1);
    expect(run({ sex: 'female' })).toBe(1);
    expect(run({ membership: 'visitor' })).toBe(1);
    expect(run({ departmentId: 'media' })).toBe(1);
    expect(run({ ageBracket: '13-19' })).toBe(1);
    expect(run({ ageBracket: '36+' })).toBe(0);
    expect(run({ clanId: 'judah', sex: 'female' })).toBe(0);
  });

  it('breaks listening down, counts a person in each department and hides small rows', () => {
    const people = [
      person('a', { departmentIds: ['media', 'pastoral'] }),
      person('b', { departmentIds: ['media'] }),
      person('c', { departmentIds: ['media'] }),
      person('d', { clanId: 'reuben', sex: 'male', birth: null }),
    ];
    const stretches = people.map((p) => ({ userId: p.userId, broadcastId: 'b1', startedAt: at('2026-12-02', 8), seconds: 600 }));
    const report = buildRadioInsights(input({ people, stretches }));
    expect(report.byClan).toEqual([
      { key: 'judah', label: 'Judah', hidden: false, seconds: 1800, listeners: 3 },
      { key: 'reuben', label: 'Reuben', hidden: true, seconds: 0, listeners: 0 },
    ]);
    expect(report.byDepartment.find((r) => r.key === 'media')).toMatchObject({ listeners: 3, hidden: false });
    expect(report.byDepartment.find((r) => r.key === 'pastoral')).toMatchObject({ hidden: true, seconds: 0 });
    expect(report.byAge.find((r) => r.label === 'Age not given')).toMatchObject({ hidden: true });
    expect(report.byGender[0]).toMatchObject({ label: 'Female', listeners: 3 });
  });

  it('places listening on days and on the heatmap in Kampala time', () => {
    const report = buildRadioInsights(
      input({
        people: [person('u1')],
        stretches: [{ userId: 'u1', broadcastId: 'b1', startedAt: at('2026-12-02', 8, 30), seconds: 3600 }],
      })
    );
    expect(report.days).toHaveLength(10);
    expect(report.days.find((d) => d.dateKey === '2026-12-02')).toEqual({ dateKey: '2026-12-02', seconds: 3600, listeners: 1 });
    // 2 December 2026 is a Wednesday (3).
    expect(report.heatmap[3]![8]).toBe(1800);
    expect(report.heatmap[3]![9]).toBe(1800);
  });

  it('reports Super T outcomes and listening during each clan gate', () => {
    const superT = { id: 'st', startsAt: superTGateStart('2026-12-08', 0), programKey: 'program:st', programName: 'Super T', oneOff: false, isSuperT: true };
    const report = buildRadioInsights(
      input({
        filters: { from: '2026-12-01', to: '2026-12-10', program: 'program:p1' },
        broadcasts: [superT],
        people: [person('u1')],
        // Slot 0 is Reuben's, slot 1 Judah's (two clans).
        stretches: [{ userId: 'u1', broadcastId: 'st', startedAt: superTGateStart('2026-12-08', 0) + 30 * 60_000, seconds: 3600 }],
        gates: [
          { weekKey: '2026-12-08', slot: 0, clanId: 'reuben', outcome: 'observed' },
          { weekKey: '2026-12-08', slot: 1, clanId: 'judah', outcome: 'not_observed' },
          { weekKey: '2026-12-08', slot: 2, clanId: 'reuben', outcome: null },
          { weekKey: '2026-11-24', slot: 0, clanId: 'reuben', outcome: 'observed' },
        ],
      })
    );
    expect(report.superT.weekKeys).toEqual(['2026-12-01', '2026-12-08']);
    expect(report.superT.clans).toEqual([
      { clanId: 'reuben', name: 'Reuben', gates: 1, observed: 1, notObserved: 0, seconds: 1800, listeners: 1 },
      { clanId: 'judah', name: 'Judah', gates: 1, observed: 0, notObserved: 1, seconds: 1800, listeners: 1 },
    ]);
    // The program filter left the Super T listening out of the totals.
    expect(report.totals.seconds).toBe(0);
  });

  it('ranks cities and never puts a person in the result', () => {
    const report = buildRadioInsights(
      input({
        people: [person('secret-user')],
        stretches: [{ userId: 'secret-user', broadcastId: 'b1', startedAt: at('2026-12-02', 8), seconds: 60 }],
        cities: [
          { city: 'Kampala', seconds: 100 },
          { city: 'London', seconds: 300 },
          { city: 'Nowhere', seconds: 0 },
        ],
      })
    );
    expect(report.cities).toEqual([
      { city: 'London', seconds: 300 },
      { city: 'Kampala', seconds: 100 },
    ]);
    expect(JSON.stringify(report)).not.toContain('secret-user');
  });
});

describe('radioInsightsCityShares (spec 0032, AC-13)', () => {
  it('gives each city its whole percent of all city hours', () => {
    const shares = radioInsightsCityShares([
      { city: 'Kampala', seconds: 7200 },
      { city: 'Wakiso', seconds: 3600 },
      { city: 'London', seconds: 1200 },
    ]);
    expect(shares.get('Kampala')).toBe('60%');
    expect(shares.get('Wakiso')).toBe('30%');
    expect(shares.get('London')).toBe('10%');
  });

  it('shows a tiny city as under one percent, not zero', () => {
    const shares = radioInsightsCityShares([
      { city: 'Kampala', seconds: 100_000 },
      { city: 'Oslo', seconds: 60 },
    ]);
    expect(shares.get('Oslo')).toBe('<1%');
  });

  it('copes with no listening at all', () => {
    expect(radioInsightsCityShares([{ city: 'Gulu', seconds: 0 }]).get('Gulu')).toBe('0%');
    expect(radioInsightsCityShares([]).size).toBe(0);
  });
});
