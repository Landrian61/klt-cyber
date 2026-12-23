# 0032. Radio Insights: rationale

**Date**: 2026-12-23

## Context

Radio (spec 0019) records every listening stretch in the app against a broadcast, and keeps a separate count of listening seconds per city and day with no person attached. Super T (spec 0031) records each gate's outcome. Nothing shows any of it yet. The SRS asks for one analytics view with seven filters, a PDF, and a map, and it says, twice, that no named person and no single person's location may ever be shown (RI1-07, RI1-09, NF-02).

## Options considered

### Option 1: Work the report out on demand in an action (chosen)

An action reads the broadcasts in the range, pages through their listening stretches, reads the few facts it needs about the people in them, and passes everything to one pure counting function in `@klt-cyber/shared`. Only totals come back.

- Good: nothing new is stored about anyone; any filter combination works; the counting is one pure function that is easy to test; a long range is paged, so no single read goes past Convex's limits.
- Bad: the report is not reactive and takes a moment on a long range.

### Option 2: A reactive query over the raw tables

- Good: the page updates by itself.
- Bad: a year of listening can be far more rows than one Convex query may read, so long ranges would fail.

### Option 3: A nightly rollup table of totals

- Good: fast reads.
- Bad: unique listeners cannot be added up across days or groups, so the rollup would need people in it after all, or would give wrong unique counts. Every new filter would need a new rollup. Yesterday's numbers would be missing until the night run.

## Assumed decisions (owing ratification)

1. **The map.** *Asked of Andrew on 2026-12-23, not yet answered.* Radio keeps only the city name today (from Cloudflare's view of the connection, spec 0019). To draw a map, the page needs a point for each city. The suggested way: keep each city's centre point alongside its name, from the same Cloudflare lookup, and draw dots on a world map with a small map package. The other way: no map, and the ranked city list stands as the section. The rest of the feature does not wait on this.
2. **Breakdown rows with fewer than 3 listeners are hidden.** The SRS only bans names, but a filter like "Judah, female, 36 and over" could point at one person even without a name. Three is the smallest number that stops a row being one person. The constant is `RADIO_INSIGHTS_MIN_GROUP`.
3. **A stretch belongs to the day its broadcast starts**, and its seconds are spread evenly from when it started, to place them on hours and gates. The app records how long someone listened, not each second, so this is the closest honest placement.
4. **The longest range is 366 days**, so a whole year fits and the action's time stays bounded.
5. **Age is worked out at the end of the range** from the birth year. Someone who gave no birth year is "Age not given".
6. **Membership status means Visitor or Member** on the account, not the profile's verification state.
7. **Media's roster members see Insights**, because they hold `manageRadio`, which the SRS gives the radio pages. Pastoral's roster does not, as in spec 0029.

## Risks

- A very long range with heavy listening is the slowest case. It is paged, and the 366 day limit bounds it.
- Spreading seconds evenly is an estimate for a stretch that paused; the totals are exact, only their placement in hours is estimated.
