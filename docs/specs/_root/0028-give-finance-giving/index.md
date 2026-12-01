# 0028. Give and Finance giving settings

**Date**: 2026-12-01
**Status**: In Progress

## Summary

Members give outside the app. The Give tab only shows the church's real bank and mobile money details and helps the member start a payment: on Android it opens the phone dialer with the full code ready, and on iPhone it copies the code. Finance keeps those details in the web portal. Only the Finance HOD can change a payment detail, every change is kept in a history that can't be edited, and every change to a payment detail or a method's on/off status alerts the Pastoral HOD and the System Admins straight away. The app never records an amount, a giver or a payment, and the mock screens that pretended to (fake history, "gift received") are removed.

## Requirements

**User stories**:
- As a member, I pick what I'm giving towards and how, and the app gives me exactly what my bank or phone needs, so I can give in a minute without typing a long code.
- As a member on mobile money, I see the name the network will show before I pay, so I know the money goes to the church.
- As the Finance HOD, I keep the church's payment details correct, and I see the exact code members will get before I save, so a typo never sends money to the wrong place.
- As a Finance delegate, I keep the giving categories tidy, but I can't touch account numbers.
- As the Pastoral HOD or a System Admin, I'm told at once whenever payment details change or a method is switched on or off, and I can see exactly what changed, so tampering can't go unnoticed.
- As a System Admin, I can switch a payment method off in an emergency without being able to edit it.

**Acceptance criteria** (the contract; each is checkable on its own):

*Member Give flow (mobile)*
- **AC-1**: The Give tab lists the active giving categories in Finance's order (name, plus description when present) and the active payment methods (banks in Finance's order, then MTN, then Airtel). The member picks exactly one category and one method. The data is live: Finance's edits show without an app release. (M9-01, M9-02)
- **AC-2**: When Finance switches off a category or method the member has selected, it leaves the screen at once. If the member is on that method's screen, the screen shows "This payment option was just switched off" and returns them to Give. Nothing stale is left on screen.
- **AC-3**: When there is no active payment method, or no active category, the Give tab shows only "Giving details are being updated. Please check back soon." with no flow. (M9-08)
- **AC-4**: The bank screen shows bank name, account name, account number, branch, the note (when present) and a ready made reference. Each has its own one tap copy button with a haptic tap and a short "Copied" confirmation. (M9-03)
- **AC-5**: The reference is built by `buildBankReference` from the reference format: `{CATEGORY}` becomes the category's `referenceCode`, and `{SURNAME}` becomes the text in a "Surname for the reference" field. That field is prefilled from the member's `memberProfiles.lastName`, else `users.lastName`, else empty, and the member can edit it (it is prefilled again on every visit, never saved). The surname is cleaned in this order: strip accents (Unicode NFD, then drop combining marks, so é becomes E), uppercase it, keep only letters A to Z, and cap it at 20 letters. When the cleaned surname is empty, `{SURNAME}` is removed along with one separator character (`-`, `/` or space) next to it, taking the one after it if there is one, else the one before it. If the finished reference would be longer than 40 characters, the surname is shortened until it fits, and the category code is never cut. Nothing typed here is stored or sent to the server. The Vitest cases for `buildBankReference` must include at least these:

  | Format | Code | Surname typed | Reference |
  |---|---|---|---|
  | `{CATEGORY}-{SURNAME}` | `TITHE` | `Okello` | `TITHE-OKELLO` |
  | `{CATEGORY}-{SURNAME}` | `TITHE` | (empty) | `TITHE` |
  | `{CATEGORY}-{SURNAME}` | `BLDG` | `O'Brien-Nsubuga` | `BLDG-OBRIENNSUBUGA` |
  | `{CATEGORY}-{SURNAME}` | `SEED` | `Mukasá` | `SEED-MUKASA` |
  | `GIVE {SURNAME} {CATEGORY}` | `TITHE` | (empty) | `GIVE TITHE` |
  | `{CATEGORY}/{SURNAME}/KLT2026PLEDGEFUND` | `MISSIONS12` | `Ssekandiwanyana` | `MISSIONS12/SSEKANDIWAN/KLT2026PLEDGEFUND` (44 characters cut to 40 by shortening the surname only) |

  (M9-03, FN1-05)
