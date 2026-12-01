# Verify: Notification settings, web bell, images · spec 0027 · updated 2026-12-01
_Steps derived from spec 0027 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._

## Before you start
- [x] `pnpm convex` is running, so the schema (`notifications.channels`, `notifications.imageUrl`, `notificationPreferences`) and functions are live on your dev deployment
- [x] `pnpm exec convex run notificationChannelsMigration:verify` → note `missing` (old rows); then `…:backfillChannels` → `{ updated: N }`; run it again → `{ updated: 0 }`; `…:verify` → `{ missing: 0 }` → AC-18

## UI / manual: phone
- [ ] As an Administration HOD with the phone app, have a visitor submit a profile → N04 pushes, does NOT appear in the phone's notification centre, the phone badge does not rise → AC-3
- [ ] Publish an announcement with a cover → it shows in the phone centre with a 48 by 48 rounded thumbnail; break the image (delete the R2 object) → the row shows the megaphone icon and keeps its layout → AC-17
- [ ] Settings → Notifications → seven switches in this order: New church events, Announcements, Program, event and activity reminders, Radio: live now, Department and clan messages and activities, Mentorship reminders, Prayer request prayed for; all on by default; the "Always on: …" line beneath → AC-6
- [ ] Switch Announcements off on phone A, open Settings on phone B signed in as the same user → it shows off there too → AC-6
- [ ] With Announcements off, publish an announcement → no push to that user (others get one), yet it sits unread in their phone centre; the analytics recipient count includes them → AC-4, AC-5
- [ ] Turn airplane mode on, flip a switch → it flips back and "Couldn't save that change…" shows → AC-6 (UX notes)
- [ ] Deny push permission in system settings, reopen Settings → Notifications → the switches still work and the "Push is off on this phone…" note shows → AC-9
- [ ] Switch Radio: live now off while following a program; let it go live → no N33 push; Followed radio programs still lists the follow; switch it on, next live → push arrives → AC-8
- [ ] Switch everything off, then get verified (N05) → the push still arrives (not mutable) → AC-7
- [ ] A notice older than 90 days (set `_creationTime` via a seeded row on a dev deployment) is absent from the phone centre and badge → AC-21

## UI / manual: portal bell
- [ ] As an Administration HOD in the portal, a new profile submission → the bell shows a red mono badge `1` live, without reloading → AC-10
- [ ] Open the bell → the N04 item shows title, body, `now`/`5m`, an unread tint, and no thumbnail; click it → `/areas-of-service/admin/verification/<id>` opens, the popover closes, the badge drops to 0 → AC-11, AC-13
- [ ] Bell on all four top bars (Administration, a `[slug]` department, Media, System Admin) shows the same list and count → AC-10
- [ ] An HOD notice (N25) to an Administration HOD → click opens `/areas-of-service/admin` (Administration has no messages page), not a 404 → AC-13
- [ ] A Hospitality clan assignment (N37) → the elder sees it in the bell AND the phone centre; the member sees it only on the phone; clicking it in the bell marks it read and the popover stays open (no destination yet) → AC-2, AC-13
- [ ] Mark N13 (an appointment) read in the bell → it shows read on the phone; delete an N22 on the phone → it is gone from the bell → AC-15
- [ ] "Mark all read" in the bell → bell count 0; an unread announcement on the phone stays unread → AC-14
- [ ] With more than 30 bell items, the popover lists 30 and says "Showing the latest 30", while the badge shows the full count (or `99+` above 99) → AC-10, AC-11
- [ ] No bell items → "Nothing waiting for you"; on a slow connection the skeleton shows first → AC-11
- [ ] Events, announcements, reminders, department messages and radio never appear in the bell → AC-12
- [ ] A department activity (N22) with a cover → the bell shows its thumbnail and opens `…/activities` for that department (Media → `/areas-of-service/media/activities`) → AC-17, AC-13

## Commands
- [x] `pnpm --filter @klt-cyber/shared test -- notifications.test.ts` → catalogue coverage and per code channels pass → AC-19
- [x] `pnpm test:convex -- notificationChannels` → 23 tests pass (dispatch channels, mutes, surfaces, window, bell targets, deletion, backfill) → AC-1 to AC-5, AC-7, AC-8, AC-10 to AC-16, AC-18, AC-21, AC-22
- [ ] `npx tsc -p convex --noEmit`, and `npx tsc --noEmit` in `apps/admin` and `apps/mobile` → clean; remove `kind` from any `notificationCommon` call → typecheck fails → AC-1
- [x] On a dev deployment: `pnpm exec convex run notifications:dispatch '{"title":"t","body":"b","audience":{"type":"all"},"deepLink":{"type":"x","id":"y"},"kind":"N39"}'` → no row written, a `console.error` in the logs, no throw → AC-1
- [ ] Same without `kind` → a row with `channels: ["push","inApp"]` → AC-1
- [ ] `pnpm exec convex run` a `setCategoryMuted` with `"portal_work"` → validation error → AC-7
- [ ] Delete a test account that muted something → its `notificationPreferences` row is gone → AC-22
- [x] `spec/SRS.md` §4.5 has the five bullets under the Mutable categories table → AC-20

## Value sourcing checks
- [ ] Row `channels` comes from the catalogue: send N21 and N13, compare with `NOTIFICATION_CATALOGUE` → `["push","inApp"]` and `["push","inApp","bell"]`
- [ ] Muted set is read at dispatch time: mute, then publish; unmute, then publish → only the second pushes (no recall of the first)
- [ ] `imageUrl` is the source's stored key, signed on read: change an event's cover after the notice was sent → the old notice keeps the old image
- [ ] `recipientCount` is counted before the mute filter: 3 recipients, 1 muted → count 3
- [ ] N33 mute uses `radio_live`: mute only Announcements → N33 still pushes
- [ ] Bell relative time is in Africa/Kampala: an item 8 days old sent at 23:30 UTC shows the next day's date
- [ ] Bell `target` uses the caller's first HOD department by `departments.order`: an HOD of two departments opens the lower ordered one's messages page
- [ ] Bell access uses `hasPortalAccess`: a verified Media roster member with no role sees bell items; an unverified visitor gets an empty list

## Acceptance-criteria coverage
- AC-1 Commands (dispatch, typecheck) · AC-2 portal N37 · AC-3 phone N04 · AC-4 and AC-5 phone mute · AC-6 Settings order, sync, save failure · AC-7 not mutable, validator · AC-8 radio master switch · AC-9 push off note · AC-10 badge on four bars · AC-11 popover content, 30 limit, empty, skeleton · AC-12 no member content · AC-13 destinations · AC-14 mark all per surface · AC-15 shared read and dismiss · AC-16 Value sourcing access, Convex tests · AC-17 thumbnails · AC-18 backfill · AC-19 shared test · AC-20 SRS · AC-21 90 day window · AC-22 deletion
