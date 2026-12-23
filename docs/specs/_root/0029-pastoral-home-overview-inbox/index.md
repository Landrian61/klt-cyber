# 0029. Pastoral: Home content, church overview, Radio inbox

**Date**: 2026-12-23
**Status**: In Progress

## Summary

Pastoral gets its own working pages on the shared department shell. Its HOD and delegates write what every member sees at the top of Home: the annual and monthly themes (moved here from `/system-admin/content`, with a warning when next month has none), the Team Leader's welcome with his photo, and the church's vision and core values. They read the Radio inbox Media already runs, mark a testimony read on air or a prayer request prayed for, and hide an inappropriate submission. They see the whole church read-only: every department and clan with who leads it, any roster or clan list with contact details, and the membership totals and trend Administration already charts. Pastoral's Dashboard replaces the shared one with the five cards SRS 4.12.3 names. Nothing here gives Pastoral a single Administration write.

## Requirements

**User stories**:
- As the Team Leader (Pastoral HOD), I set the church's welcome, my photo, the vision and the core values myself, so Home speaks with the church's real voice without asking a developer.
- As a pastor (Pastoral delegate), I set next month's theme ahead of time, and I'm warned on the dashboard if nobody has.
- As Pastoral, I follow prayer requests and testimonies as they arrive during a broadcast, mark what has been read on air or prayed for, and hide anything inappropriate so nobody sees it.
- As Pastoral, I see every department and clan, who leads it and how many serve in it, and I can open any roster or clan list with phone numbers, so I can shepherd the whole church without asking Administration for a list.
- As a member, I see the theme, the Team Leader's welcome and the vision on Home, and nothing empty.

**Acceptance criteria** (the contract; each is checkable on its own):

*Access*
- **AC-1**: A new department scoped capability, `managePastoral`, is granted only inside Pastoral, to its HOD, its delegates and a System Admin. Pastoral is not in `ROSTER_PORTAL_DEPARTMENTS`, so no Pastoral roster member resolves a shell role and none holds it. Every Convex function in this spec checks Pastoral authority on the server; hiding a page in the sidebar is never the boundary. (SRS 4.12.1, 4.12.2)
- **AC-2**: Holding `managePastoral` shows four extra sidebar entries on the Pastoral shell: Home content, Radio inbox, Church overview, and (from feature 32 on) Radio Insights. No other department's shell shows any of them, and the matching URLs show "not found" to everyone else. (SRS 4.12.3)
- **AC-3**: Pastoral's authority reads only. Every read this spec opens to Pastoral (rosters, clan lists, department and clan leaders, profile analytics) stays an Administration only write: the existing assign, revoke, add, remove, verify and send back mutations refuse a Pastoral HOD or delegate exactly as before. (SRS 4.12.1, PS3-02)

*Home content*
- **AC-4**: The Home content page has a Themes section listing every theme, newest period first, with Create, Edit and Delete, each held by `managePastoral` and logged. `themes.createTheme`, `updateTheme`, `deleteTheme` and `listThemes` move from Administration authority to Pastoral authority (HOD, delegate, System Admin). An Administration HOD or delegate who is not a System Admin is refused. (PS1-01, SRS F3-03)
- **AC-5**: When no monthly theme covers the first day of next month in Africa/Kampala time, the Themes section and the Dashboard both show "Next month has no theme yet." with the month named. It disappears as soon as one is saved. (PS1-01)
- **AC-6**: `/system-admin/content` no longer edits themes. It redirects (308) to the Pastoral Home content page, and its sidebar entry is removed. (PS1-01, SRS F3-03)
- **AC-7**: The Home content page has a Welcome section: the Team Leader's display name (1 to 80 characters), the welcome message (1 to 1500 characters) and a photo (JPEG, PNG or WebP, at most 5 MB, uploaded through the existing R2 gateway). Saving stores the R2 key, never a signed URL. Replacing the photo schedules the old object for deletion. (PS1-02)
- **AC-8**: The Home content page has a Vision section: the vision statement (1 to 600 characters) and the core values as an ordered list of 1 to 12 entries, each a title (1 to 60) and an optional line (up to 200). Values can be added, edited, reordered and removed. (PS1-03)
- **AC-9**: Home content is one record. Each save sends the version it was opened at; a save against a newer version is refused with "This changed since you opened it. Review the latest and try again." and the form offers to load the latest, so nothing typed is thrown away without asking. Every save is logged with who saved it and which sections changed. (PS1-02, PS1-03)
- **AC-10**: Every field is validated by one shared Zod schema in `packages/shared`, used by the portal form and by the Convex mutation, so the two can't disagree on a limit. (AGENTS.md contract layer)

