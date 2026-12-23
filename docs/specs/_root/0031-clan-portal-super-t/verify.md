# Verify: Clan portal and Super T · spec 0031 · updated 2026-12-23
_Steps derived from spec 0031 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._

You'll want: a clan elder (say Judah's), the System Admin, a Media roster member, a Media HOD, a portal user with no clan role, two verified members of Judah and one still waiting for verification, and a phone signed in as one of the verified members.

## UI / manual

### The portal
- [ ] As Judah's elder, open the hub and tap the Judah tile → the clan portal opens on Members, with Members, Super T, Listening, Messages and Activities in the sidebar → AC-1, AC-3
- [ ] As the System Admin, the hub shows all 12 clans; open Levi → the portal opens → AC-2
- [ ] As the portal user with no clan role, type `/elder/<Judah's id>` → back on the hub → AC-1

### Members
- [ ] Members lists the verified members first, then the waiting member marked "Waiting for verification" → AC-4
- [ ] Open a member → full profile without next of kin or address → AC-5

### Messages and activities
- [ ] Send "Prayer meeting moved to Friday" → the phone gets it and it shows under My groups; the message is listed → AC-6, AC-7
- [ ] Delete it → gone from the list and from My groups → AC-7
- [ ] Create an activity for next week → the phone is told and sees it tagged Judah; it shows on the Year Planner → AC-8, AC-11
- [ ] Change only its description → no notice. Change its time → notice. Cancel it → notice → AC-9

### Listening
- [ ] With the phone member having listened to a broadcast in the app, open Listening and pick it → their name with minutes; "1 of 2 members listened" → AC-12

### Super T
- [ ] Open Super T → Judah's two gates with times 12 hours apart, the Monday 4PM deadline → AC-13, AC-14
- [ ] Assign the phone member to the first gate → the phone gets "Your Super T gate" with the time, and Home shows the card → AC-16, AC-19
- [ ] Try to add a third person → refused; try to add the waiting member → not offered → AC-15
- [ ] On dev, set a gate to start within the hour → the phone gets the reminder once → AC-17
- [ ] As Media, open Super T in the Media portal → 24 gates in order with names and phones; empty ones marked after the deadline → AC-21, AC-24
- [ ] Once a gate has started, mark it not observed → Judah's elder gets the notice; undo → AC-22
- [ ] After the gate ends (or by running `superT:recordEndedGates` on dev) → the history shows observed or not observed → AC-20, AC-23

## Automated
- [ ] `pnpm exec vitest run --config convex/vitest.config.ts clanPortal superT` passes → AC-25 to AC-27
- [ ] `pnpm --filter @klt-cyber/shared exec vitest run superT` passes → AC-13
