# 0030. Mentorship confirmation and reminders

**Date**: 2026-12-23
**Status**: In Progress

## Summary

A verified member who has finished mentorship can now say so from their profile. Choosing "Completed" no longer fails: it becomes a request that Administration confirms or turns down, while the member's current status stands. Administration's HOD and delegates are told when a request comes in (N07), see every waiting request on a new Mentorship page beside the Verification queue, and confirm it or say it isn't confirmed yet with an optional note. The member is told either way (N08). Until mentorship is confirmed, a verified member sees a gentle "Complete your mentorship" card on Home and gets one reminder a month (N09), which they can mute. Both stop once mentorship is confirmed. Nothing changes for a profile still waiting for verification: there, a "Completed" answer is still checked as part of verifying the whole profile.

## Requirements

**User stories**:
- As a member who has finished mentorship, I mark it Completed on my profile and Administration confirms it, without visiting the office.
- As an Administration reviewer, I see every waiting mentorship claim in one place, check the certificate if there is one, and confirm it or say why not.
- As a verified member who hasn't finished, I'm gently reminded, and the reminders stop once I'm confirmed.

**Acceptance criteria** (the contract; each is checkable on its own):

*Asking*
- **AC-1**: A verified member whose mentorship is "Not enrolled" or "Enrolled" can choose "Completed" on Edit profile and save. The save succeeds; `mentorshipStatus` stays as it was; the profile records that a completion request is waiting (`mentorshipRequestedAt`). Every other change in the same save is saved as usual. (F2-14, M6-02)
- **AC-2**: While a request waits, the member's profile and Edit profile show "Completed, awaiting confirmation" under Mentorship. Saving "Completed" again changes nothing and sends nothing. Choosing "Not enrolled" or "Enrolled" withdraws the request and sets that status, logged. (F2-14, M6-02)
- **AC-3**: A profile that is waiting for verification or sent back still can't move itself to "Completed" through Edit profile (`MENTORSHIP_NEEDS_REVIEW`, as today); its wizard answer is checked when the whole profile is verified. A confirmed "Completed" still can't be changed by the member (`MENTORSHIP_CONFIRMED`, as today). (F2-14)
- **AC-4**: A new request sends N07 ("A mentorship completion is waiting for confirmation", naming the member) by push and web bell to Administration's HOD and delegates, or to the System Admins when Administration has neither, through `resolveAdministrationReviewerIds`. The bell item opens the Mentorship page; the push on a phone opens the "waiting on the web portal" screen. A reviewer who asks for their own completion is not sent their own N07. (N07, F4-05)
- **AC-5**: A request is logged (`profile.mentorship_requested`) with the member's user id and no other personal detail. Its certificate photo is the existing `mentorshipProofUrl`, optional, as today.

*Confirming*
- **AC-6**: Administration (HOD, delegate, System Admin) has a Mentorship page in its portal, under Membership beside Verification queue, listing every waiting request, oldest first: name, photo, clan, current status, when asked, and the certificate photo when there is one. With none waiting it says so. The sidebar entry shows the waiting count. (A2-04)
- **AC-7**: Confirm sets `mentorshipStatus` to "completed", clears the request and any old note, records who confirmed and when, logs it, and sends the member N08 "Your mentorship is confirmed". (A2-04, N08)
- **AC-8**: "Not confirmed" opens a dialog with an optional note of up to 500 characters. It clears the request, leaves the status as it was, keeps the note on the profile, logs it (without the note), and sends the member N08 "Your mentorship isn't confirmed yet", with the note in the body when there is one. The member sees the note under Mentorship on Edit profile until they ask again. (A2-04, N08)
- **AC-9**: Confirm and Not confirmed act only on the request the reviewer saw: if it was withdrawn, already answered or asked again since the page loaded, the action is refused with "This request changed. The list has the latest." and nothing is written or sent.
- **AC-10**: Only Administration authority can list, confirm or turn down a request; everyone else gets null from the list and a refusal from both actions. No other department, Pastoral included, gains this.

*Reminding*
- **AC-11**: A verified member whose mentorship is not confirmed, and who has no request waiting, sees a "Complete your mentorship" card on Home under the theme banner, with one line of encouragement. Tapping it opens Edit profile. It shows to nobody else: not a visitor, not a profile waiting for verification or sent back, not a member with a request waiting, not a confirmed member. (M2-09, F2-15)
- **AC-12**: On the 1st of each month at 10:00 Kampala, every member the AC-11 card shows to is sent N09 by push and in app: "Complete your mentorship" with a line that says how to mark it. A member reminded in the last 20 days is skipped, so a rerun sends nothing twice. A member who muted Mentorship reminders in Notification settings gets the in app item without the push, through the existing category mute. (F2-15, F4-21, N09)
- **AC-13**: Both the card and the reminder stop the moment mentorship is confirmed, and pause while a request waits. A deleted account is never reminded.

*Records*
- **AC-14**: Administration's members directory and analytics keep counting `mentorshipStatus` only, so a waiting request is never counted as Completed anywhere. (A3-01)
- **AC-15**: Account deletion removes the request and note with the profile; nothing about mentorship outlives the account. (NF-04)
- **AC-16**: Backend tests cover: a verified member's request saving other fields and keeping the status; no request from an unverified profile; a second request sending no second N07; withdrawing; confirm and not confirmed with N08 and the note; the stale refusal; Administration only; the monthly reminder's audience (verified, not completed, no request, not reminded in 20 days) and its idempotence.

## Decision

**Chosen option**: Option 1: a waiting request recorded on the member's own profile row, raised through the existing Edit profile save, answered on a new Administration page, with a monthly cron for the reminder.