- **AC-6**: The mobile money screen shows the recipient name first and largest, above the amount: "MTN will show: KINGDOM LIFE TABERNACLE". Under it is one line: "The network doesn't pass your giving category on to the church." (M9-06, SRS M9 known limits)
- **AC-7**: The amount is whole Uganda shillings: digits only, no leading zero, from 1 up to 999,999,999. It is shown with thousands separators in the numerals face. The action button stays disabled until the amount is valid. The app sets no other limits, because the network enforces its own. `buildDialCode` puts the amount into the code as raw digits, with no separators or currency.
- **AC-8**: On Android, "Open dialer" builds the code with `buildDialCode(pattern, payNumber, amount)` and opens `tel:` with every `#` encoded as `%23`, so the dialer shows the full code ready. The member presses call and enters their PIN (and on a dual SIM phone picks the SIM). The app never places the call. If the dialer can't open, the app copies the code instead and says so. Because some Android dialers open without the full code, "Copy code" stays on screen as a second action under "Open dialer". (M9-04)
- **AC-9**: On iPhone, the button is "Copy code". It copies the full code and shows three short steps: open Phone, paste into the keypad, press call. It never opens `tel:` with `*` or `#` in it. (M9-05)
- **AC-10**: After the member opens the dialer or copies the code (mobile money), or taps "I've copied the details" (bank), a guidance screen says: complete the payment on your phone, and expect a confirmation message from MTN, Airtel or your bank. It has a single "Done" button back to Give. It never says "gift received", never shows an amount as given, and calls no server function. (M9-07, NF-18)
- **AC-11**: The mock flow is gone: hardcoded categories, "Recent transactions", "View full history", card and recurring options, anonymous giving, the old amount, confirm and success screens, and `giving-flow-context`. The tab is labelled "Give". No giving value (category, method, amount, surname) is sent to Convex from the phone. (M9-07, SRS §2.3 principle 3)
- **AC-12**: When giving details can't load (a server error), or the Convex connection is down (`useConvexConnectionState` reports it is not connected, even though the client still holds an older result), Give and both method screens show "Can't load giving details. Check your connection." with a Retry button. They never show a previously loaded copy of any account or pay number. Loading shows a skeleton, not an empty state. A signed out user is routed to sign in, the same as the other tabs.

*Finance giving settings (web portal)*
- **AC-13**: The Finance department's sidebar shows "Giving settings" and "Change history" to the Finance HOD, Finance delegates and System Admins, gated by the new scoped capability `viewGiving`. Any other caller (another department's HOD, the Pastoral HOD, a Finance roster member) gets the shell's not found on both URLs. (SRS 4.11.2, 4.11.3)
- **AC-14**: "Giving settings" has four tabs: Categories, Bank accounts, Mobile money, Reference format. Each list shows on items and off items, with off items under an "Off" filter, along with when and by whom each was last changed.
- **AC-15**: The Finance HOD and delegates can add a category, rename it, edit its description and reference code, reorder categories, and switch them off and back on. Rules: name 1 to 60 characters, unique among active categories ignoring case. Description up to 200. Reference code 2 to 12 characters, A to Z and 0 to 9 only, stored uppercase, unique among all categories, on or off. Categories are never deleted. A System Admin sees the tab read only. (FN1-01)
- **AC-16**: Only the Finance HOD can add or edit a bank method: bank name (1 to 60), account name (1 to 80), account number (digits only, 6 to 20, after `normaliseDigits` strips spaces), branch (1 to 60), optional note (up to 200; empty counts as absent). A new method is created switched off. (FN1-02)
- **AC-17**: Only the Finance HOD can add or edit an MTN or Airtel method: dial pattern, pay number (digits only, 4 to 15, after `normaliseDigits`) and recipient name (1 to 60). The dial pattern must start with `*`, end with `#`, contain `{PAY_NUMBER}` and `{AMOUNT}` exactly once each, and otherwise contain only digits, `*` and `#`. A new method is created switched off. (FN1-03)
- **AC-18**: While editing a mobile money method, the form shows the exact code a member would get for a sample amount (default 10,000, editable), built live by the same `buildDialCode` the phone uses. The sample amount follows the AC-7 rule. It shows "Pattern incomplete" instead while the pattern or sample amount is invalid. (FN1-04)
- **AC-19**: Creating a method, or saving any change to a payment detail field (bank name, account name, account number, branch, note, dial pattern, pay number, recipient name), opens a review dialog. It lists old and new for every changed field (new only on create), plus the sample code for mobile money. On create, and whenever the account number or pay number changed, the HOD must type the number again, and Save stays disabled until it matches. "Changed" and "matches" compare values after `normaliseDigits`, so a difference only in spaces is not a change. The server enforces the same rule: `createMethod` and `updateMethod` reject unless `confirmNumber` (put through `normaliseDigits`) equals the new number. An `updateMethod` whose details equal the stored ones is rejected with "Nothing changed", and it writes no history row and sends no alert.
- **AC-20**: Only the Finance HOD can set the reference format. Until it is first saved, the format is `{CATEGORY}-{SURNAME}`. Rules: must contain `{CATEGORY}` exactly once, may contain `{SURNAME}` at most once, otherwise only A to Z, 0 to 9, `-`, `/` and space, and is 3 to 40 characters long. The tab previews the result for a sample category and the surname "OKELLO". (FN1-05)
- **AC-21**: The Finance HOD can switch any method on or off. A System Admin can switch a method **off** only. Switching an MTN or Airtel method on while another method of that network is active is rejected with a message naming the active one. That check relies on Convex's serialisable transactions (optimistic concurrency), so two switch ons racing can't both commit. Switching off the last active method asks for confirmation first: "Members will see 'Giving details are being updated' until a method is switched back on." Finance delegates can do neither. (FN1-06, SRS 4.11.2)
- **AC-22**: Every giving mutation checks the caller on the server through `requireGivingRole`. A delegate calling a payment detail, switch or reference format mutation, a System Admin calling anything other than switch off, and anyone outside Finance calling any giving mutation all get an authorization error, and nothing is written. Each of these is covered by a Convex test. (FN2-01)
- **AC-23**: Every method update, method switch and reference format save sends the version it was opened at. If the stored version has moved on, the save is rejected with "This changed since you opened it. Review the latest and try again.", and the form reloads. Category edits do the same with `expectedUpdatedAt`.

