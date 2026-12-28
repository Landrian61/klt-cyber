# Verify: Radio Insights · spec 0032 · updated 2026-12-23
_Steps derived from spec 0032 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._

You'll want: a Media roster member, the Media HOD, Pastoral's HOD, the System Admin, a portal user with none of those roles, and some listening in the app across a few programs, at least one one-off broadcast and one Super T Tuesday, by members of two clans.

## UI / manual

### Access
- [ ] As the Media roster member, open Media → **Insights** shows in the sidebar and the page opens → AC-1, AC-2
- [ ] As Pastoral's HOD, open Pastoral → **Radio Insights** shows and opens → AC-1, AC-2
- [ ] As the System Admin, both open → AC-1
- [ ] As the portal user with no role, type both URLs → "not found" → AC-2

### Live
- [ ] Start the radio on a phone → within a minute the live card shows 1 listening and the broadcast's name → AC-5
- [ ] Stop it → the count drops by itself → AC-5

### Filters and numbers
- [ ] With the default last 30 days, the three headline figures show, each with a change or "New" → AC-3, AC-6
- [ ] Programs are ranked by hours; the one-off shows by its own name with "One-off" → AC-7
- [ ] Clan, gender, age group and department breakdowns show; a row with one or two listeners reads "Fewer than 3 listeners" → AC-8, AC-9
- [ ] Pick one program → every listening section changes; the city section does not, and says why → AC-4, AC-13
- [ ] "Where people listen" is a ranked list with Hours and Share columns and no map; the shares of the listed cities add up to about 100% when there are 20 cities or fewer → AC-13, AC-14
- [ ] Pick a clan and a gender together → only matching listening is counted → AC-4
- [ ] Set an end date after today, or a start after the end → the page explains and does not run → AC-3
- [ ] Copy the page address into a new tab → same filters, same numbers → AC-3

### When and Super T
- [ ] The day chart has one point per day; the heatmap's busiest cell matches when people listened → AC-10, AC-11
- [ ] The Super T section lists each clan's gates held, observed and not observed, and listening during their gates → AC-12

### PDF
- [ ] Press Download PDF → the print view shows the church name, the range, every filter in words, the time, and every section with its charts; the print dialog saves a PDF → AC-15

### Privacy
- [ ] Nowhere on the page or the PDF is a person named → AC-16

## Automated
- [ ] `pnpm exec vitest run packages/shared/src/constants/__tests__/radioInsights.test.ts` → AC-17, AC-18
- [ ] `pnpm exec vitest run --config convex/vitest.config.ts radioInsights` → AC-1, AC-16, AC-18
