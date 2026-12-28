# 0032. Radio Insights

**Date**: 2026-12-23
**Status**: In Progress

## Summary

Media, Pastoral's leaders and the System Admin get one page that shows what the radio and Super T produce. It opens on how many people are listening in the app right now and what is on air. Below that, for the dates and filters chosen, it shows total listening hours, unique listeners and average time per listener against the period before, the programs ranked, listening by clan, gender, age group and department, listening over time, a heatmap of the busiest days and hours, Super T observation and listening by clan, and the cities people listen from. Every number is a total. No name, phone number or single person's listening ever leaves the server. A Download PDF button prints the same page, filters and dates included, in the portal's own look.

## Requirements

**User stories**:
- As Media, I see whether the radio is reaching people and which programs they come for, so I plan the schedule on evidence.
- As Pastoral, I see which parts of the church listen and which do not, so I know where to encourage.
- As either, I take a PDF of what I see to a meeting.

**Acceptance criteria** (the contract; each is checkable on its own):

*Who sees it*
- **AC-1**: Radio Insights is open to anyone holding `manageRadio` (Media's HOD, delegates and roster members), Pastoral's HOD and delegates, and the System Admin. The live query returns null and the report action is refused for everyone else, checked on the server. (SRS 4.9.2, PS3-04)
- **AC-2**: Media's sidebar shows **Insights** under the radio pages, at `/areas-of-service/media/insights`. Pastoral's sidebar turns on the **Radio Insights** entry spec 0029 reserved, at `/areas-of-service/pastoral/radio-insights`. Each page has a print route beside it. The URLs show "not found" to anyone without the matching capability.

*Filters*
- **AC-3**: The filters are: date range, program, clan, gender, age group, department and membership status. The range defaults to the last 30 days ending today in Kampala, must start on or before its end, must not end after today, and may cover at most 366 days. Program lists every program that aired in the range and every one-off broadcast by name. The other filters list every clan, both genders, the four age groups, every active department and Visitor or Member. Every filter but the range starts at "All". The filters live in the page address, so a copied link and the PDF show the same thing. (RI1 filters)
- **AC-4**: The program filter applies to every listening section. The five person filters (clan, gender, age group, department, membership status) keep only listening by people who match all of them. Someone with no value for a filtered field (no clan, no birth year, no member profile) is left out while that filter is set. Membership status comes from the person's account (Visitor or Member).

*Live*
- **AC-5**: A live card shows the number of people listening in the app now (the radio probe's count, spec 0019) and the name of the broadcast on air, or "Nothing on air". It updates by itself and ignores the filters. (RI1-01)

*Totals and programs*
- **AC-6**: Three headline figures: total listening hours, unique listeners, and average time per listener (hours divided by unique listeners). Each shows its change against the period of the same length just before the range, as a percentage, or "New" when the earlier period had none. (RI1-02)
- **AC-7**: Programs are ranked by listening hours, each with its unique listeners. A one-off broadcast is listed by its own name and marked One-off. (RI1-03)

*Who listens*
- **AC-8**: Listening hours and unique listeners by clan, by gender, by age group and by department, each sorted by hours. Age is worked out from the birth year at the end of the range and put in the church's four age groups. A person in two departments counts in both, and the breakdown says so. People with no clan, no birth year or no department show as "No clan", "Age not given" and "No department". (RI1-04)
- **AC-9**: Any breakdown row with fewer than 3 listeners shows "Fewer than 3 listeners" in place of its numbers, so no row can stand for one person. The headline figures and the program ranking are not hidden. (RI1-09, NF-02)

*When*
- **AC-10**: Listening over time: hours and unique listeners for each day of the range. (RI1-05)
- **AC-11**: A heatmap of listening hours by weekday and hour of the day, in Kampala time. (RI1-05)

*Super T*
- **AC-12**: For the Tuesdays in the range, each clan's gates held, observed and not observed, read from the Super T record (spec 0031), and the listening hours and unique listeners during that clan's gate hours on the Super T broadcast. The clan filter narrows this to one clan; the person filters apply to the listening figures; the program filter does not apply. (RI1-06)

*Where*
- **AC-13**: Listening hours by city for the range, from the city totals spec 0019 keeps, ranked. These totals hold no person and no program, so only the date range applies to them, and the section says so. (RI1-07)
- **AC-14**: No map (Andrew's decision, 28 December 2026; rationale, decision 1). AC-13's ranked list is the whole section, and each row also shows its share of all city listening in the range, from `radioInsightsCityShares` in `packages/shared`. The share counts every city in the range, including any past the list's 20 row limit.

*PDF*
- **AC-15**: Download PDF opens the print view with the same filters. It shows the church name, "Radio Insights", the date range, every filter in words, the time it was made and every section, charts included, in the portal's look, then opens the browser's print dialog, which saves it as a PDF. (RI1-08)

*Privacy and counting*
- **AC-16**: No response carries a user id, name, phone number, email or a row for one person. The report is built on the server and only totals leave it. (RI1-09, NF-02)
- **AC-17**: A listening stretch belongs to the range when its broadcast starts in the range (Kampala days). Its seconds are spread evenly from the moment it started, which is what places them on days, hours and Super T gates. A stretch still open counts as it stands.

*Tests*
- **AC-18**: Tests cover: who may see it; the range rules; every filter, alone and together, including someone with no profile; the totals, the previous period and "New"; programs ranked with one-offs; the four breakdowns with the department double count and the hidden rows; the day series; the heatmap hours, including a stretch that crosses an hour; Super T observation and gate listening; the city totals for the range; and that nothing in the result names a person.

**Value sourcing**:

| Value shown | Comes from |
|---|---|
| Listening now, on air | `radioStatus.inAppListeners` and its current broadcast |
| Broadcasts in the range | `radioBroadcasts.by_startsAt` |
| Listening | `listeningSessions.by_broadcastId`, for those broadcasts |
| Clan, gender, birth year | `memberProfiles.by_userId` |
| Membership status | `users.role` |
| Departments | `departmentMemberships.by_userId_status`, active only |
| Super T outcomes | `superTGates.by_week_slot` |
| Cities | `listeningByCity.by_dateKey` (new index) |

**Key invariants**:
- Only totals leave the server.
- The same filters always give the same numbers, on the page and in the PDF.
- A breakdown row never stands for fewer than 3 people.

**Security model**:

| Action | Media (`manageRadio`) | Pastoral HOD or delegate | System Admin | Anyone else |
|---|---|---|---|---|
| Live card | Yes | Yes | Yes | No (null) |
| Report and PDF | Yes | Yes | Yes | No (refused) |

**Configuration required**: none. One new index on an existing table, so nothing to migrate.

**Critical test scenarios**: the AC-18 list.

## Build plan

Tracer Bullet slices.

1. **Shared counting.** Filters, the range rules, labels, age groups and the pure function that turns stretches and people into every total. Satisfies **AC-3**, **AC-4**, **AC-6** to **AC-11**, **AC-17**
2. **Backend.** `convex/radioInsights.ts`: the live query, the report action and its internal reads, the Super T and city sections, the new index. Satisfies **AC-1**, **AC-5**, **AC-12**, **AC-13**, **AC-16**
3. **The page.** The shared `RadioInsightsPage` with its filters, cards and charts, mounted in Media and in Pastoral, with the sidebar entries. Satisfies **AC-2**, **AC-3**, **AC-5** to **AC-13**
4. **PDF.** The print view on both routes. Satisfies **AC-15**
5. [x] **City shares instead of a map.** Decision 1 was made: no map. The city list gains a Share column. Satisfies **AC-14**
6. **Tests.** `packages/shared/src/constants/__tests__/radioInsights.test.ts` and `convex/radioInsights.test.ts`. Satisfies **AC-18**

**Where the page lives**: `apps/admin/components/radio/insights/` holds `RadioInsightsPage`, the shared `RadioInsightsReportView` (used by the page and the print view, so the PDF says exactly what the screen says), `RadioInsightsPrintPage`, the chart body loaded on demand and the `useRadioInsightsReport` hook, which drops an answer for filters that have since changed. Media mounts it at `media/insights` (and `media/insights/print`), Pastoral at `[slug]/radio-insights` (and its `print`).

## Decision

**Chosen option**: Option 1: build the report on demand in a Convex action that reads the raw listening and keeps only totals, with one shared, pure counting function.

**Implementation skills**: `convex` · `klt-cyber-web-ui` · `shadcn`

## Rationale

See [rationale.md](rationale.md).

## Feature design

**Data model sketch**: one additive index.

| Table | Change | Notes |
|---|---|---|
| `listeningByCity` | add index `by_dateKey` `["dateKey"]` | reads a date range without scanning every city |

**How the report is built**: the action checks the caller, reads the broadcasts that start in the range (and in the period before it), reads their listening stretches a page at a time, reads the clan, gender, birth year, account role and departments of the people in them, and hands all of that to the shared `buildRadioInsights` function. Only the function's result, which holds totals and labels, goes back to the page.

**API surface** (`convex/radioInsights.ts`):

| Function | Gate | Notes |
|---|---|---|
| `radioInsights.getLive` | viewer, else null | AC-5 |
| `radioInsights.getFilterOptions` | viewer, else null | programs, one-offs, clans and departments for the range (AC-3) |
| `radioInsights.getReport` (action) | viewer, else refused | AC-6 to AC-13 |
| internal reads | | broadcasts, stretch pages, people, Super T rows, cities |

## Consequences

**Positive**:
- Media and Pastoral see the radio's reach without anyone exporting data by hand.
- Nothing new is stored about people. The report is worked out when it is asked for and thrown away.

**Negative / tradeoffs**:
- The report is not live: it is worked out when the page opens or the filters change, and a Refresh button works it out again. Only the live card updates by itself.
- A long range takes a few seconds to work out.

**Neutral**:
- City totals cannot be filtered by person or program, by design (spec 0019, AC-16).

## Follow-up

- [x] Product: decide how the map gets its places (rationale, decision 1): no map, city list only (Andrew, 28 December 2026).
- [ ] Product: confirm the other assumed decisions in the rationale.
