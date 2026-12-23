# 0031. Clan portal and Super T

**Date**: 2026-12-23
**Status**: In Progress

## Summary

Clan elders get their own portal. The clan tile on the Areas of Service hub, which today opens a missing page, now opens five pages for the elder's own clan: Members, Messages, Activities, Listening and Super T. An elder sees every member of their clan, verified or still waiting, with full profiles. They message the whole clan, create, change and cancel clan activities, and see which of their members listened to each radio program and for how long. The System Admin sees every clan on the hub and enters any of them with the elder's powers.

Super T, the 24 hour prayer program every Tuesday, gets its rota. The 12 clans hold two one-hour gates each, in the seeded clan order starting with Reuben at 6AM. Elders assign up to two of their verified members to each of their gates by Monday at 4PM, with reminders on Sunday at 1PM and 8PM. Assigned members are told their gate and reminded an hour before it, overnight included, and see it on Home. Media sees the week's 24 gates with the people and phone numbers, the gates still empty after the deadline, and marks a gate where nobody turned up as not observed, which the elder is told about. A gate nobody was assigned to is recorded as not observed when it ends. Elders see their own clan's history; Media sees every clan's.

## Requirements

**User stories**:
- As a clan elder, I look after my clan from one place: who is in it, what we are doing, what I tell them, and who is listening.
- As a clan elder, I fill my clan's Super T gates in time and know when one was missed.
- As a member on the rota, I know my gate and I'm woken for it.
- As Media, I see who is praying when, call them if needed, and keep an honest record of each Tuesday.

**Acceptance criteria** (the contract; each is checkable on its own):

*The portal*
- **AC-1**: The clan tile on the hub opens the clan portal at `/elder/<clanId>`. The portal opens for the clan's active elder and for the System Admin; anyone else is sent back to the hub. (F3-07, F3-02)
- **AC-2**: The System Admin sees every clan on the hub, not only clans they lead. (F3-01, F3-02)
- **AC-3**: The portal has five pages in its sidebar: Members (the landing page), Super T, Listening, Messages and Activities, under the clan's name. (Section 4.3.2)

*Members*
- **AC-4**: Members lists every person whose profile names this clan: verified members first, then those still waiting for verification or sent back, each marked. Name, photo, phone and status show in the list. (F3-11)
- **AC-5**: Opening a member shows their full profile, whatever their sharing setting, except next of kin and address, which stay with Administration. Only the clan's own members can be opened. (F3-11)

*Messages*
- **AC-6**: The elder sends a message (text up to the shared message limit, optional picture) to the clan. Verified clan members get it by push and in-app (N27) and find it under "My groups" in the app. (F3-13, M3-03)
- **AC-7**: Sent messages are listed newest first, with an "older" button. The elder can delete any message of their clan; a deleted message leaves every list. (F3-13)

*Activities*
- **AC-8**: The elder creates a clan activity: title, date, start and end time, location, description and an optional picture, with the same limits as department activities. Verified clan members are told (N28) and see it in the app tagged with the clan name. (F3-18, F4-16)
- **AC-9**: Changing the date, time or place, or cancelling with an optional reason, tells verified clan members (N28). Changing only the title, description or picture tells nobody. (F3-18)
- **AC-10**: Verified clan members are reminded about a day before an activity (N28). A cancelled or moved activity never sends the old reminder. (F3-18)
- **AC-11**: Clan activities keep showing read-only on the Year Planner, as today. (F3-18)

*Listening*
- **AC-12**: Listening lists the radio broadcasts of the last 30 days, newest first. Picking one shows which of the clan's verified members listened in the app, by name, with minutes listened, most first, and how many members listened out of how many. Only in-app listening counts. (F3-15, R1-08)

*Super T: the rota*
- **AC-13**: A Super T week has 24 one-hour gates from Tuesday 6AM to Wednesday 6AM, Kampala time. Gate n (0 to 23) starts at 6AM plus n hours and belongs to the clan at position n mod 12 in the seeded clan order, so each clan holds two gates 12 hours apart. (Section 4.4)
- **AC-14**: The elder's Super T page shows the clan's two gates for the coming Super T (the next one that has not ended), with who is assigned, the Monday 4PM deadline, and whether each gate is still open for changes. (F3-14)
- **AC-15**: The elder assigns at most two people to a gate, chosen from the clan's verified members, and can change the choice until the gate starts. The same person may hold both of the clan's gates. Assigning after the deadline is allowed. After a gate starts it can no longer be changed. (F3-14, Section 4.4)
- **AC-16**: A newly assigned member is told their gate's day and time (N30). Removing a member tells them nothing. (F3-14)
- **AC-17**: Each assigned member is reminded an hour before their gate starts, overnight included (N31). A member removed before then gets no reminder, and nobody is reminded twice for the same gate. (M8-02)
- **AC-18**: On Sunday at 1PM and 8PM, the elder of each clan that still has an empty gate for that week's Super T is reminded (N29). A clan whose gates are both filled is not. A clan with no elder reminds nobody. (Section 4.4)
- **AC-19**: In the app, an assigned member sees "Your Super T gate" on Home with the day and hour, from the time they are assigned until the gate ends. (M8-02)

