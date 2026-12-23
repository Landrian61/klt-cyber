# Verify: Mobile shell and Home slots · spec 0035 · updated 2026-12-23
_Steps derived from spec 0035 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._

## UI / manual (preview build on staging, as a verified member unless stated)

### Tabs
- [ ] The tab bar shows Home, Radio, Give, Updates, Community, in that order, and no More → AC-1
- [ ] Open Community → the member directory, with the app top bar, title "Community", no back arrow; search, filters, sharing note and a member card all work → AC-2, AC-4
- [ ] As a visitor, open Community → the "complete your profile" invitation; as a pending profile, the "with Administration" note; as a sent back profile, the edit and resubmit note → AC-2
- [ ] Open a link to `/members` (for example `npx uri-scheme open <scheme>://members`) → the Community tab opens → AC-3

### Menu
- [ ] Tap the menu button → a panel with Events & Programs, Tower of Faith, Library, Help & Support, in that order → AC-5
- [ ] Each item opens its screen; Events & Programs leads on to programs and past events → AC-6
- [ ] No Admin, Media, Booking, Inquiries or Procure tile anywhere; nothing shows a lock → AC-7
- [ ] The panel closes on choosing an item, tapping outside it, tapping the menu button again, and Android back → AC-8

### Home
- [ ] With an event for the whole church and an activity in one of your departments this week → both show under Coming up, tagged "Church" and with the department's name → AC-9
- [ ] Cancel one of them in the portal → it stays, marked Cancelled, with its reason → AC-9
- [ ] Tap each card → the same detail screen the Events screen opens → AC-10
- [ ] With nothing coming up → no Coming up heading → AC-11
- [ ] Featured still shows featured events → AC-12

### Already built (AC-13)
- [ ] Bell opens notifications with the unread count; avatar opens My Profile (M1-03)
- [ ] Airplane mode: banner when data had loaded, full offline state with retry on a cold start (M1-04)
- [ ] Themes, welcome and vision, today's devotional (M2-01 to M2-03)
- [ ] Live now card shows only while the radio is live, and opens Radio (M2-04)
- [ ] This week's programs, with a cancelled occurrence marked (M2-05)
- [ ] As a visitor, pending and sent back: the membership status card (M2-07)
- [ ] Empty sections do not render (M2-08)
- [ ] Appoint a test user to a role → the notice opens the role screen explaining the portal (M8-01)

## Commands

- [ ] `cd packages/shared && pnpm exec vitest run appShell` → green → AC-1, AC-5, AC-7
- [ ] `cd apps/mobile && pnpm exec tsc --noEmit` → no errors

## Acceptance-criteria coverage

AC-1, AC-5, AC-7 by the shared test and by hand; AC-2 to AC-4, AC-6, AC-8 to AC-12 by hand on a preview build; AC-13 by hand.
