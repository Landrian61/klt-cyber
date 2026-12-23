# 0035. Mobile shell and Home slots: rationale

The decision record behind [index.md](index.md). `/develop` builds from the index; this file explains why.

## Context

Feature 12 in `docs/scope/scope.md` (Track B) says "Spec: not yet captured". Reading the app against its "Done when" on 23 December 2026:

- **Missing**: the Community tab (M1-01), a top-bar menu holding only working items (M1-02), and church events plus the member's own activities tagged on Home (M2-06). Home called `events.listUpcomingEvents`, which returns church events only, although `upcoming.listUpcomingForMember` already exists for exactly this (its own comment names Home and M2-06).
- **Already built**: theme banner, today's devotional, "Live now" (spec 0019), this week's programs with cancelled occurrences (spec 0009), the membership status card (`ProfileCompletionBanner`, which already covers become a member, pending and sent back), hiding empty sections, the offline banner and retry (spec 0003), the bell and avatar, and the role notice screen (`app/role-notice.tsx`). Welcome and vision on Home come from spec 0029 (feature 19, PR 85).

## Options considered

### Where the menu lives

1. **Drop down panel under the top bar, opened by a menu button (chosen).** The SRS names a "top-bar menu". A panel that drops from the top bar keeps the same look as the old More panel (rounded panel, scrim behind), so nothing new has to be designed, and it frees the fifth tab slot for Community.
2. **A side drawer.** More code (a drawer navigator around the tabs), and it changes how the whole app is laid out for four items.
3. **Keep More as a tab and add Community as a sixth.** Six tabs do not fit on small Android phones at the current label size, and the SRS lists five.

### How Community becomes a tab

1. **Move the directory into a component used by the tab, and redirect `/members` (chosen).** One directory, no copy, and old links still land in the right place.
2. **Make the tab push `/members`.** Then tapping a tab leaves the tab bar behind, which is not how the other tabs behave.

### Where the tab and menu lists live

In `packages/shared`, with a test, because the mobile app has no unit test runner (the repo's pattern since spec 0008 is to put testable rules in `packages/shared`). The test pins the SRS lists so a later change cannot quietly bring back a locked or dead item.

## Assumptions to confirm

- **Menu button icon and place.** A "menu" icon to the left of the bell. Easy to change.
- **"Events & Programs" opens the Events screen.** That screen already links to programs and past events, so one menu item covers the SRS line "Events & Programs (including past events)" without a new hub screen.
- **Coming up keeps 8 items** like the old Upcoming events row.