*Super T: observation*
- **AC-20**: When a gate ends, a gate with nobody assigned is recorded as not observed. A gate with people assigned is recorded as observed unless Media marked it not observed. (Section 4.4, ST1-02)
- **AC-21**: Media's Super T page shows the week's 24 gates in order with clan, time, assigned names and phone numbers, and each gate's state. After the Monday 4PM deadline, empty gates are marked as empty. Phone numbers show only for the current week's gates. (ST1-01, ST1-02, ST1-04)
- **AC-22**: Media marks a gate as not observed once it has started, and can undo that until the week's Super T is over. Marking tells the clan's elder (N32); undoing tells nobody. (ST1-03)
- **AC-23**: Media sees observation history by week and by clan, and the elder sees their own clan's history, each for the last 12 weeks. (ST1-05, Section 4.4)
- **AC-24**: Media's Super T page is open to everyone who holds Media's radio work (`manageRadio`) and the System Admin. (ST1-01)

*Safety and tests*
- **AC-25**: Every clan read returns null and every clan write is refused for anyone who is not that clan's active elder or the System Admin. A Super T assignment of someone outside the clan, or not verified, is refused. (Section 3.2)
- **AC-26**: Every message, activity, assignment and observation change is written to the activity log without message text or phone numbers. (S5-03)
- **AC-27**: Backend tests cover: access for elder, System Admin and others; members list and profile with next of kin hidden; message send, list and delete; activity create, notify only on what matters, cancel, and the reminder skipping a moved or cancelled activity; listening by name for the clan only; the gate plan; assignment limits, clan and verified checks, the lock at gate start; N30 and N31 with no double reminder; N29 audience; recording observed and not observed; Media marking with N32; history.

## Decision

**Chosen option**: Option 1: the portal built on the existing group content tables, and a Super T rota with one row per gate written only when someone touches it.

The clan portal is its own small shell under `/elder/[clanId]`, not a department, because a clan has one leader and no roster. Messages and activities write the `groupMessages` and `groupActivities` tables spec 0010 built for clans, so the app needs no change to show them. The Super T plan (which clan holds which hour) is worked out from the clan order and never stored. One `superTGates` row per gate per week holds the assignment and the outcome, and is created the first time an elder assigns, Media marks, or the gate ends.

**Implementation skills**: `convex` · `klt-cyber-web-ui` (portal pages) · `klt-cyber-brand` (Home card) · `shadcn`

## Rationale

See [rationale.md](rationale.md).

## Feature design

**Data model sketch** (one additive schema change):

| Table | Field | Type | Notes |
|---|---|---|---|
| `superTGates` (new) | `weekKey` | string | the Tuesday's Kampala date, `YYYY-MM-DD` |
| | `slot` | number | 0 to 23 |
| | `clanId` | `Id<"clans">` | the clan the plan gives this slot, stored for history reads |
| | `assigneeIds` | `Id<"users">[]` | 0 to 2 |
| | `remindedUserIds` | `Id<"users">[]` | who has had N31, so nobody gets it twice |
| | `outcome` | `"observed" \| "not_observed"`, optional | set when the gate ends |
| | `markedNotObservedAt`, `markedNotObservedBy` | number, `Id<"users">`, optional | Media's mark |
| | `updatedAt` | number | |
| | indexes | `by_week_slot` `["weekKey","slot"]`, `by_clan_week` `["clanId","weekKey"]` | |

No new fields on existing tables. `groupMessages` and `groupActivities` already carry clan owners.

**The plan** (shared, pure): `superTWeekKey(now)` gives the Tuesday of the coming Super T (the current one until Wednesday 6AM). `superTGateStart(weekKey, slot)` is Tuesday 06:00 Kampala plus `slot` hours. `superTDeadline(weekKey)` is the Monday before at 16:00. The clan for a slot comes from the clans read `by_order`.

**State transitions** (one gate):

| From | Event | To |
|---|---|---|
| no row | elder assigns | row, assignees, N30 to each new one, N31 scheduled |
| assigned | elder changes before start | new assignees, N30 to those added |
| any, started | elder tries to change | refused (`SUPER_T_GATE_STARTED`) |
| started, assigned | Media marks | `not_observed` mark kept, N32 to the elder |
| ended | hourly run | `outcome` set: not observed if empty or marked, else observed. The run looks back two days only, so a first deploy never records weeks from before the rota existed |

