# 0035. Mobile shell and Home slots

**Date**: 2026-12-23
**Status**: In Progress

## Summary

The app's shell does not match SRS §4.6.1 yet. The tab bar has Home, Radio, Give, Updates and a "More" button whose panel holds Members next to a locked Admin tile and three tiles that do nothing (Media, Booking, Inquiries, Procure). The directory is three taps away, and nothing on the panel says which tiles work. Home also lists church events only, while the SRS asks for the member's own department and clan activities beside them, tagged.

This spec gives the app its five real tabs (Home, Radio, Give, Updates, Community), moves everything else into a menu on the top bar with only working items, and switches Home's upcoming list to the same merged, tagged list the Events screen already uses. Everything else feature 12 names is already built and is only checked here: the theme, the welcome and vision (spec 0029), today's devotional, "Live now", this week's programs with cancelled occurrences, the membership status card, empty sections hidden, the offline state, and the role notice screen.

## Requirements

**User stories** (SRS M1-01, M1-02, M2-06):
- As a user, I move between Home, Radio, Give, Updates and Community from the tab bar.
- As a user, I open Events & Programs, Tower of Faith, Library and Help & Support from a menu on the top bar, and every item there works.
- As a member, Home shows church events and my departments' and clan's activities together, each tagged with who it belongs to.

**Acceptance criteria**:

*Tabs*
- **AC-1**: The tab bar shows exactly five tabs, in this order: Home, Radio, Give, Updates, Community. There is no "More" tab. The order and labels come from `APP_TABS` in `packages/shared`.
- **AC-2**: Community is the member directory (spec 0022) as a tab: the same list, search, filters, sharing note and member card as today's `/members`, with the app's top bar above it and no back button. A visitor, a pending profile or a sent back profile sees the existing membership gate there (M5-05).
- **AC-3**: `/members` still opens, and lands on the Community tab, so any old link keeps working.
- **AC-4**: The tab bar highlights Community while it is open, and the top bar's title reads "Community".

*Top-bar menu*
- **AC-5**: The top bar has a menu button (left of the bell, labelled "Menu" for screen readers). It opens a panel listing exactly: Events & Programs, Tower of Faith, Library, Help & Support, in that order, from `APP_MENU_ITEMS` in `packages/shared`.
- **AC-6**: Each item opens its screen: Events & Programs opens `/events` (whose existing link leads on to programs and past events), Tower of Faith opens `/tower`, Library opens `/library`, Help & Support opens `/settings/help`.
- **AC-7**: Nothing in the menu is locked, greyed or does nothing. The Admin, Media, Booking, Inquiries and Procurement tiles are gone, and so is the More panel. A shared test fails if any item lacks a route.
- **AC-8**: The panel closes when an item is chosen, when the scrim behind it is tapped, when the menu button is tapped again, and on Android back.

*Home*
- **AC-9**: Home's "Coming up" section reads `upcoming.listUpcomingForMember` (spec 0010) with a limit of 8, in place of `events.listUpcomingEvents`. Each card shows the item's tag (`Church` for an event, the department or clan name for an activity) and, for a cancelled item, the "Cancelled" mark and reason, as the Events screen does. "See all" opens `/events`.
- **AC-10**: Tapping a Coming up card opens the same detail screen the Events screen opens for that row (`/item-detail?kind=<kind>&id=<id>`).
- **AC-11**: Coming up is hidden while the list is empty (M2-08), and counts toward Home's "has any data" offline check.
- **AC-12**: The Featured slider is unchanged.

*Already built, checked only*
- **AC-13**: The rest of feature 12's "Done when" already holds and is checked in `verify.md`, not rebuilt: M1-03 (bell and avatar), M1-04 (offline banner and retry), M2-01 (themes), M2-02 (welcome and vision, spec 0029), M2-03 (today's devotional), M2-04 ("Live now", spec 0019), M2-05 (this week's programs, cancelled occurrences marked, spec 0009), M2-07 (membership status card), M2-08 (empty sections hidden), M8-01 (role notice screen).

## Decision

**Chosen option**: a five tab shell plus a drop down menu panel under the top bar, the tab and menu lists kept in a shared constant with a guard test, and Home reusing the Events screen's merged list. See [rationale.md](rationale.md).

## Feature design

**Data model**: no change. **Backend**: no change; `upcoming.listUpcomingForMember` already exists and is audience filtered (spec 0021).

**Shared** (`packages/shared/src/constants/appShell.ts`, exported from the index):
- `APP_TABS`: `{ key, label }[]` for home, radio, giving ("Give"), updates, community.
- `APP_MENU_ITEMS`: `{ key, label, route }[]` for events, tower, library, help.
- `APP_MENU_LABEL`: "Menu".

**Mobile**:

| Where | Change |
|---|---|
| `app/(tabs)/community.tsx` | new tab, renders the directory |
| `app/members.tsx` | becomes a redirect to `/(tabs)/community` |
| `components/directory/members-screen.tsx` | the directory screen moved out of `app/members.tsx`, with an `embedded` prop that drops the back header and the top safe area inside the tab |
| `app/(tabs)/_layout.tsx` | five tabs, no More state, menu state for the top bar |
| `components/navigation/bottom-nav-bar.tsx`, `bottom-navigation.tsx` | five tabs from `APP_TABS`, More and its panel removed |
| `components/navigation/top-bar.tsx` | menu button |
| `components/navigation/app-menu.tsx` | new menu panel (replaces `more-panel.tsx`, which is deleted) |
| `app/(tabs)/index.tsx` | Coming up from `listUpcomingForMember` |

**Security model**: no new data access. The directory keeps its own server side visibility rules (spec 0022); Coming up keeps its audience filtering (spec 0021, AC-12).

## Build plan

1. [ ] **Shared lists.** `appShell.ts` and its test, satisfies **AC-1**, **AC-5**, **AC-7**
2. [ ] **Five tabs.** Community tab, the directory moved into a component, `/members` redirect, bottom bar from `APP_TABS`, satisfies **AC-1** to **AC-4**
3. [ ] **Top-bar menu.** Menu button, the panel, More panel removed, satisfies **AC-5** to **AC-8**
4. [ ] **Home Coming up.** Merged tagged list on Home, satisfies **AC-9** to **AC-12**

## Consequences

**Positive**: the directory is one tap away; nothing in the app looks locked or broken; Home and the Events screen answer "what is coming up" from one query.

**Negative / tradeoffs**: the top bar gains a fourth control, so the page title has slightly less room on small phones. The Featured slider can show an event that also appears in Coming up, as it does today.

## Follow-up

- "My groups" on the Updates tab is feature 15, not this spec.
- Removed tiles (Media, Booking, Inquiries, Procurement, Admin) are out of scope for Phase 01 per SRS §4.6.1; bringing any back is a new spec.
