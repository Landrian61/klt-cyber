# 0027. Rationale: notification channels, category mutes and the web bell

The decision record behind [index.md](index.md). `/develop` builds from the index; this file says why.

## Context

The notification system (`convex/notifications.ts`) stores one row per notice, not per recipient. It resolves the audience twice: when it sends, and again whenever someone reads. Every row a user is in the audience for shows in the phone's in app centre. The SRS §5 catalogue, though, gives each notice a specific set of channels. Some are push and web bell only (portal work such as N04 profile review), some are push only (reminders such as N18), and only some belong in the in app centre. The code has no idea of a channel, so portal work and transient reminders crowd the phone centre, and there is nothing a bell could filter on.

Since spec 0013, rows can carry a `kind` (the SRS code), but only about half the 37 dispatch call sites set it. The schema comment already says this feature would "make it universal and map codes to mute categories". F4-19 needs exactly that mapping: seven categories can be muted, and muting stops push only. R1-07's per program radio follows already exist (spec 0019, N33), sent through a separate push only path with no row.

The portal shows a bell button on four top bars, and none has a click handler. F4-10 scopes the bell narrowly: portal work only, never general member content.

The push component (`@convex-dev/expo-push-notifications` 0.3.1) has no image field, and `dispatch` discards the `imageUrl` its callers pass. Media is stored as R2 keys (sometimes as absolute URLs) and signed on read by `resolveMediaUrl`, so a notification cannot just hold a ready made URL.

Not deciding leaves the SRS channel column unenforced, every new notice guessing where it shows, and F4-10, F4-11 and F4-19 unmet for a congregation that went live on 29 November 2026.

## Options considered

### Option 1: Look up the catalogue at read time, store nothing

Add the shared catalogue, but leave rows as they are. The phone and the bell each look up `NOTIFICATION_CATALOGUE[row.kind]` while reading.

**Pros**:
- No schema field and no write path change beyond requiring `kind`.
- A catalogue fix applies to every row at once.

**Cons**:
- N37 needs different channels for the member and the elder under one code, so it would need an invented sub code or a special case in every reader.
- Rows without a `kind` cannot be placed without inferring from the deep link at every read, forever.
- Editing the catalogue rewrites history: a notice could vanish from someone's bell after they had seen it.

### Option 2: Shared catalogue, channels stamped on the row at dispatch (chosen)

The catalogue is the default. `dispatch` copies the channels onto each row, with a per call override, and one backfill places old rows.

**Pros**:
- Each row states where it belongs, so readers filter on data, and the N37 split is a one line override.
- History is stable: a later catalogue edit affects only new notices.
- One backfill settles legacy rows once, instead of inference at every read.

**Cons**:
- Two sources of truth in principle (the catalogue and the stored copy). The test and the dispatch path keep new rows aligned, but an old row can differ from today's catalogue.
- Needs a migration to run in each deployment.

### Option 3: Each call site passes its channels by hand

Make `channels` a required `dispatch` arg and write it out at all 37 call sites.

**Pros**:
- Fully explicit at the point of sending.
- No central table to keep in step.

**Cons**:
- 37 hand written copies of the SRS column, which is the drift the shared package exists to prevent (`AGENTS.md`).
- The mute category still needs a central map, so it does not remove the catalogue anyway.

### Mute storage, considered alongside

A new `notificationPreferences` table was chosen over a `users.mutedNotificationCategories` field. `AGENTS.md` keeps `users` as base identity and authorization. A settings concern there would grow the identity table and couple it to a notification feature. One indexed lookup per dispatch, or one small table scan for a whole church audience, costs nothing at this scale.

## Rationale

The forces are that the SRS already defines channels per code, one code (N37) splits by recipient group, and legacy rows lack codes. Option 2 is the only one that handles all three without special cases in the readers. Stamping the channels at send time matches how the system already treats `recipientCount`: the fact is recorded when it is known, not reconstructed later from data that has since changed. Keeping the defaults in `@klt-cyber/shared` honours the repo rule that a contract used by more than one surface lives there once, and the Vitest test turns the SRS §5 table into something CI checks.

The engineer's choices shaped the rest. Mutes apply to push only and are read at dispatch time. The radio switch is a master over follows, so the existing follow rows stay untouched. Read state is shared through the existing `notificationReads`, with no surface column. The bell is a popover of the newest 30 with no delete, because portal work is acted on, not filed. Push images are deferred rather than taking on a component upgrade or a second push sender in this feature: the in app and bell images deliver most of F4-11, and the push half needs a native iOS build anyway.

Recommendations made while writing (decided here, with the runner up):
- **Bell destinations resolved server side as a `target` object, turned into URLs in the admin app.** Some need a database lookup (department name from an id), and route strings belong to the admin app. Runner up: store an href on the row at dispatch, rejected because portal routes would leak into Convex and go stale when routes move.
- **`hod_notice` opens the caller's first HOD department's messages page.** The notice row names the sender's department, not the reader's. Runner up: no destination, rejected because the notice is then a dead end in the bell.
- **Images stored as the source's raw value and resolved on read.** R2 URLs are signed and expire. Runner up: store a resolved URL, which would break within the signing lifetime.
- **N28 maps wholly to group messages.** It is one SRS code covering created, changed, cancelled and reminder. Runner up: split it into two codes, rejected as an SRS catalogue change wider than this feature; the amendment records the behaviour instead.
- **No `activityLogs` entry for preference changes.** A personal display choice is not a consequential state change. Runner up: log every toggle, which adds noise to the audit trail with no reader.
- **The channel filter runs before the audience match in the read helper, over a 90 day window,** so the bell's extra subscription stays cheap and bounded. Runner up: a per recipient fan out table, or flat indexed `inApp`/`bell` fields, the right move only once reads are measured to be slow.
- **`kind` is required in TypeScript, optional in the Convex validator** (a fix from the cross check). Reminders are queued days ahead with the old arg shape, and a required validator would reject them when they fire. Runner up: drain or reschedule queued jobs at deploy, which is fragile and needs a coordinated window.
- **Portal access for the bell uses `hasPortalAccess`,** the same rule the middleware applies, so the bell and the portal door never disagree. Runner up: a bare active role check, which could drift from the middleware.
- **Mutes are looked up with one table collect per dispatch,** and a user's row is deleted when they unmute everything. An array field cannot be indexed by membership, and the table holds only people who muted something. Runner up: a row per (user, category) with an index, which is more rows for no gain at this scale.