**API surface** (`convex/clanPortal.ts` and `convex/superT.ts`):

| Function | Gate | Notes |
|---|---|---|
| `clanPortal.listMyClans` | signed in | every clan for the System Admin, else the clans the caller leads; feeds the hub (AC-2) |
| `clanPortal.getClanContext` | elder or System Admin, else null | clan name, the caller's standing |
| `clanPortal.listMembers` / `getMemberProfile` | same | AC-4, AC-5 |
| `clanPortal.sendMessage` / `listMessages` / `deleteMessage` | same | AC-6, AC-7, N27 |
| `clanPortal.createActivity` / `updateActivity` / `cancelActivity` / `listActivities` | same | AC-8 to AC-10, N28 |
| `clanPortal.listRecentBroadcasts` / `getBroadcastListening` | same | AC-12 |
| `superT.getClanWeek` / `assignGate` / `getClanHistory` | elder or System Admin | AC-14 to AC-16, AC-23 |
| `superT.getMediaWeek` / `markNotObserved` / `unmarkNotObserved` / `getMediaHistory` | `manageRadio` or System Admin | AC-21 to AC-24 |
| `superT.getMyGate` | the member | AC-19 |
| `superT.remindElders` (internal, cron) | | AC-18 |
| `superT.deliverGateReminder` (internal, scheduled) | | AC-17 |
| `superT.recordEndedGates` (internal, hourly cron) | | AC-20 |

The hub's clan tiles come from `clanPortal.listMyClans`. The access helpers live in `convex/lib/clanAccess.ts`. The church-time and day-before-reminder helpers that department and clan activities share moved to `convex/lib/activitySchedule.ts`.

Notifications open as follows: N30 and N31 carry the deep link `super_t_gate` (the member's Home, where the gate card is), and N29 and N32 carry `super_t_elder` (the elder's Super T page in the portal).

**Value sourcing**:

| Value shown | Comes from |
|---|---|
| Clan members | `memberProfiles.by_clanId_profileStatus` |
| Listening minutes | `listeningSessions.by_broadcastId`, summed per user, limited to the clan's members |
| Gate clan and time | the plan, from `clans.by_order` |
| Assignees and outcome | `superTGates` |
| Phone numbers (Media) | `memberProfiles.phone` of this week's assignees |

**Key invariants**:
- A gate never holds more than two people, and only verified members of the gate's own clan.
- Nothing about a gate changes after it starts, except Media's mark.
- N31 goes at most once per person per gate.
- Next of kin and address never leave Administration through the clan portal.

**Security model**:

| Action | Clan elder (own clan) | System Admin | Media (`manageRadio`) | Member | Anyone else |
|---|---|---|---|---|---|
| Members, messages, activities, listening | Yes | Yes, any clan | No | No | No |
| Assign own clan's gates, see own history | Yes | Yes, any clan | No | No | No |
| See every gate, phones, mark not observed, all history | No | Yes | Yes | No | No |
| See own gate | | | | Yes | |

**Configuration required**: none. Two new crons (Sunday 13:00 and 20:00 Kampala; hourly) and no new environment variable.

**Critical test scenarios**: the AC-27 list.

## Build plan

Tracer Bullet slices.

1. **Portal shell and Members.** Hub tiles for the System Admin; the `/elder/[clanId]` layout, gate and sidebar; Members list and profile. Satisfies **AC-1** to **AC-5**
2. **Messages and Activities.** Clan messages and activities on the group tables, with N27, N28 and the day-before reminder. Satisfies **AC-6** to **AC-11**
3. **Listening.** Recent broadcasts and listening by name. Satisfies **AC-12**
4. **Super T rota.** The shared plan; `superTGates`; the elder's page, assigning, N30, N31, N29 and the Home card. Satisfies **AC-13** to **AC-19**
5. **Super T observation.** The hourly recording, Media's page, marking with N32, and history for Media and elders. Satisfies **AC-20** to **AC-24**
6. **Tests.** `convex/clanPortal.test.ts`, `convex/superT.test.ts` and the plan's shared tests. Satisfies **AC-25** to **AC-27**

## Consequences

**Positive**:
- Clan elders have somewhere to work, and the last broken link on the hub is fixed.
- Super T has a real rota and an honest record, without anyone keeping a spreadsheet.

**Negative / tradeoffs**:
- Two more crons. The hourly one does almost nothing outside Tuesday.
- Observed is recorded on trust when people were assigned, until Media says otherwise. The church has no way to know who turned up without Media checking.

**Neutral**:
- Radio Insights (feature 32) will read the same `superTGates` history for every clan.

## Follow-up

- [ ] Product: the elder's spouse sharing access stays deferred, as the SRS says.
- [ ] Feature 32: Radio Insights shows Super T observation for all clans from `superTGates`.
