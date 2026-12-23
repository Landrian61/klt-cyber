import { KAMPALA_UTC_OFFSET_MS } from './weeklyPrograms';

/**
 * Pastoral's portal (spec 0029). Small pure pieces the Convex functions and
 * the portal both use, so the warning the dashboard shows and the warning the
 * Themes section shows can never disagree.
 */

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

/**
 * The first instant of next month in Kampala, and its name ("January 2027"),
 * for the "next month has no theme" check (AC-5). Midnight means midnight in
 * Kampala, not in the viewer's zone, so a browser in London gets the church's
 * month.
 */
export function kampalaNextMonth(now: number): { startsAt: number; label: string } {
  const shifted = new Date(now + KAMPALA_UTC_OFFSET_MS);
  // Date.UTC rolls month 12 over into January of the next year on its own.
  const startUtc = Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth() + 1, 1);
  const start = new Date(startUtc);
  return {
    startsAt: startUtc - KAMPALA_UTC_OFFSET_MS,
    label: `${MONTH_NAMES[start.getUTCMonth()]} ${start.getUTCFullYear()}`,
  };
}

/** The warning both surfaces show when next month has no monthly theme (AC-5). */
export function nextMonthThemeWarning(label: string): string {
  return `Next month has no theme yet. Add one for ${label}.`;
}

/** How far back the Pastoral dashboard's inbox and listening cards look (AC-20). */
export const PASTORAL_DASHBOARD_WINDOW_DAYS = 7;