*Home on the phone*
- **AC-11**: Under the theme banner, Home shows a "Welcome" card with the Team Leader's photo, name and the first 280 characters of the message, opening a full screen with the whole message. Below it, a "Our vision" card shows the vision and the core values in order. Each card renders only when its content exists, so a church that has not filled them in sees nothing empty. Edits show without an app release. (M2-02, M2-08)

*Radio inbox*
- **AC-12**: The Pastoral shell's Radio inbox page reads the same `radioInbox.listByBroadcast` Media's page reads, grouped by broadcast, newest first, live. A prayer request never shows its sender to anyone, in any payload, including the responses of every mutation in this spec. A testimony shows its sender's name. (PS2-01, PS2-02, PS2-03, NF-02, spec 0019 AC-29, AC-38)
- **AC-13**: Pastoral's HOD and delegates, as well as `manageRadio` holders, can mark a prayer request prayed for (`markPrayedFor`, widened from `manageRadio` only) and mark a testimony read on air (`markReadOnAir`, new). Each mark shows who and when, keeps its first mark if pressed twice, and is logged without the sender or the text. The first time a prayer request is marked prayed for, its sender gets N35, "The pastoral team has prayed for your request." (push and in-app, mutable under the Prayer category), naming nobody; spec 0019 shipped the mark without this notice, so feature 19 adds it. No N35 goes to a deleted account. A read on air mark sends nothing. (PS2-04, PS2-05)
- **AC-14**: Pastoral's HOD and delegates can hide a submission. A hidden item drops out of `listByBroadcast` for everyone: Media, Pastoral and any later reader. Pastoral can switch on "Show hidden" to see hidden items, marked with who hid them and when, and unhide one. Media cannot unhide. Hide and unhide are logged without the sender or the text. A hidden prayer request can no longer be marked prayed for. (PS2-06)
- **AC-15**: The N34 bell item opens Pastoral's Radio inbox (`/areas-of-service/pastoral/radio-inbox`) instead of Media's page, which its recipients can't open. (N34, F4-10)

*Church overview*
- **AC-16**: The Church overview page lists every department, in order: name, HOD (or "No HOD"), delegate count, verified roster count. Paused departments come last, marked. Then every clan: name, elder (or "No elder"), verified member count. The rows come from the same reads Administration's page uses, so the two pages always agree. (PS3-01)
- **AC-17**: Opening a department shows its active roster read-only with each member's name, photo, position, phone and email. Opening a clan shows its verified and pending members read-only with the same contact details. Neither view shows any action button. Both come from two new narrow reads, `pastoral.getDepartmentRoster` and `pastoral.getClanMembers`, which return only those fields, rather than from Administration's full profile read, so next of kin, address and the rest of a profile never reach Pastoral. (PS3-02)
- **AC-18**: The Church overview page shows the membership totals (verified, pending, sent back) and the twelve month growth chart Administration already shows, read-only, from `memberProfiles.listProfilesForAnalytics`, whose gate widens to Pastoral authority. No individual is listed in this section. (PS3-03)
- **AC-19**: Radio Insights and its PDF (PS3-04) are feature 32's. This spec adds nothing for them beyond reserving the sidebar entry, which stays hidden until feature 32 ships its page. (PS3-04)

*Dashboard*
- **AC-20**: Pastoral's Dashboard shows `managePastoral` holders five cards above the shared department dashboard, in the same slot Giving's cards use: new prayer requests and testimonies (the last seven days, not hidden, split by type, with a link to the inbox), current themes (annual and monthly, with the AC-5 warning), departments and clans without leaders (counted, with names, not counting paused departments), membership totals, and last week's listening (unique listeners and hours across broadcasts that started in the last seven days). Each card shows an empty state rather than zeros when it has nothing to say. The HOD keeps the shared roster and claims section below the cards, as the Library dashboard does. (SRS 4.12.3)

*Notices*
- **AC-21**: The Pastoral HOD sends notices to one, several or all HODs, Administration included, from the shared Messages page; a Pastoral delegate can't. This is the shared shell's existing `sendHodNotice` and needs no new code; it is checked here so the story is accounted for. (PS4-01, F4-20)

*Privacy and deletion*
- **AC-22**: Deleting an account still removes that person's inbox items (spec 0019 AC-36), hidden ones included. The Home content record holds no member's personal data beyond the name and photo the Team Leader chose to publish, and is unaffected by account deletion. (NF-04)
- **AC-23**: Backend tests cover: `managePastoral` granted to the Pastoral HOD, delegate and System Admin and refused to a Pastoral roster member, an Administration delegate and another department's HOD; theme writes refused to Administration; the version check; hide removing an item for Media; Media refused unhide; a hidden prayer request refused prayed for; no sender field on a prayer request in any response; Pastoral refused every Administration write it can now read around. (NF-01, F5-09)

