# 0028. Give and Finance giving settings: rationale

The decision record behind [index.md](index.md). `/develop` builds from `index.md`; this file explains why.

## Context

KLT's members give by mobile money (MTN, Airtel) and by bank transfer, entirely outside the app. SRS principle 3 says the app never handles money and records nothing about giving. Today the Give tab is a mock: hardcoded categories, a fake "Recent transactions" list, card and recurring options the church doesn't offer, and a "success" screen that tells the member a gift was received when the app has no way of knowing. NF-18 forbids exactly that. There is no backend for giving at all.

The real job is narrow but unforgiving. The app has to put the church's correct account or pay number in front of the member, in the form their phone needs, with the least typing. A wrong digit, or a tampered number, sends a member's money somewhere else, and nobody finds out until the church notices the money missing. So the forces are accuracy of the data Finance enters, attribution of every change, and someone other than the editor seeing the change quickly. The SRS answers each one directly: only the Finance HOD edits payment details (FN2-01), the history is permanent and can't be edited (FN2-03), and the Pastoral HOD and System Admin are told at once (FN2-02).

Platform constraints shape the member side. Android lets an app open the dialer with a USSD code ready (`tel:` with `#` encoded). iPhone blocks prefilled codes containing `*` or `#`, so the code has to be copied and pasted. Mobile money codes vary by network and change over time, so the app can't hardcode them. The phone app has no clipboard module installed yet, and native modules can't ship by OTA (spec 0002).

