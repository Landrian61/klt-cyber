# Verify: Mentorship confirmation and reminders · spec 0030 · updated 2026-12-23 (after build)
_Steps derived from spec 0030 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._

You'll want a verified member on the phone whose mentorship is Enrolled, a member whose profile is still waiting for verification, and three portal accounts: the Administration HOD, an Administration delegate and a Media HOD.

## UI / manual

### Asking
- [ ] As the verified member, open Edit profile, choose Completed, change your occupation too, and save → saved; occupation changed; Mentorship reads "Completed, awaiting confirmation" on Edit profile and Profile → AC-1, AC-2
- [ ] The Administration HOD and delegate get "A mentorship completion is waiting for confirmation" by push and in the web bell; the bell opens the Mentorship page → AC-4
- [ ] Save Completed again → no second notice → AC-2
- [ ] Choose Enrolled and save → the request leaves the Mentorship page; status Enrolled → AC-2
- [ ] As the member waiting for verification, open Edit profile → the Completed chip can't be chosen, as before → AC-3
- [ ] As a verified member who also uses the portal, with a request waiting, change your phone in the portal's Account settings and save → the request is still on the Mentorship page; the Mentorship field reads "Completed, awaiting confirmation" → AC-2

### Confirming
- [ ] As the Administration delegate, open Mentorship → the request with name, photo, clan, status, when asked and the certificate photo. The sidebar shows the count → AC-6
- [ ] Not confirmed, with the note "Please bring the certificate" → the member's phone gets "Your mentorship isn't confirmed yet" with the note; Edit profile shows the note → AC-8
- [ ] Ask again, then Confirm → the member gets "Your mentorship is confirmed"; the Mentorship chips are locked → AC-7
- [ ] Open Mentorship in two tabs, confirm in one, then press Not confirmed in the other → "This request changed. The list has the latest." → AC-9
- [ ] As the Media HOD, open `/areas-of-service/admin/mentorship` → no access → AC-10

### Reminding
- [ ] As a verified member who isn't confirmed and has no request, Home shows "Complete your mentorship"; tapping it opens Edit profile. As a confirmed member, and while a request waits, it is gone → AC-11, AC-13
- [ ] On dev, run `mentorship:sendMentorshipReminders` from the dashboard → the not confirmed member gets the reminder; run it again → nothing new → AC-12
- [ ] Mute Mentorship reminders in Notification settings and clear `mentorshipRemindedAt`; run it again → the item shows in the app's notifications, no push → AC-12

## Automated
- [ ] `pnpm exec vitest run --config convex/vitest.config.ts mentorship` passes → AC-16