Five optional fields on `memberProfiles` hold the request, the last note, who answered and when the member was last reminded. `profile.updateMyProfile` turns a verified member's "Completed" into a request instead of an error. Two mutations and one query in a new `convex/mentorship.ts` serve the portal page. One cron sends N09 monthly.

**Implementation skills**: `convex` · `klt-cyber-web-ui` (portal page) · `klt-cyber-brand` (Home card) · `shadcn` (dialog)

## Rationale

See [rationale.md](rationale.md).

## Feature design

**Data model sketch** (one additive schema change):

| Table | Field | Type | Notes |
|---|---|---|---|
| `memberProfiles` (existing) | `mentorshipRequestedAt` | number, optional | set while a completion request waits |
| | `mentorshipReviewNote` | string, optional | the last "not confirmed" note, 1 to 500; cleared on a new request or a confirm |
| | `mentorshipReviewedAt` | number, optional | last confirm or not confirmed |
| | `mentorshipReviewedBy` | `Id<"users">`, optional | |
| | `mentorshipRemindedAt` | number, optional | last N09 |
| | index `by_mentorshipRequestedAt` | `["mentorshipRequestedAt"]` | the waiting list, oldest first |

**State transitions** (verified profiles only):

| From | Event | To |
|---|---|---|
| not enrolled / enrolled, no request | member saves Completed | same status, request waiting (N07) |
| request waiting | member saves Not enrolled / Enrolled | that status, no request |
| request waiting | Administration confirms | completed, no request (N08) |
| request waiting | Administration says not confirmed | same status, no request, note kept (N08) |
| completed | anything from the member | refused (`MENTORSHIP_CONFIRMED`) |

**API surface**:

| Function | File | Gate | Notes |
|---|---|---|---|
| `updateMyProfile` | `convex/profile.ts` | the member | "completed" from a verified profile becomes a request (AC-1, AC-2); others unchanged; returns `mentorshipRequested: true` only when the save raised a new request |
| `listMentorshipRequests` | `convex/mentorship.ts` | Administration authority, else null | oldest first, AC-6 fields, certificate URL resolved |
| `countMentorshipRequests` | `convex/mentorship.ts` | Administration authority, else null | for the sidebar count |
| `confirmMentorship` | `convex/mentorship.ts` | Administration authority | args `profileId`, `seenRequestedAt` |
| `declineMentorship` | `convex/mentorship.ts` | Administration authority | args `profileId`, `seenRequestedAt`, `note?` |
| `sendMentorshipReminders` | `convex/mentorship.ts` | internal (cron) | AC-12 |

**Value sourcing**:

| Value shown | Comes from |
|---|---|
| "Completed, awaiting confirmation" | `memberProfiles.mentorshipRequestedAt` present |
| Note on Edit profile | `memberProfiles.mentorshipReviewNote` |
| Mentorship page rows | profiles on `by_mentorshipRequestedAt` with the field set; clan name from `clans`; certificate from `mentorshipProofUrl` through `resolveMediaUrl` |
| Home card | `profile.getMyAccount`'s profile, through the shared `needsMentorshipNudge`: `profileStatus` verified, `mentorshipStatus` not completed, no `mentorshipRequestedAt` |
| Reminder audience | `memberProfiles.by_profileStatus` verified, the same `needsMentorshipNudge` rule, `mentorshipRemindedAt` older than 20 days or absent, user not deleted or suspended |

**Key invariants**:
- A member's own action never sets `mentorshipStatus` to "completed" on a verified profile; only `confirmMentorship` does (and `verifyProfile` for a profile being verified, as today).
- A request and a confirmed status never exist together.
- A reminder never goes to someone with a request waiting or a confirmed status.
- Both Edit profile surfaces (the app and the portal's Account settings) show Completed while a request waits and send `mentorshipStatus` only when the member changed it, so saving another field never withdraws a request.

**Security model**:

| Action | Member (own) | Administration HOD / delegate | System Admin | Anyone else |
|---|---|---|---|---|
| Ask, withdraw | Yes (verified) | own only | own only | own only |
| List, confirm, not confirmed | No | Yes | Yes | No (list and count read null) |

**Configuration required**: none. No new environment variable or native dependency.

**Critical test scenarios**: the AC-16 list.

## Build plan

Tracer Bullet slices.

1. **Asking end to end.** Shared copy and limits; the five fields and the index; `updateMyProfile` turning Completed into a request with N07; withdrawing; the mobile Edit profile and profile showing the waiting state and the note. Satisfies **AC-1** to **AC-5**
2. **Confirming.** `convex/mentorship.ts` list, count, confirm and not confirmed with N08 and the stale check; the portal Mentorship page with the note dialog; the sidebar entry and count; N07's bell route and the phone's portal work copy. Satisfies **AC-6** to **AC-10**
3. **Reminding.** The Home card; the monthly cron and `sendMentorshipReminders`. Satisfies **AC-11** to **AC-13**
4. **Tests.** `convex/mentorship.test.ts`. Satisfies **AC-14** to **AC-16**

## Consequences

**Positive**:
- Members can finally report finishing mentorship, and the lenient rule (mentorship never blocks verification, roster or office) is untouched.
- Administration's two review jobs sit side by side in its portal.

**Negative / tradeoffs**:
- One more monthly push. It can be muted, and it never goes to someone who has already asked.
- The request lives on the profile row, so only the latest request and note are kept; the activity log holds the history.

**Neutral**:
- Verification still confirms a "Completed" chosen in the profile wizard, as it does today.

## Follow-up

- [ ] Product: `verifyProfile` still promotes a verified person's `role` to member whatever their mentorship status (see the comment in `convex/memberProfiles.ts`). The SRS lenient rule says that is intended; confirm with the church and remove the comment, or open a feature.