## Decision

**Chosen option**: Option 1: Pastoral as a scoped capability on the shared shell, one Home content record, and widened read gates.

Pastoral is the sixth department scoped capability on the `[slug]` shell, on the exact mechanism Library, Real Estate, Media, Hospitality and Finance already use. Home content is one new versioned table. The Radio inbox gains three fields on its existing table. Church overview reads the queries Administration already has, with their read gates widened to a new `getChurchOverviewReaderOrNull` helper, and no new write path.

**Implementation skills**: `convex` · `klt-cyber-web-ui` (per `AGENTS.md`, for the portal pages) · `klt-cyber-brand` (per `AGENTS.md`, for the mobile cards) · `shadcn` (for the portal forms, dialogs and tables)

## Rationale

See [rationale.md](rationale.md).

## Feature design

**Data model sketch** (one additive schema change):

| Table | Field | Type | Notes |
|---|---|---|---|
| `homeContent` (new) | `teamLeaderName` | string, optional | 1 to 80 |
| | `welcomeMessage` | string, optional | 1 to 1500 |
| | `teamLeaderPhotoKey` | string, optional | R2 key |
| | `vision` | string, optional | 1 to 600 |
| | `coreValues` | array of `{ title: string, line?: string }` | 0 to 12 |
| | `version` | number | starts at 1; the absent row counts as 0 |
| | `updatedAt` | number | |
| | `updatedBy` | `Id<"users">` | |
| `radioInboxItems` (existing) | `readOnAirAt` | number, optional | testimonies only |
| | `readOnAirBy` | `Id<"users">`, optional | |
| | `hiddenAt` | number, optional | |
| | `hiddenBy` | `Id<"users">`, optional | |

At most one `homeContent` row exists; the mutation enforces it. No index is needed on it.

**State transitions**:
- Inbox item: new → (prayer request) prayed for, or (testimony) read on air. Either kind: shown ⇄ hidden. Marks are one way and keep their first who and when. Hide and unhide only flip `hiddenAt`/`hiddenBy`; unhide clears both and keeps any earlier mark.
- Home content: absent (version 0) → saved (version 1, 2, …). Never deleted; sections are cleared by saving them empty, which removes the matching Home card.

**API surface**:

| Function | File | Gate | Notes |
|---|---|---|---|
| `getHomeContent` | `convex/homeContent.ts` | signed in | member read for Home: resolved photo URL, null fields dropped |
| `getHomeContentForEdit` | `convex/homeContent.ts` | Pastoral authority | the record plus its version |
| `saveHomeContent` | `convex/homeContent.ts` | Pastoral authority | shared Zod schema, version check, old photo deletion scheduled, logged |
| `listThemes`, `createTheme`, `updateTheme`, `deleteTheme` | `convex/themes.ts` | Pastoral authority (was Administration) | |
| `listByBroadcast` | `convex/radioInbox.ts` | unchanged gate | drops hidden items; `includeHidden` arg honoured for Pastoral only; returns `canMarkPrayedFor`, `canMarkReadOnAir`, `canHide` |
| `markPrayedFor` | `convex/radioInbox.ts` | `manageRadio` or Pastoral authority | refuses a hidden item |
| `markReadOnAir`, `hideItem`, `unhideItem` | `convex/radioInbox.ts` | read on air: `manageRadio` or Pastoral; hide and unhide: Pastoral | |
| `getPastoralDashboard` | `convex/pastoral.ts` | Pastoral authority | the five AC-20 cards |
| `getDepartmentRoster`, `getClanMembers` | `convex/pastoral.ts` | Administration OR Pastoral authority | name, photo, position, phone, email only (AC-17) |
| `departments.listForAdministration`, `clans.listForAdministration`, `memberProfiles.listProfilesForAnalytics` | existing files | Administration OR Pastoral authority (`getChurchOverviewReaderOrNull`) | reads only; writes unchanged |

"Pastoral authority" means: a System Admin, or an active Pastoral `hod` or `department_admin`. It is `requirePastoralAuthority` (throws) and `getPastoralAuthorityOrNull` in `convex/lib/authz.ts`, beside the existing `isPastoralLeader`.

**Value sourcing**:

