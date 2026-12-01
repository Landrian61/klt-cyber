# 0027. Notification channels, category mutes and the web bell

**Date**: 2026-12-01
**Status**: In Progress

## Summary

Today every notification lands in the phone's in app centre, nobody can switch any of them off, the portal's bell icon does nothing, and cover images are dropped on the floor. This spec gives every notification a fixed set of channels (push, in app, web bell) taken from one shared catalogue of the SRS §5 codes, lets each user mute seven categories of push from Settings on the phone, turns the four dead bell buttons into a live inbox of portal work, and stores each notice's image so the phone centre and the bell can show it. Pushes themselves stay without images for now (a follow up), and one migration backfills channels onto the notifications already sent.

Scope feature: [28. Notification settings, web bell, images](../../../scope/scope.md). SRS: F4-10, F4-11, F4-19, M6-05 (plus R1-07 for the radio switch).

## Requirements

**User stories**:
- As a user, I want to switch off push for categories I don't care about (F4-19, M6-05), so that my phone only buzzes for what matters to me, while everything still waits in the in app centre.
- As a portal user, I want the bell in the portal to show my portal work with an unread count and let me mark items read (F4-10), so that I see what is waiting for me without checking my phone.
- As a user, I want event, announcement, activity and message notifications to show their image (F4-11), so that I recognise them at a glance.

**Acceptance criteria** (the contract):

*Channels*
- **AC-1**: Every dispatch call site passes the SRS §5 `kind` for what it sends. `kind` is required in the TypeScript helper call sites build from (`notificationCommon` in `convex/lib/reminders.ts`, plus every direct `dispatch` arg object), so a missing code fails typecheck. The Convex arg validator on `dispatch` stays **optional**, because reminders queued days ahead (`scheduleReminderEntries`, `events.deliverEventReminder`) were scheduled with the old arg shape and must still fire after the deploy. At run time, a dispatch with no `kind` stores `["push", "inApp"]` with no mute category. A dispatch whose kind has an empty catalogue channel list (the email, SMS and dashboard only codes N01, N02, N03, N39, N40, N45) writes nothing, logs a `console.error`, and returns. It never throws, because a throw inside a scheduled mutation silently loses the notice.
- **AC-2**: Each new `notifications` row stores `channels`, copied from `NOTIFICATION_CATALOGUE[kind].channels`, or from the call's `channels` override when one is passed. The only override in use is N37's **elder** dispatch (`convex/hospitality.ts`, the second of its two N37 calls, deep link `clan_member`), which passes `["push", "inApp", "bell"]` (SRS §5: "elder also B"). The member's N37 dispatch takes the catalogue default, so a member who happens to hold a portal role never sees it in the bell.
- **AC-3**: The mobile in app centre list (`listMyNotifications`) and its unread badge (`getMyUnreadNotificationCount`) include only rows whose channels include `inApp`. A row with no `channels` field counts as `["push", "inApp"]`. So portal only notices (N04, N07, N10, N25, N26, N29, N32, N34, N36, N38, N42, N43, N44) and push only reminders (N18, N19, N23, N31) no longer appear in the phone centre.
- **AC-4**: A push goes to a recipient only when the row's channels include `push` and the recipient has not muted the kind's category. The row is still written, and `recipientCount` still records the whole resolved audience, muted people included.

*Category mutes (mobile Settings)*
- **AC-5**: Muting stops push only. A notice in a muted category whose channels include `inApp` still appears in the in app centre, unread, exactly as if nothing were muted.
- **AC-6**: Settings → Notifications shows one switch for each of the seven mutable categories, in SRS table order: New church events, Announcements, Program, event and activity reminders, Radio: live now, Department and clan messages and activities, Mentorship reminders, Prayer request prayed for. Every switch defaults to on. A change is saved to the server at once and applies on every device the user is signed in on. Under the switches, one read only line names what is always on. All copy comes from `MUTE_CATEGORY_COPY` and `SETTINGS_COPY` (see *Settings copy*).
- **AC-7**: Only the seven mutable categories can be muted. The setter's validator accepts those seven values and nothing else, so no code path can mute account, role, Super T or portal work notices.
- **AC-8**: "Radio: live now" is a master switch over followed programs (R1-07). While it is off, no N33 push reaches the user for any program. Their follows are untouched and still listed on Followed radio programs. Switching it back on resumes the pushes with no refollowing.
- **AC-9**: The switches stay usable when the phone has not granted push permission. A one line note beside them says push is off on this phone, next to the existing permission row.

