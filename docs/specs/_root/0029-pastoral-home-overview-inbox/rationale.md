# 0029. Pastoral: Home content, church overview, Radio inbox: rationale

The decision record behind [index.md](index.md). `/develop` builds from `index.md`; this file explains why.

## Context

Pastoral is the church's spiritual leadership: the Team Leader as HOD, and the pastors as delegates. SRS 4.12 gives it three jobs in the portal. It owns what members read at the top of Home (themes, the Team Leader's welcome, the vision and core values). It shepherds the radio audience's prayer requests and testimonies. And it sees the whole church, read-only, with contact details, so a pastor can call any member or leader without asking Administration for a list.

Today none of that sits with Pastoral. Themes are edited from `/system-admin/content` and gated to Administration authority (spec 0006). Home has no welcome or vision card, and there is nowhere to write one (M2-02 is still New). The Radio inbox exists (spec 0019), and its reads already let Pastoral leaders in through `isPastoralLeader`, but its only page lives in Media's bespoke portal, which Pastoral can't open, and the N34 digest Pastoral receives links to that page. Marking prayed for is Media only, though PS2-04 names both departments, and testimonies can't be marked read on air or hidden at all (spec 0019 AC-38 left both to this feature). The church-wide reads (departments, clans, rosters, clan lists, profile analytics) all exist for Administration and answer only to it.

The forces are: give Pastoral these jobs without giving it any write over another department, keep the prayer request sender private in every new payload, keep a member's Home free of empty cards, and fit the shared shell every other department already uses, so the portal stays one product.

## Options considered

### Option 1: A scoped capability on the shared shell, one Home content record, widened read gates

Add `managePastoral` to `DEPARTMENT_SCOPED_CAPABILITIES`, mapped to Pastoral, beside `manageLibrary`, `manageRealEstate`, `manageRadio`, `manageHospitality` and `viewGiving`. Pastoral's pages are entries on the `[slug]` shell, gated by that capability. Home content is one versioned row in a new table. The inbox gains read on air and hidden fields on its existing table. The Administration read queries widen their gate to "Administration or Pastoral" through one helper, and every write stays as it is.

**Pros**:
- The exact mechanism five departments already use, so the sidebar, the page gate and the System Admin rule come for free.
- No new write path over another department exists to be guarded, because Church overview only reads.
- One record for Home content is simple to read on the phone and simple to version.

**Cons**:
- Five Administration reads now answer to two departments, so a later change to them has to keep Pastoral's view in mind.
- Administration loses theme editing.

### Option 2: A bespoke Pastoral portal, like Media's

Build `/areas-of-service/pastoral/…` as its own layout and sidebar, as Media did in spec 0019.

**Pros**:
- Full freedom over layout and navigation.

**Cons**:
- Media's portal is bespoke because it has ten pages of its own and live broadcasting. Pastoral has four pages and fits the shared shell's pattern.
- A second bespoke portal doubles the shell code to keep in step (claims, roster, messages and member search would all need re-wiring).

### Option 3: Give Pastoral an Administration style role instead of a department capability

Let Pastoral leaders pass `getAdministrationAuthorityOrNull` for the reads and the theme writes.

**Pros**:
- The least code: every Administration read already works.

**Cons**:
- `getAdministrationAuthorityOrNull` also gates Administration's writes (verify, send back, assign, revoke). Passing it hands Pastoral exactly the writes the SRS withholds (PS3-02 "read-only").
- Blurs the two permission dimensions `AGENTS.md` says must never be conflated.

## Rationale

Option 1 is the only option that meets SRS 4.12 without widening any write. Option 3 fails PS3-02 outright, because the Administration gate is shared by reads and writes. Option 2 meets the SRS but costs a second bespoke shell for four pages, against the shared shell's whole purpose (spec 0012).

The capability is scoped, not added to every department's matrix, because `departmentCapabilities` only grants a scoped capability inside its own department. That keeps the rule "a Library HOD can't edit themes" structural rather than a check someone has to remember. Because Pastoral is not in `ROSTER_PORTAL_DEPARTMENTS`, the shell never resolves a role for a Pastoral roster member, so the capability reaches the HOD, the delegates and a System Admin, which is exactly the SRS's permission table.

The church-wide reads widen through one new helper, `getChurchOverviewReaderOrNull`, rather than through `getAdministrationAuthorityOrNull`, so the Administration writes keep calling the narrower gate and cannot be widened by accident. A test row per write (AC-23) proves Pastoral is still refused.

### Calls made while writing (decided here, with the runner up)

These are the defaults I chose where the SRS and scope leave the detail open. Each is cheap to change.

- **One Home content record with a version number**, not one row per section. The phone reads one thing, the stale check is one number, and the log names the sections that changed. Runner up: a row per section, which lets two pastors edit different sections at once but makes "nothing empty on Home" a join.
- **Reject stale saves** with the message spec 0028 uses, rather than last write wins, because two pastors editing the welcome at once is plausible and a silent overwrite of the Team Leader's words is worse than a retry.
- **The core values are a list of title plus optional line, 1 to 12**, ordered by the editor. The SRS says "core values" with no shape; KLT's printed material lists short named values with one line each. Runner up: one free text block, which can't be laid out well on a phone.
- **The welcome card shows the first 280 characters and opens the rest**, so Home stays scannable. Runner up: the whole message on Home, which pushes the live card and devotional below the fold.
- **Hidden items stay in the database and Pastoral can unhide them.** PS2-06 says "hidden for everyone; logged". Keeping the row and letting Pastoral alone see and undo it means a mistaken hide is recoverable, and account deletion still removes it. Media can mark items but neither hide nor unhide them, because hiding is Pastoral's call in the SRS. Runner up: hiding deletes the row, which can't be undone.
- **Media can't hide.** SRS 4.12.2 gives hiding to Pastoral; spec 0019's Media permissions have no hide. Runner up: either department hides, which widens Media past the SRS.
- **Read on air is open to both Media and Pastoral**, as PS2-04 says "As Pastoral or Media". The presenter in Media is usually the one reading on air.
- **N35 lands with feature 19.** Spec 0019 shipped the prayed for mark, but N35 was only catalogued, never sent. It belongs with the rest of PS2 here. The mobile tap opens the Radio tab, where the request was sent from. Runner up: a screen for the member's own past requests, which nothing in the SRS asks for.
- **Read on air sends no notification.** The SRS defines N35 for prayed for only. Runner up: a new code, which the notification catalogue (spec 0027) doesn't have.
- **A hidden prayer request can't be marked prayed for**, so a hidden item never sends N35 to its sender.
- **Themes leave Administration entirely**, matching PS1-01 "move from System Admin to Pastoral". A System Admin keeps them through the shell rule. Runner up: both departments edit, which leaves two owners for one thing.
- **The next month warning uses the first day of next month in Kampala time**, not "any day of next month", because a theme that starts on the 10th leaves the first nine days themeless on Home.
- **The overview's analytics section reuses `listProfilesForAnalytics` and its chart component** rather than a new aggregate, so both departments always see the same numbers.
- **The dashboard's "without leaders" card leaves out paused departments**, because the SRS pauses them on purpose and a warning there is noise.
- **Radio Insights gets a reserved, hidden sidebar entry**, so feature 32 adds a page and flips one flag. Runner up: no entry, which makes feature 32 touch the sidebar too.
- **No seed content.** The real welcome, photo and vision are launch content (F5-12, feature 21). A placeholder welcome is the kind of text that ships by accident.