| Value shown | Comes from |
|---|---|
| Welcome card name, message, photo | `homeContent.teamLeaderName`, `welcomeMessage`, `teamLeaderPhotoKey` resolved through `resolveMediaUrl` |
| Vision card | `homeContent.vision`, `homeContent.coreValues` in stored order |
| Next month warning | no `themes` row with scope `monthly` where `periodStart` ≤ first of next Kampala month ≤ `periodEnd` |
| Inbox mark "who and when" | `prayedForBy`/`prayedForAt`, `readOnAirBy`/`readOnAirAt`, `hiddenBy`/`hiddenAt`, names resolved from `users` at read time |
| Church overview leaders | active `roleAssignments` (`hod`, `department_admin`) per department; active `clan_elder` role assignment per clan, as both `listForAdministration` queries already return |
| Roster and clan contacts | `memberProfiles` phone and `users.email`, as the Administration reads already return |
| Membership totals and growth | `memberProfiles.listProfilesForAnalytics`, unchanged |
| Dashboard inbox counts | `radioInboxItems.by_createdAt`, last 7 days, `hiddenAt` absent |
| Last week's listening | `listeningSessions` of broadcasts whose start is in the last 7 days, the same counting `radio.getMediaDashboard` uses |

**Key invariants**:
- A prayer request's sender never leaves the backend.
- A hidden item is invisible to everyone but Pastoral's own "Show hidden" view.
- Pastoral never gains a write over another department, a clan, a profile or a role.
- One Home content record, changed only against the version it was read at.

**Security model**:

| Action | Pastoral HOD | Pastoral delegate | System Admin | Media (manageRadio) | Administration (not SA) | Member |
|---|---|---|---|---|---|---|
| Edit themes, welcome, vision | Yes | Yes | Yes | No | No | No |
| Read the inbox | Yes | Yes | Yes | Yes | No | No |
| Mark prayed for, read on air | Yes | Yes | Yes | Yes | No | No |
| Hide, unhide, show hidden | Yes | Yes | Yes | No | No | No |
| Church overview reads | Yes | Yes | Yes | No | Yes (already) | No |
| Notices to HODs | Yes | No | Yes | (any HOD) | (any HOD) | No |

**Configuration required**: none. No new environment variables, no native dependency, so every part reaches phones over the air.

**Critical test scenarios**: the AC-23 list.

## Build plan

Tracer Bullet slices.

1. **Thin thread: Home content end to end.** The shared `homeContentSchema` and its Vitest cases; the `homeContent` table; `requirePastoralAuthority`/`getPastoralAuthorityOrNull`; `managePastoral` in the capability lists; `convex/homeContent.ts`; the Home content page's Welcome and Vision sections; the two Home cards and the welcome screen on the phone. Satisfies **AC-1**, **AC-2** (Home content entry), **AC-7** to **AC-11**
2. **Themes move.** Theme functions to Pastoral authority, the Themes section with the next month warning, the `/system-admin/content` redirect and sidebar removal. Satisfies **AC-4**, **AC-5**, **AC-6**
3. **Radio inbox.** The three new fields, the widened marks, hide and unhide, the Pastoral inbox page on the shared `RadioInboxPage` component, the N34 bell route. Satisfies **AC-12** to **AC-15**
4. **Church overview.** The read gate helper, the widened reads, the overview page with departments, clans, roster and clan views and the membership section. Satisfies **AC-3**, **AC-16** to **AC-18**
5. **Dashboard.** `getPastoralDashboard` and its cards shown above the shared dashboard on `managePastoral`. Satisfies **AC-20**
6. **Tests.** `convex/pastoral.test.ts`, with the inbox's part in `convex/radioInbox.test.ts`. Satisfies **AC-21** to **AC-23**

## Consequences

**Positive**:
- Home stops relying on a developer for the church's welcome and vision, and themes sit with the people SRS says own them.
- The inbox finally has a page its N34 recipients can open.
- Pastoral sees the whole church without a single new write path to guard.

**Negative / tradeoffs**:
- Administration loses theme editing. A church that relied on an Administration delegate for themes has to appoint that person to Pastoral or ask a pastor.
- Widening five read gates means each of those queries now answers to two departments, so a future change to what they return has to consider Pastoral's view too.

**Neutral**:
- Feature 32 adds the Radio Insights page into the entry this spec reserves.
- Feature 21 (F5-12) fills the real welcome, photo and vision before the pilot.

## Follow-up

- [ ] Feature 32: add the Radio Insights page and turn on its sidebar entry (AC-19).
- [ ] Feature 21: enter the real welcome, photo, vision and core values on production.
- [ ] Feature 12: the Home welcome and vision cards from slice 1 cover part of M2-02; tick it there.