*Web bell (portal)*
- **AC-10**: The bell button on all four portal top bars (`AdminTopBar`, `DepartmentTopBar`, `MediaTopBar`, `SystemAdminTopBar`) shows an unread count badge when the count is above 0, showing `99+` above 99, and it updates live as notices arrive or are read. The badge counts every unread bell row in the window (see AC-21), so it can be higher than the 30 the popover lists. That is accepted, and the popover says "Showing the latest 30" when there are more.
- **AC-11**: Clicking the bell opens a popover listing the newest 30 rows whose channels include `bell`, whose audience includes the caller, and which the caller has not dismissed, newest first. Each item shows its title, body, how long ago it arrived, an unread marker, and a thumbnail when it has an image. Time reads `now` under a minute, then `5m`, `2h`, `3d`, and a short date (`12 Nov`) from 7 days on, in Africa/Kampala. "Mark all read" shows only when something is unread. With no items, the popover shows `EmptyState` ("Nothing waiting for you"). While loading it shows a skeleton. If the query errors, it shows `ErrorState`.
- **AC-12**: The bell never shows a row whose channels lack `bell`. That keeps general member content (events, announcements, reminders, group messages, radio) out of it.
- **AC-13**: Clicking a bell item marks it read and, when it has a portal destination (see *Bell destinations*), navigates there and closes the popover. An item with no destination is marked read and the popover stays open.
- **AC-14**: "Mark all read" in the bell marks only bell rows read. The phone's "mark all read" marks only in app rows. Neither touches the other surface's unrelated rows.
- **AC-15**: Read and dismissed state is shared across phone and web. A notice on both surfaces (N13, N22, N37 for the elder) read in either place shows read in the other. One dismissed on the phone is gone from the bell too. The bell itself offers no delete.
- **AC-16**: The bell queries return `null` to a signed out caller, and an empty list and a count of 0 to a signed in caller for whom `hasPortalAccess` (`convex/lib/authz.ts`, the same rule the portal middleware applies) is false. This is enforced in the Convex query, not only by hiding the button.

*Images*
- **AC-17**: The stored image value (an R2 key or an absolute URL, exactly as the source row holds it) is written to the new `notifications.imageUrl` for N16, N17 (event cover), N21 (announcement cover), N22 and N28 (`groupActivities.coverImageUrl`, department or clan owned), N20 and N46 (`weeklyPrograms.coverImageUrl`), and N24 and N27 (`groupMessages.imageUrl`), whenever the source has one. N41 carries no image: a Hospitality message has none to give. The phone centre and the bell both show it, resolved through `resolveMediaUrl` on read (an absolute URL passes through unchanged, and an R2 key is signed). The thumbnail is a 48 by 48 rounded square, cropped to cover. If the value is missing or the image fails to load, the item renders without it and keeps its layout.

*History and contract*
- **AC-18**: A one off migration gives every existing row `channels`. A row with a `kind` takes the catalogue's channels (N37 with deep link `clan_member` also gets `bell`). A row without one takes the channels its deep link type implies (see *Backfill map*). Anything still unplaced gets `["push", "inApp"]`. The migration is idempotent, and its `verify` reports 0 rows without `channels`.
- **AC-19**: `NOTIFICATION_CATALOGUE` in `@klt-cyber/shared` has an entry for every code N01 to N46, and its channels and categories match SRS §5 and §4.5 as amended here. A Vitest test asserts full coverage, that only the mutable codes carry a category, and the per code channels.
- **AC-20**: `spec/SRS.md` §4.5 is amended under the Mutable categories table to say: N41 sits under Announcements; N20 and N46 sit under reminders; N28, being one code, sits wholly under Department and clan messages and activities, reminders included; and N37 reaches the elder's web bell but not the member's.
- **AC-21**: Both surfaces read a bounded window: the read helper takes notifications newest first by `_creationTime` and stops at 90 days old. Older notices drop out of the phone centre, the bell, and both unread counts. The phone list was unbounded before, so this is a deliberate change: a 90 day old notice is history, not something waiting on you.
- **AC-22**: Account deletion (`convex/accountDeletion.ts`) deletes the user's `notificationPreferences` row along with their other personal rows.

