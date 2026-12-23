# 0031. Clan portal and Super T: rationale

**Date**: 2026-12-23

## Context

The hub has shown clan elders a tile since spec 0012, but the page behind it was never built, so every elder gets a missing page. Spec 0010 already built the member's side of clan content: `groupMessages` and `groupActivities` take a clan owner, the app shows them under "My groups" and in the activity list tagged with the clan, the notification audience `clan` reaches verified clan members, and the Year Planner already reads clan activities. What is missing is the elder's side, the Super T rota, and Media's view of it. Radio (spec 0019) is live, so listening data and the Super T program exist; Super T is recognised by its seed key and is never recorded.

## Options considered

### Option 1: Reuse the group tables; store one row per touched gate (chosen)

The portal writes the existing tables, so nothing changes in the app for messages and activities. The Super T plan is pure arithmetic over the clan order, so it is computed, never stored: if the church reorders clans, next week follows. A gate row exists only once it matters (someone assigned, Media marked it, or it ended), which keeps the table to at most 24 rows a week.

- Good: no change to member reads; plan and storage cannot disagree; history is a plain index read.
- Bad: the clan for a slot is copied onto the row when written, so history keeps the old clan if the order later changes. That is what history should do.

### Option 2: Pre-create 24 gate rows every week with a cron

- Good: every read is a simple row read.
- Bad: a missed cron run leaves an empty week that looks like 24 unassigned gates; rows exist for weeks nobody looks at.

### Option 3: Treat a clan as a department in the existing department shell

- Good: reuses five working pages.
- Bad: a clan has no roster, no delegates and no HOD; the shell's capability model would need a third kind of leader threaded through every check. The pages the clan needs are different too (Super T, Listening).

## Assumed decisions (owing ratification)

1. **The gate reminder goes one hour before the gate**, overnight included. The SRS says "reminded before it" without a time.
2. **Media's page is for everyone with Media's radio work**, roster members included, not only Media's leaders. Super T is radio work, and the people on duty in the studio are the ones who need the phone numbers. If the church prefers leaders only, it is a one-line change.
3. **A gate with people assigned counts as observed unless Media marks it**, since nothing else records who showed up. Media can mark from the gate's start until the week's Super T ends, and undo a mark in that time.
4. **Next of kin and address stay hidden from elders**, even though the SRS says "full profiles". They are private contact details that Administration holds, and Pastoral was given the same limit in spec 0029.
5. **Listening covers the last 30 days of broadcasts.**
6. **History covers the last 12 weeks.**
7. **One person may hold both of their clan's gates.** The SRS does not forbid it, and small clans may need it.

## Risks

- An elder who forgets to assign leaves gates empty; the two Sunday reminders and Media's empty-gate view are the mitigation.
- The hourly recording run is the only writer of outcomes. If it misses an hour, the next run catches up, because it records every ended gate of the week that has no outcome yet.
