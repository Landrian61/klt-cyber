/**
 * Home content limits and messages (spec 0029, AC-7 to AC-10).
 *
 * Home content is what the Pastoral team writes for the top of every
 * member's Home screen: the Team Leader's welcome with his photo, and the
 * church's vision and core values (SRS PS1-02, PS1-03, M2-02). The portal
 * form and the Convex mutation both read these numbers, so the two can never
 * disagree on a limit.
 */

export const HOME_TEAM_LEADER_NAME_MAX = 80;
export const HOME_WELCOME_MESSAGE_MAX = 1500;
export const HOME_VISION_MAX = 600;
export const HOME_CORE_VALUES_MAX = 12;
export const HOME_CORE_VALUE_TITLE_MAX = 60;
export const HOME_CORE_VALUE_LINE_MAX = 200;

/** How much of the welcome the Home card shows before "Read more" (AC-11). */
export const HOME_WELCOME_PREVIEW_CHARS = 280;

/** The Team Leader's photo (AC-7), checked against what R2 reports. */
export const HOME_PHOTO_MAX_BYTES = 5 * 1024 * 1024;
export const HOME_PHOTO_CONTENT_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

/** True only for a content type the Team Leader's photo accepts. */
export function isHomePhotoContentType(value: string): boolean {
  return (HOME_PHOTO_CONTENT_TYPES as readonly string[]).includes(value);
}

/** The sections of Home content, as the activity log names them (AC-9). */
export const HOME_CONTENT_SECTIONS = ['welcome', 'vision'] as const;
export type HomeContentSection = (typeof HOME_CONTENT_SECTIONS)[number];

export const HOME_CONTENT_ERRORS = {
  HOME_CONTENT_STALE: 'This changed since you opened it. Review the latest and try again.',
  HOME_CONTENT_NOTHING_CHANGED: 'Nothing changed.',
  HOME_PHOTO_MISSING: 'The photo did not finish uploading. Try it again.',
  HOME_PHOTO_TOO_LARGE: `The photo must be under ${Math.round(HOME_PHOTO_MAX_BYTES / (1024 * 1024))} MB.`,
  HOME_PHOTO_TYPE_UNSUPPORTED: 'The photo must be a JPEG, PNG or WebP image.',
  HOME_CONTENT_INVALID: 'Some of the details need fixing.',
} as const;
export type HomeContentErrorCode = keyof typeof HOME_CONTENT_ERRORS;

/**
 * The welcome as the Home card shows it: whole when it fits, otherwise cut at
 * the last space before the limit with an ellipsis, so a word is never split.
 */
export function welcomePreview(message: string): { text: string; truncated: boolean } {
  const trimmed = message.trim();
  if (trimmed.length <= HOME_WELCOME_PREVIEW_CHARS) return { text: trimmed, truncated: false };
  const cut = trimmed.slice(0, HOME_WELCOME_PREVIEW_CHARS);
  const lastSpace = cut.lastIndexOf(' ');
  const body = (lastSpace > HOME_WELCOME_PREVIEW_CHARS / 2 ? cut.slice(0, lastSpace) : cut).trimEnd();
  return { text: `${body.replace(/[.,;:!?]+$/, '')}…`, truncated: true };
}