## Decision

**Chosen option**: Option 2: a shared channel catalogue, stamped onto each row at dispatch.

One `NOTIFICATION_CATALOGUE` in `packages/shared` maps every SRS code to its channels and mute category. `dispatch` copies the channels onto the row and filters push recipients by a new `notificationPreferences` table. The phone centre and the new portal bell each read only their own channel through one shared helper, and a backfill brings old rows into line. Fuller reasoning is in [rationale.md](rationale.md).

**Implementation skills**: `convex` (`.claude/skills/convex/`) · `shadcn` (`.claude/skills/shadcn/`) · `klt-cyber-web-ui` (named in `AGENTS.md`) for the bell · `klt-cyber-brand` (named in `AGENTS.md`) and `mobile-frontend-design` for the Settings switches.

## Rationale

Reasoning and options: see [rationale.md](rationale.md).

## Feature design

**Data model sketch** (one additive schema change):

| Entity | Change | Fields |
|---|---|---|
| `notifications` (existing) | two optional fields added | `channels?: Array<"push" \| "inApp" \| "bell">` (optional only so old rows stay valid until the backfill; every new row has it) · `imageUrl?: string` (R2 key or absolute URL, as stored on the source row) |
| `notificationPreferences` (new) | one row per user with at least one muted category; no row means nothing muted. The setter deletes the row when the last mute is removed, so the table holds only people who muted something | `userId: Id<"users">` · `mutedCategories: MuteCategory[]` (deduplicated, never empty) · `updatedAt: number` · index `by_userId` |
| `notificationReads`, `notificationDismissals` | unchanged, shared by both surfaces | |

Relationships: `users` 1 to 0..1 `notificationPreferences`. Each `notifications.kind` maps through the catalogue to 0 or 1 mute category.

**Shared contract** (`packages/shared/src/constants/notifications.ts`, beside `NOTIFICATION_KINDS`):

```ts
export const NOTIFICATION_CHANNELS = ['push', 'inApp', 'bell'] as const;
export const MUTE_CATEGORIES = [
  'church_events', 'announcements', 'reminders', 'radio_live',
  'group_messages', 'mentorship', 'prayer',
] as const;
export const MUTE_CATEGORY_COPY: Record<MuteCategory, { title: string; body: string }>;
export const NOTIFICATION_CATALOGUE: Record<NotificationKind, {
  channels: readonly NotificationChannel[];
  category: MuteCategory | null; // null = not mutable
}>;
```

The catalogue's contents (P push, I in app, B bell; categories in brackets; `[]` means never dispatched):

| Codes | Channels | Category |
|---|---|---|
| N01, N02, N03, N39, N40, N45 | `[]` | none |
| N04, N07, N10, N25, N26, N29, N32, N34, N36, N38, N42, N43, N44 | P, B | none |
| N05, N06, N08, N11, N12, N15, N30, N37 | P, I | none |
| N13 | P, I, B | none |
| N31 | P | none |
| N09 | P, I | mentorship |
| N14, N24, N27, N28 | P, I | group_messages |
| N22 | P, I, B | group_messages |
| N16, N17 | P, I | church_events |
| N18, N19, N23 | P | reminders |
| N20, N46 | P, I | reminders |
| N21, N41 | P, I | announcements |
| N33 | P | radio_live |
| N35 | P, I | prayer |

**API surface** (Convex functions; "user" means `requireUser`/`getCurrentUser` from `convex/lib/authz.ts`):

