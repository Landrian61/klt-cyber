# 0030. Mentorship confirmation and reminders: rationale

The decision record behind [index.md](index.md). `/develop` builds from `index.md`; this file explains why.

## Context

Mentorship is self-reported. A member picks Not enrolled, Enrolled or Completed in the profile wizard, and Administration checks it with the rest of the profile when verifying (spec 0013). After verification the member can change it on Edit profile (spec 0023), except that "Completed" is refused with `MENTORSHIP_NEEDS_REVIEW`, because SRS F2-14 says Administration confirms it. The refusal was a placeholder: the screen even greys out the Completed chip with "Administration confirms this step", and nothing anywhere lets Administration confirm it. N07, N08 and N09 are in the SRS catalogue and in the shared notification catalogue (N09 already has a Mentorship mute category), but nothing sends them.

So a member who finished mentorship after joining has no way to say so, and nobody reminds anyone who hasn't.

## Options considered

### Option 1: The request on the profile row, raised through Edit profile

Five optional fields on `memberProfiles`. Saving "Completed" from a verified profile records a request instead of throwing. Administration answers from a new page.

**Pros**:
- No new table, no new screen on the phone: the Completed chip the member already sees simply starts working.
- One row to read for the Home card and the reminder.
- A request and a confirmed status sit on the same row, so "never both" is one write's job.

**Cons**:
- Only the latest request and note are kept on the row. The activity log keeps the history, which is enough for a church office.

### Option 2: A separate `mentorshipRequests` table

One row per request with its own status.

**Pros**:
- Full history in the data, and room for several requests over time.

**Cons**:
- Two places to keep in step for every read (Home card, reminder, profile), and nothing in the SRS needs the history.

### Option 3: A separate "Ask Administration to confirm" button

Leave the Completed chip disabled and add a button.

**Cons**:
- A second control for the same fact, and a member who taps Completed still gets an error.

## Assumed decisions (owing ratification)

These are not settled by the SRS. Each is easy to change.

- **When the reminder goes:** the 1st of each month at 10:00 Kampala. A member reminded in the last 20 days is skipped, so a missed or repeated run never doubles up.
- **The Home card can't be dismissed.** SRS says it stops once confirmed; a dismiss would need its own rule for when it comes back. It is one small card under the theme banner, and it hides while a request waits.
- **The note limit:** 500 characters, matching other single reason fields in the portal.
- **Withdrawal:** choosing another status while a request waits withdraws it silently, with no notice to reviewers. The request simply leaves their list.

## Risks

- **A large monthly audience in one mutation.** The reminder reads verified profiles in one pass, like `listProfilesForAnalytics` already does. At the church's size this is far inside Convex's limits; if it grows into the tens of thousands, page it.
