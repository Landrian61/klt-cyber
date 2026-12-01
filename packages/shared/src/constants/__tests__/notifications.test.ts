import { describe, expect, it } from 'vitest';
import { ROLE_TYPES } from '../../enums/roles';
import {
  MUTE_CATEGORIES,
  MUTE_CATEGORY_COPY,
  NOTIFICATION_CATALOGUE,
  NOTIFICATION_CHANNELS,
  NOTIFICATION_KINDS,
  type MuteCategory,
  type NotificationKind,
  PORTAL_WORK_COPY,
  PORTAL_WORK_TYPES,
  ROLE_COPY,
} from '../notifications';

describe('notification kinds (spec 0013, AC-18)', () => {
  // The SRS §5 catalogue runs N01 to N46. A gap or a duplicate here means a
  // notice can be stamped with a code feature 28 never maps to a category.
  it('are exactly N01 to N46, in order', () => {
    const expected = Array.from({ length: 46 }, (_, i) => `N${String(i + 1).padStart(2, '0')}`);
    expect([...NOTIFICATION_KINDS]).toEqual(expected);
  });
});

describe('ROLE_COPY (spec 0013, AC-14)', () => {
  it('covers every role type with a label and a description', () => {
    for (const roleType of ROLE_TYPES) {
      expect(ROLE_COPY[roleType].label.length).toBeGreaterThan(0);
      expect(ROLE_COPY[roleType].description.length).toBeGreaterThan(0);
    }
  });

  // Members never see the stored name of the role; the SRS calls it a delegate.
  it('names department_admin a delegate', () => {
    expect(ROLE_COPY.department_admin.label).toBe('delegate');
  });
});

describe('PORTAL_WORK_COPY (spec 0013, AC-16)', () => {
  it('covers every portal work type', () => {
    for (const type of PORTAL_WORK_TYPES) {
      expect(PORTAL_WORK_COPY[type].title.length).toBeGreaterThan(0);
      expect(PORTAL_WORK_COPY[type].body.length).toBeGreaterThan(0);
    }
  });
});

describe('NOTIFICATION_CATALOGUE (spec 0027, AC-19)', () => {
  const codes = (list: string) => list.split(' ');

  it('has an entry for every code N01 to N46', () => {
    expect(Object.keys(NOTIFICATION_CATALOGUE).sort()).toEqual([...NOTIFICATION_KINDS]);
  });

  // SRS §5, as amended in §4.5 by spec 0027 (AC-20).
  const expectedChannels: Array<[string, string[]]> = [
    ['N01 N02 N03 N39 N40 N45', []],
    ['N04 N07 N10 N25 N26 N29 N32 N34 N36 N38 N42 N43 N44', ['push', 'bell']],
    ['N05 N06 N08 N09 N11 N12 N14 N15 N16 N17 N20 N21 N24 N27 N28 N30 N35 N37 N41 N46', ['push', 'inApp']],
    ['N13 N22', ['push', 'inApp', 'bell']],
    ['N18 N19 N23 N31 N33', ['push']],
  ];

  it.each(expectedChannels)('gives %s the channels %j', (list, channels) => {
    for (const code of codes(list)) {
      expect([...NOTIFICATION_CATALOGUE[code as NotificationKind].channels]).toEqual(channels);
    }
  });

  it('covers every code exactly once in the channel table above', () => {
    const listed = expectedChannels.flatMap(([list]) => codes(list)).sort();
    expect(listed).toEqual([...NOTIFICATION_KINDS]);
  });

  const expectedCategories: Record<string, MuteCategory> = {
    N09: 'mentorship',
    N14: 'group_messages',
    N22: 'group_messages',
    N24: 'group_messages',
    N27: 'group_messages',
    N28: 'group_messages',
    N16: 'church_events',
    N17: 'church_events',
    N18: 'reminders',
    N19: 'reminders',
    N20: 'reminders',
    N23: 'reminders',
    N46: 'reminders',
    N21: 'announcements',
    N41: 'announcements',
    N33: 'radio_live',
    N35: 'prayer',
  };

  it('gives only the mutable codes a category, and the right one', () => {
    for (const code of NOTIFICATION_KINDS) {
      expect(NOTIFICATION_CATALOGUE[code].category).toBe(expectedCategories[code] ?? null);
    }
  });

  it('never makes account, role, Super T or portal work mutable', () => {
    for (const code of codes('N01 N02 N03 N04 N05 N06 N07 N10 N11 N12 N13 N15 N25 N26 N29 N30 N31 N32 N34 N36 N37 N38 N42 N43 N44')) {
      expect(NOTIFICATION_CATALOGUE[code as NotificationKind].category).toBeNull();
    }
  });

  it('uses every mute category at least once, and every category has copy', () => {
    const used = new Set(Object.values(NOTIFICATION_CATALOGUE).map((e) => e.category));
    for (const category of MUTE_CATEGORIES) {
      expect(used.has(category)).toBe(true);
      expect(MUTE_CATEGORY_COPY[category].title.length).toBeGreaterThan(0);
      expect(MUTE_CATEGORY_COPY[category].body.length).toBeGreaterThan(0);
    }
  });

  it('only uses known channels', () => {
    for (const entry of Object.values(NOTIFICATION_CATALOGUE)) {
      for (const channel of entry.channels) expect(NOTIFICATION_CHANNELS).toContain(channel);
    }
  });
});