The portal side sits on the shared department shell (spec 0012), whose capability matrix gives a System Admin everything. Finance breaks that: the SRS lets a System Admin switch a method off in an emergency but not edit it. The Pastoral HOD, who must see changes, has no Finance portal access. Notification plumbing (catalogue code N42, push plus bell, can't be muted) already exists from spec 0027, but N42 has no sender and no bell destination yet.

## Options considered

### Option 1: Finance owned giving tables, with one shared code and reference builder

Four new tables (`givingCategories`, `givingMethods` with a kind field, a single `givingSettings` row, and an append only `givingChanges`). Every mutation goes through one role helper and one history writer that also dispatches N42. The dial code and bank reference are built by pure functions in `@klt-cyber/shared`, used by the portal preview and the phone alike.

**Pros**:
- History is structured (field, old, new), so the history page, the change page and the alert all read one shape.
- The preview can't drift from what members get, because it is literally the same function.
- Role rules that break the shell matrix live in one explicit helper.

**Cons**:
- Four tables and a dedicated role helper, more than reusing generic pieces.
- Contributors must remember to route new giving mutations through `recordGivingChange`.

### Option 2: Generic key value settings plus `activityLogs`

Store giving details as entries in a generic settings table and rely on `activityLogs` metadata for history. Less schema, and it reuses an existing audit path.

**Pros**:
- Smallest schema change, and no new audit table.
- Platform audit stays in one place.

**Cons**:
- `activityLogs.metadata` is `v.any()` and gets scrubbed on account deletion (spec 0008), so old and new values are neither typed nor guaranteed to survive.
- The history page would filter the whole platform log, and "can't be edited" would rest on convention rather than on the absence of any write path.
- Typed validation per method kind becomes runtime parsing of loose values.

### Option 3: Giving details in remote config or environment variables

Keep the numbers in app config (EAS env or a remote config file) and change them through a deploy or a config push.

**Pros**:
- No schema, no portal pages.
- Changes go through code review.

**Cons**:
- Violates SRS principle 4 (editable data owned by Finance). Finance can't change anything without a developer.
- No per change notification to Pastoral, and history lives in git, which Finance can't read.
- An emergency switch off needs a deploy.

## Rationale

Option 1 is the only one that meets FN2 as written without leaning on convention. The core risk is a wrong or tampered number. Typed per kind validation catches the wrong number, the retype step catches the typo that validation can't, and the same transaction alert catches the tampering. Option 2 weakens two of those three: loose metadata can't validate per kind, and an audit trail that account deletion scrubs is not "can't be edited or deleted". Option 3 fails the SRS outright, because Finance must own the data.

The shared builder is the most important small decision. FN1-04 exists so the HOD sees what members will dial. If the portal and the phone each built the code, a fix to one would silently diverge from the other, and the preview would become a false reassurance, which is worse than no preview. Putting `buildDialCode` and `buildBankReference` in `@klt-cyber/shared` with Vitest tests follows the project's rule that anything used by more than one surface lives there.

The System Admin exception is why giving gets its own `requireGivingRole` instead of a shell capability. Making a capability that a System Admin doesn't hold would mean special casing `departmentCapabilities`, which every shell relies on. A page gate (`viewGiving`) plus explicit allowed roles per mutation keeps the exception local and visible.

### Calls made in the design conversation (the engineer chose)

- One category per payment (runner up: several; the reference holds one category, and mobile money carries none).
- A short reference code per category, set by Finance (runner up: uppercase the name; long names with spaces get cut short by banks).
- An editable surname field prefilled from the record (runner up: last name, else first name; that is wrong whenever the bank name differs).
- Show the "network doesn't pass the category on" note (honesty, NF-18).
- Whole shillings with no app limits beyond 9 digits (runner up: fixed min and max, which go stale against the networks' own limits).
- A dial pattern with `{PAY_NUMBER}` and `{AMOUNT}` placeholders (runner up: fixed fields, which break when a network reorders its code).
- Many banks, but one active method per network (runner up: many of every type, which makes members choose between MTN numbers).
- Alerts on payment details, status and reference format (runner up: the SRS's narrower list; the reference format is HOD only and rarely changed, so it costs nothing to include).
- One methods table with a kind field, an append only history table, a single settings row, and nothing ever deleted.
- A read only single change page for the Pastoral HOD (runner up: diff in the bell text only, which is cramped and has nowhere to link).
- Masked numbers in pushes (runner up: full values, which put account numbers on lock screens).
- A review dialog plus retyping the new number (runner up: review only, which lets a skimmed typo through).
- `expo-clipboard` (runner up: React Native's deprecated `Clipboard`, a dead end on newer RN versions).
- Reject stale edits (runner up: last write wins, which could silently undo an emergency switch off).
- Settings page with tabs, plus a separate history page. A tab, method screen, guidance mobile flow. A giving card on the shared dashboard. An error with Retry rather than a stale copy offline. A System Admin who can only view and switch off.
- Agent Skill search for `expo-clipboard`: declined.

### Calls made while writing (decided here, with the runner up)

- **New methods start switched off.** The HOD can test the code on a real SIM before members see it (SRS M9 known limits ask for exactly that). Runner up: created on, which is one step fewer but puts an untested code live immediately.
- **The actor is left out of N42 recipients.** They already know about their own change, and the safeguard is a second pair of eyes. Runner up: include them as a receipt, which is noise.
- **Pastoral recipient is the active Pastoral HOD only**, not the delegates, as the SRS names. Runner up: HOD plus delegates, which is wider than the SRS.
- **N42 is scheduled from inside the same mutation** with `ctx.scheduler.runAfter(0, internal.notifications.dispatch, …)`, the pattern `announcements.ts` and `costs.ts` already use. Convex commits the scheduled job with the mutation, so a committed change always has its alert queued, and delivery runs right after. Runner up: a separate sweep that finds unalerted changes later, which adds a moving part and a delay for no gain. (Corrected after the cross check: the first draft wrongly said dispatch ran in the same transaction.)
- **No change edits are rejected**, rather than silently accepted, so history never holds empty rows and nobody gets an alert about nothing.
- **Create also needs the number typed twice.** The first entry is when a typo is most likely, and a method created off is still one switch away from members.
- **Reorders write one history row per call and never alert.** Order isn't a payment detail (FN2-02), but it is still a change Finance can audit.
- **`by_entityId_at` index** for "last changed" lookups, rather than copying the last change onto each row. One index, no derived value to keep in sync.
- **Connection state drives the offline error** on the phone, because a Convex client keeps its last result while disconnected, and an old account number on screen is the exact risk this feature exists to remove.
- **Category stale check uses `updatedAt`** rather than a separate version field, to keep the confirmed data model unchanged. A timestamp token is enough at this edit rate.
- **The surname is cut to A to Z, at most 20 letters, and the reference is capped at 40 characters**, because bank reference fields commonly reject punctuation and truncate long values. When the surname is empty, the separator is dropped, so the reference never ends in a dangling `-`.
- **The method order on Give is banks, then MTN, then Airtel.** Only banks can number more than one, so only banks need ordering.
- **The actor's name is resolved at read time** from `users`, not copied into the history row. Account deletion anonymises the users row on purpose (spec 0008). Copying the name would defeat that, and `actorRole` keeps the audit meaning.
- **The phone push for N42 opens `/portal-work`**, matching every other portal work notice (spec 0027), because the change page is a portal page.
- **No seed data.** Real giving details are launch content (F5-12). A fake seed number is the one kind of placeholder this feature must never ship.
