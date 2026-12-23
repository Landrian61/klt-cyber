import { describe, expect, it } from 'vitest';
import {
  MENTORSHIP_COPY,
  MENTORSHIP_ERROR_MESSAGES,
  MENTORSHIP_ERRORS,
  needsMentorshipNudge,
} from '../mentorship';

describe('needsMentorshipNudge (spec 0030, AC-11, AC-12)', () => {
  it('is true only for a verified member, not confirmed, with no request waiting', () => {
    expect(needsMentorshipNudge({ profileStatus: 'verified', mentorshipStatus: 'enrolled' })).toBe(true);
    expect(needsMentorshipNudge({ profileStatus: 'verified', mentorshipStatus: 'not_enrolled' })).toBe(true);
    expect(needsMentorshipNudge({ profileStatus: 'verified', mentorshipStatus: 'completed' })).toBe(false);
    expect(
      needsMentorshipNudge({ profileStatus: 'verified', mentorshipStatus: 'enrolled', mentorshipRequestedAt: 1 })
    ).toBe(false);
    expect(needsMentorshipNudge({ profileStatus: 'pending_verification', mentorshipStatus: 'enrolled' })).toBe(false);
    expect(needsMentorshipNudge({ profileStatus: 'sent_back', mentorshipStatus: 'enrolled' })).toBe(false);
  });
});

describe('mentorship copy', () => {
  it('names the member in N07 and carries the note in N08 when there is one', () => {
    expect(MENTORSHIP_COPY.requested('Grace Nakato').body).toContain('Grace Nakato');
    expect(MENTORSHIP_COPY.declined('Bring your certificate').body).toContain('Bring your certificate');
    expect(MENTORSHIP_COPY.declined().body).not.toContain('undefined');
  });

  it('has a message for every error code', () => {
    for (const code of Object.values(MENTORSHIP_ERRORS)) {
      expect(MENTORSHIP_ERROR_MESSAGES[code]).toBeTruthy();
    }
  });

  it('uses no em dashes', () => {
    expect(JSON.stringify(MENTORSHIP_COPY)).not.toContain('\u2014');
  });
});