| Function | Kind | Key inputs | Key outputs | Auth | Key errors |
|---|---|---|---|---|---|
| `notifications.dispatch` | internalMutation | existing args; `kind` optional in the validator, required in the TS call site types; `channels?` override; `imageUrl?` now stored | row id (internal) | internal only | empty channel kind: logs and returns, never throws |
| `notifications.sendPushOnly` (helper) | function | existing args plus a **required** `category: MuteCategory \| null` (its only caller today is N33 in `convex/lib/radioLivePush.ts`) | none | internal | none |
| `notificationPreferences.getMine` | query | none | `{ mutedCategories }` (empty array when no row), `null` signed out | user | none |
| `notificationPreferences.setCategoryMuted` | mutation | `category: MuteCategory`, `muted: boolean` | none; inserts, patches, or deletes the row when it would become empty | user | validator rejects any other category |
| `notifications.listMyNotifications` | query (changed) | none | in app rows only, now with `imageUrl` resolved | user | `null` signed out |
| `notifications.getMyUnreadNotificationCount` | query (changed) | none | unread in app count | user | 0 signed out |
| `notifications.markAllNotificationsRead` | mutation (changed) | none | none | user | marks in app rows only |
| `notifications.listMyBellNotifications` | query (new) | none | `{ items: newest 30 of { _id, title, body, imageUrl?, kind?, read, sentAt, target }, hasMore }` | user with `hasPortalAccess` | `null` signed out, `{ items: [], hasMore: false }` no access |
| `notifications.getMyBellUnreadCount` | query (new) | none | unread bell count over every bell row in the 90 day window | user with `hasPortalAccess` | 0 signed out or no access |
| `notifications.markAllBellNotificationsRead` | mutation (new) | none | none | user | marks bell rows only |
| `notifications.markNotificationRead` | mutation (unchanged) | `notificationId` | none | user | none |
| `notificationChannelsMigration.backfillChannels` / `.verify` | internalMutation / internalQuery | none | `{ updated }` / `{ missing }` | CLI only | none |

Inside `convex/notifications.ts`, `myNotificationsWithReadState` gains a `surface: "inApp" | "bell"` parameter. It reads `notifications` with `.order("desc")` (by `_creationTime`) and stops at the first row older than 90 days, instead of `.collect()` on the whole table (AC-21). It filters on channels **before** the audience match, so the costly roster resolution runs only for rows that could appear, and a `users` audience is matched with a plain `includes` check. Read and dismissal rows are fetched by the user index as today. Both surfaces' queries and mark all mutations go through it, so "which rows are mine on this surface" is defined once.

**Mute filter in `dispatch` and `sendPushOnly`**: when the kind's category is not `null`, `.collect()` the whole `notificationPreferences` table once (it holds only people who muted something), build a `Set` of user ids whose `mutedCategories` contains that category, and drop them from the push recipient list. When the category is `null`, skip the read entirely. One shared helper, `mutedUserIds(ctx, category)` in `convex/lib/notificationPreferences.ts`, serves both paths.

**Bell destinations** (`target` on each bell item, resolved server side from `deepLink` because some need a lookup; the admin app turns it into a URL in `apps/admin/lib/bellRoutes.ts` with `departmentHref`, so route strings live only in the admin app). One rule covers the bespoke portals: `bellRoutes.ts` keeps a list of the sub pages each bespoke portal has (Administration at `/admin` has no `messages`, `activities` or `stock` page; Media has its own `messages`, `activities` and `roster`). When a `department` target names a page its portal lacks, the link goes to that department's root (`departmentHref(name)`) instead. Any lookup that finds nothing (a revoked or deleted assignment, a deleted activity or department) gives `null`.