*History and alerts*
- **AC-24**: Every giving mutation that changes data writes exactly one `givingChanges` row in the same transaction: the actor, their role, the entity, the action, and the field by field old and new values (both, for an update, and new only for a create). It also writes one `activityLogs` entry (action `giving.<entity>.<action>`, `departmentId` Finance, metadata holding the change id only, never the values). No mutation updates or deletes a `givingChanges` row. An edit that changes nothing is rejected and writes no row (category edits too). The `changes` list is written like this, with field names matching the form labels and every value a plain string (empty counts as absent):
  - `created`: every field, new only.
  - `updated`: only the fields that changed, old and new.
  - `switched_on` / `switched_off`: one entry, `{ field: "Status", old: "Off", new: "On" }` or the reverse.
  - `reordered`: one row per reorder call, with `entityId` `"categories"` or `"banks"`, `entityLabel` "Category order" or "Bank order", and one entry per item whose position moved (`{ field: <item label>, old: "3", new: "1" }`).
  - Reference format: `entityType` `"settings"`, `entityId` `"settings"`, `entityLabel` "Reference format", one entry `{ field: "Reference format", old, new }` (old is the default when no row existed).

  (FN2-03, NF-05)
- **AC-25**: "Change history" lists changes newest first, 25 per page with "Load more", filterable by Categories, Bank accounts, Mobile money and Reference format. Each row shows when (Kampala time), who and their role, what changed, and the full old and new values. When the actor's account has been deleted, the row shows the anonymised name that spec 0008 leaves on the users row, and the role stays. (FN2-03)
- **AC-26**: Creating a method, any change to a payment detail field, switching a method on or off, and saving the reference format each schedule N42 from the same mutation (`ctx.scheduler.runAfter(0, internal.notifications.dispatch, …)`). That makes the alert atomic with the change (scheduled if and only if the change commits), and it is delivered right after, best effort like every push. It goes to the active Pastoral HOD and every active System Admin, except the person who made the change, as push plus bell, and it can't be muted. Category changes and every reorder (categories and banks) don't alert. When that recipient list is empty (for example the Pastoral HOD seat is vacant and the actor is the only System Admin), nothing is scheduled. The `givingChanges` row records `notified: true` only when N42 was scheduled for at least one recipient. (FN2-02)
- **AC-27**: The N42 push and bell text names the method, what changed and who did it, with account and pay numbers masked to their last four digits, for example "MTN pay number changed by Jane Nabirye (Finance HOD): ••4821 → ••7730". Dial pattern changes say "dial code changed" and show no values. Names, bank, branch and on/off status show in full.
- **AC-28**: The bell item opens `/giving-changes/<changeId>`, a read only page showing that one change in full (who, role, when, every field's old and new value, unmasked). The Finance HOD, Finance delegates, the active Pastoral HOD and System Admins can open it. Anyone else gets not found. On the phone, tapping the N42 push opens `/portal-work?type=giving_change`.
- **AC-29**: The Finance department Dashboard shows a "Giving at a glance" card (Finance only): number of active categories, each active method with when and by whom it was last changed, and a warning "No payment method is on. Members see 'details being updated'." when none is active. It also warns "The Pastoral HOD seat is empty, so giving alerts reach System Admins only." when there is no active Pastoral HOD. (SRS 4.11.3 Dashboard)

*Shared rules and data*
- **AC-30**: `@klt-cyber/shared` holds the giving Zod schemas (category, bank details, mobile money details, reference format), `normaliseDigits`, `buildDialCode`, `buildBankReference` and `maskDigits`. The portal, the phone and Convex all use them, and they have Vitest tests covering every rule in AC-5 (including its table), AC-7, AC-17, AC-19 (normalisation) and AC-20.
- **AC-31**: No table stores an amount, a giver or a payment. Giving rows and their history are kept permanently. Deleting an account removes nothing from `givingChanges`; the actor shows as the anonymised user (spec 0008). (SRS §9 Giving, NF-04)

## Decision

**Chosen option**: Option 1: Finance owned giving tables, with one shared code and reference builder.

Giving details live in four new Convex tables owned by Finance. Every change is checked by role on the server, written to an append only history and, for payment details, alerted to Pastoral and System Admin. The phone builds the dial code and bank reference with the same shared functions the portal previews with, and it records nothing.

**Implementation skills**: `convex` (`.claude/skills/convex/`) · `klt-cyber-web-ui` (per `AGENTS.md`, for the portal pages) · `klt-cyber-brand` (per `AGENTS.md`, for the mobile screens) · `shadcn` (`.claude/skills/shadcn/`, for the portal tabs, dialogs and tables)

## Rationale

Reasoning, the options weighed and every smaller call made while writing: see [rationale.md](rationale.md).

## Feature design

**Data model sketch** (one additive schema change, all new tables):

| Table | Field | Type | Notes |
|---|---|---|---|
| `givingCategories` | `name` | string, required | 1 to 60, unique among active ignoring case (mutation enforced) |
| | `description` | string, optional | up to 200 |
| | `referenceCode` | string, required | 2 to 12, `[A-Z0-9]`, uppercase, unique among all rows (mutation enforced) |
| | `sortOrder` | number, required | |
| | `active` | boolean, required | |
| | `updatedAt` | number, required | also the stale edit token |
| | indexes | | `by_active_sortOrder` [`active`, `sortOrder`], `by_referenceCode` |
| `givingMethods` | `kind` | `"bank" \| "mtn" \| "airtel"` | |
| | `details` | union by kind | bank: `{ kind: "bank", bankName, accountName, accountNumber, branch, note? }`; mtn/airtel: `{ kind: "mtn" \| "airtel", dialPattern, payNumber, recipientName }` |
| | `active` | boolean | created `false` |
| | `sortOrder` | number | order within its kind |
| | `version` | number | starts at 1, goes up on every write |
| | `updatedAt` | number | |
| | indexes | | `by_active` [`active`], `by_kind_active` [`kind`, `active`] |
| `givingSettings` | `referenceFormat` | string | at most one row; absent row means `{CATEGORY}-{SURNAME}` |
| | `version` | number | the absent row counts as version 0 |
| | `updatedAt` | number | |
| `givingChanges` | `at` | number | |
| | `actorUserId` | `Id<"users">` | N:1 users |
| | `actorRole` | `"hod" \| "delegate" \| "system_admin"` | role in Finance at the time |
| | `entityType` | `"category" \| "method" \| "settings"` | |
| | `entityId` | string | category or method id, or `"settings"` |
| | `entityLabel` | string | e.g. "MTN", "Absa: Main account", "Tithe", at the time of the change |
| | `action` | `"created" \| "updated" \| "switched_on" \| "switched_off" \| "reordered"` | |
| | `changes` | array of `{ field: string, old?: string, new?: string }` | full values, never masked |
| | `notified` | boolean | true when N42 dispatched |
| | indexes | | `by_at` [`at`], `by_entityType_at` [`entityType`, `at`], `by_entityId_at` [`entityId`, `at`] |

Relationships: `givingChanges.actorUserId` → `users` (N:1). `givingChanges.entityId` points at a category or method by string, which always resolves because neither is ever deleted. No table references a user as a giver.

**State transitions**:
- Category: `active` ⇄ `off` (HOD or delegate, either way). No delete.
- Method: created `off` → `active` (HOD only) → `off` (HOD or System Admin) → `active` (HOD only). No delete. An MTN or Airtel method can only go `active` when no other method of its network is active.

**API surface** (all in `convex/giving.ts`; role checks through the new `convex/lib/giving.ts`):

| Function | Kind | Key inputs | Key outputs | Auth | Key errors |
|---|---|---|---|---|---|
| `giving.getGiveScreen` | query | none | `{ categories: {id,name,description?,referenceCode}[], methods: {id,kind,details}[], referenceFormat, defaultSurname }`, active only | signed in user (null when signed out) | none (empty lists drive AC-3) |
| `giving.getSettings` | query | none | all categories and methods (on and off) with `version`/`updatedAt`, last change `{at, actorName, actorRole}` per item, `referenceFormat` + `version`, `callerRole` | `viewGiving` (Finance HOD, delegate, System Admin) | null for others |
| `giving.listChanges` | query, paginated | `paginationOpts`, `entityType?` | page of changes with `actorName` | `viewGiving` | null for others |
| `giving.getChange` | query | `changeId` | one change with `actorName`, `entityLabel`, full `changes` | Finance HOD or delegate, active Pastoral HOD, System Admin | null (page shows not found) |
| `giving.getDashboardSummary` | query | none | `activeCategoryCount`, active methods with last change, `noActiveMethod`, `pastoralHodVacant` | `viewGiving` | null for others |
| `giving.createCategory` | mutation | `name`, `description?`, `referenceCode` | `categoryId` | Finance HOD, delegate | duplicate name, duplicate code, invalid |
| `giving.updateCategory` | mutation | `categoryId`, `expectedUpdatedAt`, `name?`, `description?`, `referenceCode?` | none | Finance HOD, delegate | stale, duplicate, invalid |
| `giving.setCategoryActive` | mutation | `categoryId`, `expectedUpdatedAt`, `active` | none | Finance HOD, delegate | stale, duplicate active name on switch on |
| `giving.reorderCategories` | mutation | `orderedIds` (every category id) | none | Finance HOD, delegate | ids don't match the full set |
| `giving.createMethod` | mutation | `details` (union by kind), `confirmNumber` | `methodId` | Finance HOD | invalid details, number not confirmed |
| `giving.updateMethod` | mutation | `methodId`, `expectedVersion`, `details`, `confirmNumber?` (required when the number changed) | none | Finance HOD | stale, nothing changed, kind change, number not confirmed, invalid |
| `giving.setMethodActive` | mutation | `methodId`, `expectedVersion`, `active` | none | on: Finance HOD; off: Finance HOD or System Admin | stale, network already has an active method |
| `giving.reorderMethods` | mutation | `kind: "bank"`, `orderedIds` | none | Finance HOD | ids don't match |
| `giving.setReferenceFormat` | mutation | `expectedVersion`, `referenceFormat` | none | Finance HOD | stale, invalid |

`convex/lib/giving.ts` exports `requireGivingRole(ctx, allowed)`. It resolves the Finance department by name, gets the caller's role with `resolveDepartmentShellRole`, and throws unless the role is in `allowed`. It returns `{ actor, role, financeDepartmentId }`. It also exports `recordGivingChange(ctx, …)`, which writes the `givingChanges` row and the `activityLogs` entry and, when asked, dispatches N42. Every mutation goes through both, so no write can skip the history.

**Value sourcing**:

| Action | Value produced / displayed | Source |
|---|---|---|
| Give tab | category list and order | `givingCategories` where `active`, by `sortOrder` |
| Give tab | method list and order | `givingMethods` where `active`: `bank` by `sortOrder`, then `mtn`, then `airtel` |
| Give tab | "being updated" state | derived: no active method or no active category |
| Bank screen | bank fields | `givingMethods.details` (bank) |
| Bank screen | reference | `buildBankReference(referenceFormat, category.referenceCode, surnameField)` on the phone |
| Bank screen | reference format | `givingSettings.referenceFormat`, else the constant `DEFAULT_REFERENCE_FORMAT` in shared |
| Bank screen | surname prefill | `getGiveScreen.defaultSurname` = `memberProfiles.lastName` for the caller, else `users.lastName`, else `""` |
| Mobile money screen | recipient name | `givingMethods.details.recipientName` |
| Mobile money screen | full code | `buildDialCode(details.dialPattern, details.payNumber, amountInput)` on the phone |
| Mobile money screen | amount | member's input, never sent anywhere |
| Mobile money screen | which button (dial vs copy) | `Platform.OS` |
| Portal preview | sample code | `buildDialCode(form pattern, form payNumber, sampleAmount)`; sample amount is a local input, default `10000` |
| Portal reference preview | sample reference | `buildBankReference(form format, first active category code or "TITHE", "OKELLO")` |
| Every list item | last changed, by whom | newest `givingChanges` row for that `entityId` (`by_entityId_at`, descending, first), actor name from `users` |
| Dashboard card | Pastoral HOD vacant | no active `hod` `roleAssignments` for the Pastoral department |
| Every save | "changed" and "matches" for numbers | `normaliseDigits` on stored value, new value and `confirmNumber` |
| Give screens | connection down | `useConvexConnectionState()` on the phone |
| History row and change page | actor name | `users.firstName` + `users.lastName` of `actorUserId` at read time (anonymised after deletion) |
| History row and change page | actor role label | `givingChanges.actorRole` mapped to "Finance HOD", "Finance delegate", "System Admin" |
| History row | Kampala time | `givingChanges.at` formatted in `Africa/Kampala` |
| N42 recipients | Pastoral HOD | active `hod` `roleAssignments` for the Pastoral department |
| N42 recipients | System Admins | active `system_admin` `roleAssignments` |
| N42 recipients | exclusion | minus `actorUserId` |
| N42 text | masked numbers | `maskDigits(value)` = `••` + last 4 digits |
| N42 text | method label | `entityLabel`: "MTN", "Airtel", or `<bankName>: <accountName>` |
| N42 bell target | link | `deepLink { type: "giving_change", id: changeId }` → server target `{ type: "giving_change", id }` → `bellHref` `/giving-changes/<id>` |
| N42 push tap (phone) | screen | `notification-links.ts` `giving_change` → `/portal-work?type=giving_change` |
| Dashboard card | counts and last change | `giving.getDashboardSummary` |
| Stale check | current version | `givingMethods.version`, `givingSettings.version` (absent row = 0), `givingCategories.updatedAt` |

**Key invariants**:
- At most one active method per network (`mtn`, `airtel`), checked inside `setMethodActive` in the same transaction.
- `referenceCode` is unique across all categories, and `name` is unique among active ones, both checked in the mutation.
- A method's `kind` never changes after creation, and `updateMethod` rejects a `details.kind` that differs.
- Every data changing giving mutation writes exactly one `givingChanges` row, and nothing edits or deletes one.
- N42 is scheduled from the same transaction as the change it reports, so a committed change always has its alert queued, and a rejected change never sends one. Delivery itself happens right after, best effort.
- Nothing in the schema holds an amount, a giver, or a link between a user and a payment.
- The phone and the portal build codes and references only through the shared functions, so the preview is exactly what members get.

**Security model**:

| Action | Finance HOD | Finance delegate | System Admin | Pastoral HOD | Anyone else |
|---|---|---|---|---|---|
| See Give tab (active items) | yes | yes | yes | yes | any signed in user |
| View settings, history, dashboard card | yes | yes | yes | no | no |
| Manage categories (add, edit, reorder, on, off) | yes | yes | **no** | no | no |
| Add or edit methods, reorder banks | yes | no | **no** | no | no |
| Switch a method on | yes | no | **no** | no | no |
| Switch a method off | yes | no | **yes** | no | no |
| Set reference format | yes | no | no | no | no |
| Open one change (`/giving-changes/<id>`) | yes | yes | yes | yes | no |
| Receive N42 | no | no | yes (unless actor) | yes | no |

The System Admin is a deliberate exception to the shell's "System Admin holds everything" rule (SRS 4.11.2). `viewGiving` gates only the pages. Each mutation names its allowed roles to `requireGivingRole`, never a shell capability. Finance roster members resolve to no shell role, because Finance is not in `ROSTER_PORTAL_DEPARTMENTS`. Account and pay numbers are church payment details, not personal data. They are still masked in pushes because lock screens are public, and they are shown in full only on authenticated portal pages.

**Configuration required**: no new environment variables or credentials. One new native dependency, `expo-clipboard` (Expo SDK 54 version), which needs a new preview APK and store build (OTA can't carry it).

**Critical test scenarios**:
- Happy path: the HOD adds an MTN method, sees the sample code, switches it on, and a member on Android gets the dialer with `*165*3*<pay number>*5000%23`, verifies **AC-1**, **AC-8**, **AC-18**
- Happy path: a member picks Tithe and a bank, edits the surname to "Okello", and copies `TITHE-OKELLO`, verifies **AC-4**, **AC-5**
- Failure case: two HOD sessions edit the same method, and the second save is rejected as stale with nothing written, verifies **AC-23**
- Failure case: a pay number changed without a matching `confirmNumber` is rejected by the server, verifies **AC-19**
- Failure case: switching a second MTN method on is rejected and names the active one, verifies **AC-21**
- Failure case: an `updateMethod` with unchanged details (or only extra spaces in the number) is rejected and writes no row, verifies **AC-19**, **AC-24**
- Failure case: the phone loses its connection while on the bank screen, and the account number is replaced by the error state, verifies **AC-12**
- Failure case: everything is switched off and Give shows "being updated", verifies **AC-3**
- Auth: a Finance delegate calling `updateMethod`, a System Admin calling `setMethodActive(active: true)`, and a Library HOD calling `createCategory` each get an error and write no `givingChanges` row, verifies **AC-22**
- Auth: the Pastoral HOD opens `/giving-changes/<id>` but gets not found on `/areas-of-service/finance/giving-settings`, verifies **AC-13**, **AC-28**
- Alert: a pay number change by the HOD dispatches N42 to the Pastoral HOD and System Admins with masked numbers, and a category rename dispatches nothing, verifies **AC-26**, **AC-27**
- Honesty: no Convex function is called between opening Give and pressing Done on guidance, verifies **AC-10**, **AC-11**

## Build plan

Ordered as Tracer Bullet slices (the project default): one thin thread through shared code, schema, Convex, portal and phone first, then each slice thickens it. The schema lands whole in slice 1 because it is small, additive and designed as one.

1. **Thin thread: one MTN method, end to end.** In `packages/shared`: `DEFAULT_REFERENCE_FORMAT`, the giving Zod schemas, `buildDialCode`, `buildBankReference`, `maskDigits`, and their Vitest tests. Add the four tables to `convex/schema.ts`. Write `convex/lib/giving.ts` (`requireGivingRole`, `recordGivingChange` without N42 yet). Add `viewGiving` to `DEPARTMENT_CAPABILITIES` and `DEPARTMENT_SCOPED_CAPABILITIES` (Finance). Write `giving.getGiveScreen`, `getSettings`, `createMethod`, `setMethodActive` (with version checks and history rows). In the portal, add the "Giving settings" sidebar entry, the page with only the Mobile money tab (form and list), and the HOD only create and switch. On the phone, add `expo-clipboard`, replace the Give tab with the method list and the mobile money screen (recipient name, amount, Android dialer, iPhone copy) and the guidance screen. Satisfies **AC-6**, **AC-7**, **AC-8**, **AC-9**, **AC-10**, **AC-13** (settings half), **AC-17** (create), **AC-21**, **AC-24**, **AC-30**
2. **Categories, end to end.** Add the category mutations, the portal Categories tab (add, edit, reorder, on and off for HOD and delegates, read only for System Admin), and category selection on the Give tab. Satisfies **AC-1**, **AC-15**
3. **Banks and the reference, end to end.** Add bank `createMethod`/`updateMethod` handling, `reorderMethods`, `setReferenceFormat`, the Bank accounts and Reference format tabs with preview, and the phone bank screen with copy rows, the surname field and the built reference. Satisfies **AC-4**, **AC-5**, **AC-16**, **AC-20**
4. **Edit safeguards.** Add `updateMethod` for mobile money, the live sample code, the review dialog with old and new values, the retype rule (client and server), and stale edit handling across every form. Satisfies **AC-17** (edit), **AC-18**, **AC-19**, **AC-23**
5. **Alerts and the change page.** Add N42 dispatch in `recordGivingChange` (recipients, masking, `notified`), the `giving_change` bell target in `resolveBellTarget` and `bellHref`, the `/giving-changes/[changeId]` page with `getChange`, and `giving_change` in mobile `notification-links.ts` going to `/portal-work`, with copy for it on that screen. Satisfies **AC-26**, **AC-27**, **AC-28**
6. **History and dashboard.** Add `listChanges` and the Change history page (paginated, filter, Kampala time), plus `getDashboardSummary` and the Finance only "Giving at a glance" card on the shared Dashboard. Satisfies **AC-13** (history half), **AC-14**, **AC-25**, **AC-29**
7. **Honest states and cleanup.** Add the "being updated" state, the switched off while open handling, the load error with Retry and the skeleton. Delete `app/give/*`, the root `app/giving.tsx` duplicate and its `Stack.Screen`, and `contexts/giving-flow-context.tsx`. Rename the tab label to "Give". Satisfies **AC-2**, **AC-3**, **AC-11**, **AC-12**
8. **Permission and data tests.** Add `convex/giving.test.ts`, covering every row of the security model, stale versions, one active per network, append only history, N42 recipients and exclusion, and that account deletion leaves `givingChanges` intact. Add giving rows to `convex/permissions.test.ts`. Satisfies **AC-22**, **AC-31** (and backs **AC-21**, **AC-23**, **AC-24**, **AC-26**)

## Consequences

**Positive**:
- Finance changes giving details without an app release, and every change is attributable and visible to two independent people (Pastoral HOD, System Admin) within seconds.
- One shared builder means the HOD's preview is exactly the code members dial. A preview that lies is the failure this design rules out.
- The app holds no money data, so there is nothing to reconcile, leak or subpoena, and store review is simpler.

**Negative / tradeoffs**:
- `expo-clipboard` is native. This feature can't reach phones by OTA alone, and it needs the "Build (preview APK)" workflow and a store build before the pilot.
- The System Admin exception means `viewGiving` is a page gate only. Giving mutations can't use `requireDepartmentCapability` like other shells, so a future contributor has to keep `requireGivingRole` in every new giving mutation.
- The retype step and the review dialog slow down legitimate edits. That is accepted because the edits are rare and the cost of a wrong digit is high.
- New methods start switched off, so setting one up takes two steps (create, then switch on) and sends two alerts.
- Mobile money gifts still arrive without a category. The app says so (AC-6), but it doesn't fix it.

**Neutral**:
- Adds a new bell target type (`giving_change`) and a new top level portal route (`/giving-changes/[changeId]`) outside any department shell.
- No seed: Finance enters categories and methods during launch content setup (feature 21, F5-12). Until then the Give tab shows "being updated" (AC-3).
- Account deletion needs no new code. `givingChanges` keeps `actorUserId` and the users row is anonymised (spec 0008).

## Follow-up

- [ ] SRS amendment for review: FN2-02 alerts now also cover the reference format and method creation, the push masks numbers, and the Pastoral HOD gets a read only single change page. These are small widenings of §4.11 and §5 N42 decided here. Under `AGENTS.md`, the SRS should say so before this ships.
- [ ] Run the "Build (preview APK)" workflow once slice 1 lands (`expo-clipboard` is native), and make sure the pilot store build includes it.
- [ ] Test real codes on real MTN and Airtel SIMs (Android dialer, iPhone paste) before the pilot (SRS M9 known limits), on Samsung, Tecno and Infinix handsets, whose dialers vary in how they take a `tel:` USSD code. This belongs with feature 21. Also confirm during that test that both networks' current merchant flows take the amount inside the code. If one asks for the amount in a later prompt, AC-17's "`{AMOUNT}` required" needs to be revisited through `/architect`.
- [ ] Feature 21 (F5-10): App Store review notes explaining that giving happens outside the app.
- [ ] `/sync`: record the declined Agent Skill search for `expo-clipboard` on the `Declined:` line of `## Agent skills`, and add `expo-clipboard` to `apps/mobile/AGENTS.md` as a native dependency.
- [ ] Spec 0027's follow up lists N42's bell destination as owed. Slice 5 delivers it, so tick it there when done.
