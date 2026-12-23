/**
 * Mentorship confirmation and reminders (spec 0030, feature 29).
 *
 * A verified member who chooses "Completed" on Edit profile asks the
 * Administration team to confirm it (F2-14). Administration confirms or says
 * it isn't confirmed yet, with an optional note (A2-04). Until then the member
 * gets a Home card and one reminder a month (F2-15).
 */

import { REVIEWER_NAME } from './profileLifecycle';

/** The longest "not confirmed" note a reviewer can write (AC-8). */
export const MENTORSHIP_NOTE_MAX = 500;

/** A member reminded more recently than this is skipped by the monthly run (AC-12). */
export const MENTORSHIP_REMINDER_MIN_GAP_DAYS = 20;

/** The label a member reads while a request waits (AC-2). */
export const MENTORSHIP_AWAITING_LABEL = 'Completed, awaiting confirmation';

/** Codes the Mentorship actions refuse with (AC-9). */
export const MENTORSHIP_ERRORS = {
  /** The request the reviewer saw was withdrawn, answered or asked again. */
  REQUEST_CHANGED: 'MENTORSHIP_REQUEST_CHANGED',
  /** The note is longer than `MENTORSHIP_NOTE_MAX`. */
  NOTE_TOO_LONG: 'MENTORSHIP_NOTE_TOO_LONG',
} as const;

export type MentorshipErrorCode = (typeof MENTORSHIP_ERRORS)[keyof typeof MENTORSHIP_ERRORS];

export const MENTORSHIP_ERROR_MESSAGES: Record<MentorshipErrorCode, string> = {
  MENTORSHIP_REQUEST_CHANGED: 'This request changed. The list has the latest.',
  MENTORSHIP_NOTE_TOO_LONG: `Keep the note to ${MENTORSHIP_NOTE_MAX} characters.`,
};

/** Every notice and line this feature shows (AC-4, AC-7, AC-8, AC-11, AC-12). */
export const MENTORSHIP_COPY = {
  /** N07, to the reviewers. */
  requested: (memberName: string) => ({
    title: 'A mentorship completion is waiting for confirmation',
    body: `${memberName} says they have completed mentorship. Confirm it on the web portal.`,
  }),
  /** N08, confirmed. */
  confirmed: {
    title: 'Your mentorship is confirmed',
    body: `${capitalise(REVIEWER_NAME)} has confirmed that you completed mentorship. Well done!`,
  },
  /** N08, not confirmed. */
  declined: (note?: string) => ({
    title: "Your mentorship isn't confirmed yet",
    body: note
      ? `${capitalise(REVIEWER_NAME)} says: ${note}`
      : `${capitalise(REVIEWER_NAME)} couldn't confirm it yet. Talk to them, or add your certificate and ask again.`,
  }),
  /** N09, the monthly reminder, and the Home card. */
  reminder: {
    title: 'Complete your mentorship',
    body: 'Mentorship helps you grow and settle into the church family. When you finish, mark it Completed on your profile.',
  },
  homeCard: {
    title: 'Complete your mentorship',
    body: 'Grow in the faith with a mentor. Once you finish, mark it Completed on your profile.',
  },
  /** Shown under Mentorship on Edit profile while a request waits. */
  awaitingHint: `${capitalise(REVIEWER_NAME)} will confirm it. Choose another status to withdraw the request.`,
  /** The flash after a save that asked for confirmation (AC-1). */
  requestSent: `Profile updated. ${capitalise(REVIEWER_NAME)} will confirm your mentorship.`,
  /** The heading over the last "not confirmed" note on Edit profile. */
  noteHeading: `Note from ${REVIEWER_NAME}`,
  /** The portal page. */
  page: {
    title: 'Mentorship',
    description: 'Members who say they have completed mentorship. Confirm it, or say it is not confirmed yet.',
    empty: 'Nobody is waiting for confirmation.',
    confirm: 'Confirm',
    decline: 'Not confirmed',
    declineTitle: 'Not confirmed yet',
    declineHelp: 'The member is told. Add a note if they need to do something, like bring their certificate.',
    noteLabel: 'Note (optional)',
    confirmed: 'Mentorship confirmed',
    declined: 'Member told it is not confirmed yet',
  },
} as const;

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Whether a member should see the Home card and the monthly reminder (AC-11,
 * AC-12): verified, not confirmed, and no request waiting. One rule for both,
 * so the card and the push can never disagree.
 */
export function needsMentorshipNudge(profile: {
  profileStatus: string;
  mentorshipStatus: string;
  mentorshipRequestedAt?: number | null;
}): boolean {
  return (
    profile.profileStatus === 'verified' &&
    profile.mentorshipStatus !== 'completed' &&
    profile.mentorshipRequestedAt == null
  );
}