| `deepLink.type` | `target` from the server | Portal URL built by `bellRoutes.ts` |
|---|---|---|
| `profile_review` | `{ type: "profile_review", id }` | `/areas-of-service/admin/verification/<id>` |
| `department_claim` | `{ type: "department", departmentName, page: "roster" }` | `departmentHref(name)/roster` |
| `hod_notice` | `{ type: "department", departmentName, page: "messages" }` using the caller's first active `hod` department by `departments.order`; `null` if they hold none | `departmentHref(name)/messages` |
| `library_low_stock` | `{ type: "department", departmentName: "Library", page: "stock" }` | `departmentHref("Library")/stock` |
| `hospitality_follow_up` | `{ type: "department", departmentName: "Hospitality", page: "follow-ups" }` | `departmentHref("Hospitality")/follow-ups` |
| `radio_inbox` | `{ type: "radio_inbox" }` | `/areas-of-service/media/radio-inbox` |
| `costService` | `{ type: "costs" }` | `/areas-of-service/admin/costs` |
| `role_assignment` | the assignment's department → `{ type: "department", departmentName }`; `system_admin` → `{ type: "system_admin" }`; clan elder or a missing row → `null` | `departmentHref(name)` / `/system-admin` |
| `activity` | a `groupActivities` row whose `owner` is a department → `{ type: "department", departmentName, page: "activities" }`; clan owned or missing → `null` | `departmentHref(name)/activities` |
| anything else (`clan_member`, `profile`, …) | `null` | none (mark read only) |

**Backfill map** (rows without `kind`, by `deepLink.type`): `profile_review`, `department_claim`, `hod_notice`, `library_low_stock`, `radio_inbox`, `hospitality_follow_up`, `costService` → P, B. `clan_member` → P, I, B. Everything else, including the ambiguous `role_assignment` and `program`, → P, I (what the phone showed before, never the bell). The backfill reads `row.kind` first and uses this map only when it is absent. Old N13 appointment notices without a `kind` share the `role_assignment` link type with N15 removals, so they stay off the bell. That is accepted: only history is affected, and every new N13 carries its `kind`.

**Value sourcing**:

| Action | Value produced / displayed | Source |
|---|---|---|
| `dispatch` | `channels` on the row | `NOTIFICATION_CATALOGUE[kind].channels`, or the `channels` arg |
| `dispatch` | who is muted for this push | `mutedUserIds(ctx, NOTIFICATION_CATALOGUE[kind].category)`: one collect of `notificationPreferences` into a `Set`; skipped when the category is `null` or `kind` is absent |
| `dispatch` | `imageUrl` | the call site's source row: `events.coverImageUrl`, `announcements.coverImageUrl`, `groupActivities.coverImageUrl`, `weeklyPrograms.coverImageUrl`, `groupMessages.imageUrl` |
| `dispatch` | `recipientCount` | `resolveAudience` result length, before the mute filter (unchanged meaning) |
| `sendPushOnly` (N33) | who is muted | same lookup, category `radio_live`, passed by `convex/lib/radioLivePush.ts` |
| Settings switches | on or off per category | `getMine().mutedCategories`; absent row → all on |
| Settings copy | category titles and help text, always on line, no permission note, save failure message | `MUTE_CATEGORY_COPY` and `SETTINGS_COPY.notifications` (shared), text in *Settings copy* below |
| Settings "push is off" note | permission state | the existing `NotificationPermissionRow` permission source on the device |
| Bell list | `hasMore` | more than 30 bell rows matched in the window |
| Bell list | relative time text | `sentAt` and the client clock, formatted per AC-11 in Africa/Kampala |
| Bell list | `read` | a `notificationReads` row for (caller, notification) |
| Bell list | excluded when dismissed | a `notificationDismissals` row for (caller, notification) |
| Bell list | `sentAt` and "how long ago" | `_creationTime`; relative text computed on the client |
| Bell list, phone centre | image URL | `resolveMediaUrl(row.imageUrl)` at query time (signed R2 URL, re derived per read) |
| Bell list | `target` | `deepLink` plus a lookup of `departments`, `roleAssignments` or `groupActivities` (table above) |
| Bell badge | unread count | `getMyBellUnreadCount` |
| Bell visibility of data | has portal access | `hasPortalAccess(ctx, userId)` in `convex/lib/authz.ts` |
| Backfill | `channels` for an old row | `kind` → catalogue, else the backfill map, else P, I |

