# Verify: Pastoral Home content, church overview, Radio inbox · spec 0029 · updated 2026-12-23
_Steps derived from spec 0029 acceptance criteria and its Value sourcing table. `/check verify` runs these; `/test` locks the durable ones._

You'll want five portal accounts on the dev deployment: the Pastoral HOD, a Pastoral delegate, a System Admin who holds no Pastoral role, an Administration delegate, and the Media HOD. You'll also want one member account on the phone, and a Pastoral roster member if one exists.

## UI / manual

### Access
- [ ] As the Pastoral HOD, the delegate and the System Admin, open `/areas-of-service/pastoral` → the sidebar shows Home content, Radio inbox and Church overview → AC-1, AC-2
- [ ] As the Administration delegate, the Media HOD and the Library HOD, open `/areas-of-service/pastoral/home-content`, `/radio-inbox` and `/church-overview` → not found on all three → AC-1, AC-2
- [ ] No sidebar entry reads "Radio Insights" yet → AC-19

### Home content
- [ ] The Themes section lists every theme, newest period first. Create, edit and delete a monthly theme → each works and each appears in the activity log → AC-4
- [ ] As the Administration delegate, call `themes:createTheme` from the dashboard's function runner → refused → AC-4
- [ ] Delete every monthly theme that covers the first of next month → "Next month has no theme yet." names the month, on the Themes section and the Dashboard. Add one starting on the 1st → the warning goes → AC-5
- [ ] Add a theme starting on the 10th of next month only → the warning stays → AC-5
- [ ] Open `/system-admin/content` → it lands on `/areas-of-service/pastoral/home-content`. The System Admin sidebar has no Content entry → AC-6
- [ ] Welcome: type a name of 81 characters → rejected. Upload a 6 MB photo, then a GIF → each rejected with a plain message. Save a name, a message and a JPEG photo → saved → AC-7, AC-10
- [ ] Replace the photo → the old object is gone from R2 shortly after (check the bucket or the scheduled function log) → AC-7
- [ ] Vision: save a vision and three core values, reorder them, remove one, try a thirteenth → the thirteenth is refused → AC-8
- [ ] Open Home content in two tabs, save in one, then save in the other → "This changed since you opened it. Review the latest and try again." and a "Load the latest" button; nothing you typed is lost until you press it → AC-9
- [ ] The activity log shows each save with who saved it and which sections changed → AC-9

### Home on the phone
- [ ] With nothing saved, Home shows no Welcome and no Our vision card → AC-11
- [ ] Save the welcome only → the Welcome card appears under the theme banner without an app release; Our vision still hidden → AC-11
- [ ] A message over 280 characters is cut on the card and shown whole after a tap → AC-11
- [ ] Save the vision and values → the Our vision card shows them in the saved order → AC-11

### Radio inbox
- [ ] As the Pastoral HOD, open Radio inbox during or after a broadcast → items grouped by broadcast, newest first; a new submission from the phone appears without a reload → AC-12
- [ ] A prayer request shows no sender anywhere. With the browser's network panel open, mark it prayed for, hide it and unhide it → no response carries the sender → AC-12, AC-13, AC-14
- [ ] A testimony shows the sender's name → AC-12
- [ ] As the Pastoral delegate, mark a prayer request prayed for → it shows who and when, and the sender gets "The pastoral team has prayed for your request." Press again → the first mark stays → AC-13
- [ ] Mark a testimony read on air → it shows who and when, and nobody is notified → AC-13
- [ ] As the Media HOD on Media's inbox page, mark read on air → works. No Hide button is shown → AC-13, AC-14
- [ ] As Pastoral, hide a testimony → it leaves Pastoral's list and Media's list at once. Switch on "Show hidden" → it shows who hid it and when. Unhide → it is back on both lists → AC-14
- [ ] Hide a prayer request, then try to mark it prayed for from the function runner → refused → AC-14
- [ ] Click an N34 bell item as the Pastoral HOD → it opens `/areas-of-service/pastoral/radio-inbox` → AC-15

### Church overview
- [ ] Every department is listed with its HOD or "No HOD", delegate count and verified roster count; paused departments come last and are marked. Every clan is listed with its elder or "No elder" and its verified member count → AC-16
- [ ] Open a department → its roster with names, photos, positions, phones and emails, and no buttons. Open a clan → its verified and pending members the same way → AC-17
- [ ] The membership section shows verified, pending and sent back totals and the twelve month chart, and the same numbers as Administration's analytics page → AC-18
- [ ] As the Pastoral HOD, call `roles:assignRole`, `memberProfiles:verifyProfile` and `departmentMemberships:removeDepartmentMember` from the function runner → each refused → AC-3

### Dashboard
- [ ] As the Pastoral HOD, the Dashboard shows the five cards: inbox (last 7 days, split by type), themes, without leaders, membership totals, last week's listening. The shared roster and claims section sits below them → AC-20
- [ ] Hide an item → the inbox count drops by one → AC-20
- [ ] Revoke a department's HOD → it appears under "without leaders". A paused department with no HOD never appears → AC-20
- [ ] On a fresh deployment with no broadcasts, the listening card shows an empty state, not zeros → AC-20

### Notices
- [ ] As the Pastoral HOD, Messages offers "Send a notice to HODs" and it arrives for the chosen HODs. As the delegate, it isn't offered → AC-21

### Value sourcing (one step per row)
- [ ] Welcome card fields come from `homeContent`: edit each in the portal and watch the phone follow
- [ ] Vision card order follows `coreValues` order: reorder and watch the phone follow
- [ ] Next month warning reads monthly `themes` covering the first of next Kampala month (above)
- [ ] Mark names are read at view time: rename the marker's account and the mark shows the new name
- [ ] Overview leaders come from active role assignments: revoke a delegate and the count drops
- [ ] Roster contacts match the member's profile phone and account email
- [ ] Membership totals equal Administration's analytics page
- [ ] Dashboard inbox counts leave out hidden items (above)
- [ ] Last week's listening matches the Media dashboard for the same broadcast

## Commands
- [ ] `pnpm --filter @klt-cyber/shared test -- homeContent` → all pass → AC-7, AC-8, AC-10
- [ ] `pnpm exec vitest run --config convex/vitest.config.ts pastoral radioInbox permissions` → all pass → AC-1, AC-3, AC-4, AC-9, AC-12 to AC-14, AC-22, AC-23
- [ ] `pnpm exec tsc --noEmit -p convex`, `pnpm --filter admin exec tsc --noEmit -p .`, and in `apps/mobile` `pnpm exec tsc --noEmit -p .` → clean

## Acceptance-criteria coverage
- AC-1, AC-2, AC-19: Access
- AC-3: Church overview (function runner step) and the Convex test command
- AC-4 to AC-10: Home content, plus the shared and Convex test commands
- AC-11: Home on the phone
- AC-12 to AC-15: Radio inbox, plus the Convex test command
- AC-16 to AC-18: Church overview
- AC-20: Dashboard
- AC-21: Notices
- AC-22, AC-23: Convex test command
