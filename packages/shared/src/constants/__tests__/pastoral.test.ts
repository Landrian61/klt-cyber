import { describe, expect, it } from 'vitest';
import { kampalaNextMonth, nextMonthThemeWarning } from '../pastoral';

// Spec 0029, AC-5
describe('kampalaNextMonth', () => {
  it('names next month and starts at Kampala midnight', () => {
    const now = Date.UTC(2026, 11, 23, 12, 0, 0); // 23 Dec, 3pm Kampala
    expect(kampalaNextMonth(now)).toEqual({
      startsAt: Date.UTC(2026, 11, 31, 21, 0, 0), // 1 Jan 00:00 Kampala
      label: 'January 2027',
    });
  });

  it('uses the Kampala month near a month boundary', () => {
    // 31 Jan 22:00 UTC is already 1 Feb 01:00 in Kampala, so next is March.
    const now = Date.UTC(2027, 0, 31, 22, 0, 0);
    expect(kampalaNextMonth(now).label).toBe('March 2027');
  });

  it('words the warning with the month', () => {
    expect(nextMonthThemeWarning('January 2027')).toBe('Next month has no theme yet. Add one for January 2027.');
  });
});