**Key invariants**:
1. Every row written after this feature has `channels`, and every row from a current call site has `kind` (only a reminder queued before the deploy may lack it). Readers treat a missing `channels` as `["push", "inApp"]`, never as including `bell`.
2. A mute changes only who receives a push. It never changes `channels`, the row's existence, `recipientCount`, or anyone's in app or bell view.
3. A not mutable code (catalogue `category: null`) is pushed to every resolved recipient, whatever their preferences row holds.
4. One helper decides surface membership (`myNotificationsWithReadState(ctx, userId, surface)`); no query or mutation filters channels by its own logic.
5. Mutes are read at dispatch time. Changing a switch never recalls or resends a push already queued or sent.
6. `mutedCategories` never holds a duplicate or a value outside `MUTE_CATEGORIES`, and a `notificationPreferences` row never exists with it empty. The setter adds and removes idempotently.
7. `dispatch` never throws for a bad or missing `kind`; it degrades (P, I with no category) or logs and returns, so a queued notice is never lost to an exception.

**Security model**:
- Preferences: a user reads and writes only their own row, keyed by `userId` from `ctx.auth`, never from an argument. No admin can read or set another person's mutes.
- Bell: data reaches only a signed in caller holding at least one active role assignment, and only rows whose audience resolves to them (the same audience rule as the phone). This is the real guard; showing the bell only inside the portal layout is UX. Middleware already keeps people without a role out of the portal.
- `target` carries department names and ids the caller can already reach through their own role. The portal's route layouts still enforce access when the link is followed.
- No PII is added. Preference changes are not written to `activityLogs`: a personal display choice is not a consequential state change under the `AGENTS.md` rule.

**Configuration required**: none.

**Settings copy** (goes into `MUTE_CATEGORY_COPY` and `SETTINGS_COPY.notifications`; wording may be polished in the build, meaning may not change):

| Key | Title | Body |
|---|---|---|
| `church_events` | New church events | When a church event is added, changed or cancelled. |
| `announcements` | Announcements | New announcements from the church, and messages to visitors. |
| `reminders` | Program, event and activity reminders | Reminders before services, events and your activities, and notice when a program is cancelled or restored. |
| `radio_live` | Radio: live now | A push when a program you follow goes live. Your followed programs stay saved while this is off. |
| `group_messages` | Department and clan messages and activities | Messages, activities and new leaders in your departments and clan. |
| `mentorship` | Mentorship reminders | A monthly nudge until your mentorship is confirmed. |
| `prayer` | Prayer request prayed for | When someone prays for a request you sent. |

- Group title: "What reaches your phone". Intro line: "Switching one off stops the push only. You'll still find everything in your notifications."
- Always on line: "Always on: your account and profile, your roles and departments, your Super T gate, and portal work."
- No permission note: "Push is off on this phone, so nothing will buzz until you allow it above. Your choices are saved for when you do."
- Save failure flash: "Couldn't save that change. Check your connection and try again."

**UX notes** (requirements, not layout):
- Bell: a shadcn `Popover` from `components/shadcn/popover.tsx`, with the count badge in Spline Sans Mono, unread items marked by a tonal surface shift rather than a border (No Line Rule), `EmptyState` when there are none, and a skeleton while loading. Motion is limited to the popover's own open transition; nothing animates on new arrival beyond the count changing. One `NotificationBell` component in `apps/admin/components/notifications/` replaces the four inline buttons.
- Phone centre: a small rounded thumbnail on items that have an image.
- Settings: `Switch` rows in the existing `SettingsGroup`, with a haptic on toggle and an optimistic flip that reverts with a flash message if the mutation fails.

**Critical test scenarios**:
- Happy path: an Administration HOD gets N04 → it shows in the bell with the unread count at 1, not in the phone centre; clicking opens the verification detail and the count drops to 0. Verifies **AC-3**, **AC-10**, **AC-11**, **AC-13**.
- Mute: a member mutes Announcements; publishing an announcement pushes to everyone else, not them, yet it sits unread in their phone centre with its cover image; `recipientCount` includes them. Verifies **AC-4**, **AC-5**, **AC-17**.
- Radio master switch: with `radio_live` muted and a followed program going live, no N33 push is enqueued for that user, and their follow row is unchanged. Verifies **AC-8**.
- Not mutable: a direct call to `setCategoryMuted` with `"portal_work"` or any unknown string fails validation. Verifies **AC-7**.
- Shared read: N13 read in the bell shows read in the phone list; N22 dismissed on the phone is gone from the bell. Verifies **AC-15**.
- Surface isolation: bell "mark all read" leaves an unread N21 unread on the phone. Verifies **AC-14**.
- Auth: a signed in visitor with no role gets `[]` and 0 from both bell queries; signed out gets `null` and 0. Verifies **AC-16**.
- Catalogue: the shared test fails if any of N01 to N46 lacks an entry or a not mutable code gains a category. Verifies **AC-19**, **AC-1**.
- Backfill: run twice, the second run updates 0 rows, and `verify` reports 0 missing. Verifies **AC-18**.
- Queued reminder: a `dispatch` called with the old arg shape (no `kind`) still writes a P, I row and pushes; a call with kind N39 writes nothing and does not throw. Verifies **AC-1**.
- Window: a bell row 91 days old is absent from the list and the count. Verifies **AC-21**.
- Deletion: deleting an account removes its preferences row. Verifies **AC-22**.
- Bespoke portal: an Administration HOD's `hod_notice` links to `/areas-of-service/admin`, not a missing messages page. Verifies **AC-13**.

## Migration plan

**Strategy**: additive schema, then backfill (the same rollout as `convex/notificationTargetingMigration.ts`).
**Phases**:
1. Deploy with the two optional `notifications` fields, the new table, and dispatch writing `channels` and `imageUrl`. Readers treat a missing `channels` as P, I, so old rows behave exactly as before and the bell starts empty.
2. Run `pnpm exec convex run notificationChannelsMigration:backfillChannels` (add `--prod` for production), then `…:verify` and confirm `missing` is 0. Past portal work now appears in the bell. Run it in the same deploy window as phase 1, so old portal rows without a `kind` do not linger in the phone centre.
Each deployment and each `convex run` needs your go ahead, per `AGENTS.md`.
**Rollback**: reverting the code commit restores the old readers, which ignore `channels` and `imageUrl`. The fields and the preferences table can stay in place harmlessly; no destructive step runs.
**Risks**: between phases 1 and 2 the bell shows only new notices, which is honest, not wrong. Phase 1 also removes portal only and push only rows from the phone centre for everyone, so portal users stop seeing N04, N10 and similar there. That is the SRS's intent, and the bell and the push itself still carry them.

## Build plan

Ordered as Tracer Bullet slices (the project default from the scope header): the first slice threads one category end to end through shared, Convex and the phone, then each later slice adds one surface fully.

1. **The thin thread: channels and one mute, end to end.** Add `NOTIFICATION_CHANNELS`, `MUTE_CATEGORIES`, `MUTE_CATEGORY_COPY` and the full `NOTIFICATION_CATALOGUE` to `@klt-cyber/shared` with their Vitest test. Make the additive schema change (`channels`, `imageUrl`, `notificationPreferences`). Make `kind` required in `notificationCommon` and the direct dispatch arg types (validator stays optional), stamp `channels`, log and return on empty channels, add `mutedUserIds` and apply it, and pass a `kind` at every call site, the queued reminder paths included (`scheduleReminderEntries` in `convex/lib/reminders.ts`, `events.deliverEventReminder`, the weekly program and group activity reminders). TypeScript lists the rest. Codes with no sender in the code yet (the Super T codes N29, N31 and N32, SMS credit N38, giving N42) need no work now; their feature picks the code from the catalogue. Add `notificationPreferences.getMine` and `setCategoryMuted`, and delete the row in `convex/accountDeletion.ts`. Add the `surface` parameter and the 90 day window to the read helper, and switch the phone centre, badge and mark all to `inApp`. Put the seven switches on `apps/mobile/app/settings/notifications.tsx` with the "always on" line and the no permission note. Satisfies **AC-1**, **AC-2**, **AC-3**, **AC-4**, **AC-5**, **AC-6**, **AC-7**, **AC-9**, **AC-14** (phone half), **AC-19**, **AC-21**, **AC-22**.
2. **The radio master switch.** Give `sendPushOnly` its `category` argument, pass `radio_live` from `convex/lib/radioLivePush.ts`, and point the Settings radio row's copy at the switch so follows read as "which programs" beneath it. Satisfies **AC-8**.
3. **The web bell.** Add `listMyBellNotifications`, `getMyBellUnreadCount`, `markAllBellNotificationsRead` and the server side `target` resolution. Add N37's elder `channels` override in `convex/hospitality.ts`. Build `apps/admin/lib/bellRoutes.ts` and `components/notifications/NotificationBell.tsx` (shadcn `Popover`), and swap it into the four top bars. Satisfies **AC-2** (N37), **AC-10**, **AC-11**, **AC-12**, **AC-13**, **AC-14** (bell half), **AC-15**, **AC-16**.
4. **Images.** Pass `imageUrl` from each source in AC-17 that does not yet (group messages N24 and N27, the department activity dispatch in `convex/departmentActivities.ts` that lacks it, clan activities N28, program cancel and restore N20 and N46 where missing). Resolve it with `resolveMediaUrl` in both list queries. Render the thumbnail with a load failure fallback in the phone centre and the bell. Satisfies **AC-17**.
5. **History and the SRS.** Write `convex/notificationChannelsMigration.ts` (`backfillChannels`, `verify`) with the backfill map and its Convex test. Amend `spec/SRS.md` §4.5 per AC-20. Satisfies **AC-18**, **AC-20**.

## Consequences

**Positive**:
- The SRS channel column becomes enforced data rather than a convention: a new notice picks a code and inherits the right channels and mute rule.
- Portal users get a real inbox for their work on the device where they do it.
- The phone centre stops filling with portal work and transient reminders the user cannot act on there.

**Negative / tradeoffs**:
- Every dispatch call site changes in slice 1. It is a wide diff, though TypeScript finds every one.
- The read side still scans every notification in the 90 day window per query (the existing one row per event design), and the bell adds a reactive subscriber per portal tab. The window, the channel filter before the audience match, and the cheap `users` audience check keep it well inside Convex's per query read limits at one congregation's volume. A per recipient table or flat indexed `inApp`/`bell` fields are the next step if reads are measured slow.
- Notices older than 90 days leave the phone centre, which kept everything before.
- N28 is one code, so muting "reminders" does not silence clan activity reminders. Muting "Department and clan messages and activities" does.
- Pushes still carry no image, so F4-11's "in the push where supported" stays unmet until the follow up.
- `hod_notice` opens the caller's first HOD department's messages page. An HOD of two departments may land on the other one, and an Administration HOD lands on the Administration home, which has no messages page.

**Neutral**:
- `recipientCount` keeps its meaning (audience reached in app), so the analytics notifications figures do not shift when people mute.
- Images are snapshotted as the source's stored key at send time. A later cover change does not update old notices, and a deleted R2 object shows as no image.

## Follow-up

- [ ] Push images (F4-11, push part): check whether `@convex-dev/expo-push-notifications` 0.4.x exposes `richContent`, and plan the upgrade plus the iOS notification service extension (a native build, not OTA). Until then, F4-11 is met in app and in the bell only.
- [ ] Bell destinations for `clan_member` (N37 elder) and N26 once the clan portal exists (F3-07); for N29, N32, N38 and N42 when their features ship. Add them to `bellRoutes.ts` and the server `target` map.
- [ ] Feature 10's notice code work and this feature both touch `dispatch`. If spec 0013 is still being built when slice 1 starts, rebase onto it first so the required `kind` lands once.
