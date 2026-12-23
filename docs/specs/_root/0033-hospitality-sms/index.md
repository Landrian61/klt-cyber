# 0033. Hospitality SMS

**Date**: 2026-12-23
**Status**: In Progress

## Summary

Hospitality gets a real church SMS channel through Africa's Talking. An operator picks one visitor or a group from the Visitors list, picks a wording, sees how many messages and SMS parts it makes and roughly what it costs, and sends. Only visitors who agreed to be contacted and still have a phone on record can receive one. Every message keeps its delivery status from Africa's Talking's delivery reports, so nobody sends blind. The HOD keeps the wordings, with placeholders for the visitor's name, visit date and next service and a counter that shows how many SMS parts a message takes. Remaining credit shows on the SMS page and the Dashboard, and the HOD is warned once when it runs low. A first time walk in who agreed to contact gets an automatic thank you the evening of their visit.

Until the church's Africa's Talking account and its settings exist, the whole feature is safe and quiet: sending is refused with "SMS is not set up yet", the evening job and the credit check do nothing, and the page says so.

## Requirements

**User stories**:
- As Hospitality, I text one visitor or a group from the church's number, with a wording I pick, and I know what it will cost before I send.
- As Hospitality, I see whether each message reached the phone.
- As the HOD, I keep the wordings the team uses, and I am told before the credit runs out.
- As a first time walk in who agreed to be contacted, I get a thank you that evening.

**Acceptance criteria** (the contract; each is checkable on its own):

*Who may do what*
- **AC-1**: Sending, the history and the credit are open to every Hospitality operator (`manageHospitality`: its HOD, delegates, verified roster and a System Admin), checked on the server. Templates and SMS settings are changed only by the HOD, a delegate or a System Admin (`isHospitalityLead`); a roster member sees them read only. Queries return null and mutations are refused for anyone else.
- **AC-2**: The portal's Hospitality sidebar gains **SMS** in the "Welcome and care" group, at `/areas-of-service/hospitality/sms`, with three tabs: History, Templates and Settings. The URL shows "not found" to anyone without `manageHospitality`.

*Who can receive one*
- **AC-3**: A visitor can receive a church SMS only when they are a current visitor (`listStatus` `active`), have live consent and have a phone on record. Members (`listStatus` `member`) never do, because SMS to members is deferred (SRS 7). This is checked when the message is written and again just before it goes to Africa's Talking, so a consent withdrawn in between stops it; that message is kept as **Not sent** with the reason "No longer agreed to contact".

*Sending (H3-01, N40)*
- **AC-4**: On the Visitors list, rows that can receive an SMS get a choose box, as app visitors already do for in app messages. The bar under the filters counts the chosen rows and offers **Send SMS** for the ones that can get an SMS and **Send in app message** for the ones that have the app; each acts only on its own rows. At most `SMS_MAX_RECIPIENTS` (50) a send. A visitor's record page has **Send SMS** for that one visitor when they can receive one.
- **AC-5**: The send dialog offers the stored templates and a free text box. The text may use `{firstName}`, `{visitDate}`, `{nextService}` and `{appLink}`. As the operator types, a counter shows characters and SMS parts for the longest filled message. Before anything is sent, a confirm step shows the number of messages, the total SMS parts, the estimated cost (parts times the price per part from Settings, or "Set a price per part in Settings to see the cost" when none is set) and the credit left when known. A send whose estimate is above the credit left shows a warning but is not blocked, because the credit figure can be an hour old.
- **AC-6**: The send is all or nothing: every chosen visitor must still be able to receive an SMS (AC-3), the text must not be empty, and every filled message must fit in `SMS_MAX_PARTS` (6) parts, or nothing is written and the operator is told why. When the account is not set up (AC-16), the send is refused with "SMS is not set up yet".
- **AC-7**: A send writes one `smsMessages` row per visitor with the filled text, its part count and status **Waiting**, and one `visitorContacts` row per visitor with channel `sms` and the text as its note, then schedules the delivery. Church SMS therefore shows in the visitor's contact history (spec 0024, AC-14), counts as a personal contact on the Dashboard (spec 0025, AC-8) and counts as SMS in Reports (H6-01). It has no outcome, so it is left out of the reach rate, which only counts contacts that have one. Follow up attempt counts are left alone. Logged.
- **AC-8**: Placeholders are filled per visitor on the server: `{firstName}` from the visitor, `{visitDate}` as their last visit day ("21 December"), `{nextService}` as the next service day from Settings (today counts when it is the service day and the service time, if set, has not passed), with the time when one is set ("Sunday 28 December at 9:00 AM"), and `{appLink}` from the Convex setting `APP_DOWNLOAD_URL`. A text that uses `{appLink}` while that setting is missing is refused with "The app link is not set up yet". A placeholder with no value becomes empty, so a visitor never receives a raw brace.

*Delivery and history (H3-03)*
- **AC-9**: The delivery job sends each message on its own to Africa's Talking (`POST /version1/messaging`, form fields `username`, `to`, `message`, and `from` when `AT_SENDER_ID` is set). A recipient answer with status code 100, 101 or 102 marks the message **Sent** with Africa's Talking's message id and cost; any other answer, or a failed request, marks it **Not delivered** with the reason. One failure never stops the rest. After the batch, the credit is checked again.
- **AC-10**: Africa's Talking's delivery reports arrive at `POST /sms/delivery-report?token=…` on the Convex site. The request is accepted only when the token equals the Convex setting `AT_DELIVERY_TOKEN`; otherwise it gets 403 and changes nothing. A report for an unknown message id changes nothing. `Success` marks the message **Delivered**, `Failed` and `Rejected` mark it **Not delivered** with Africa's Talking's failure reason, and `Sent`, `Submitted` and `Buffered` keep it **Sent** with that status shown. A report never moves a Delivered or Not delivered message back.
- **AC-11**: The History tab lists messages newest first, 25 at a time: when, the visitor's name (linking to their record), the first line of the text, parts, status with the provider's detail and the reason when it failed, the cost when known, and who sent it (or "Automatic thank you"). A filter narrows it to one status. The visitor record shows that visitor's last 20 church SMS the same way.

*Templates (H3-02)*
- **AC-12**: The three built in wordings (Thank you for visiting, Checking in, Invite to the app) are always present and editable but cannot be deleted; an edit stores a row, and "Restore the original" removes it. The lead may add up to `SMS_MAX_CUSTOM_TEMPLATES` (20) more, each with a label (`SMS_TEMPLATE_LABEL_MAX`, 60) and a body (`SMS_TEMPLATE_BODY_MAX`, 480), and delete them. The editor shows the placeholders as buttons that insert them, and a counter with characters and SMS parts for the text with sample values filled in.
- **AC-13**: The one tap phone buttons on Follow ups and the Send app link button use the same stored wordings, so what the HOD edits is what the team sends from their own phones too.
- **AC-14**: SMS parts follow the GSM rules: a text that uses only the GSM 7 bit characters takes 160 characters in one part or 153 a part when longer (the extension characters `^{}\[~]|€` count as two); any other character (an emoji, a curly quote) makes it Unicode, at 70 in one part or 67 a part. The counter says which, so the HOD can see when one character doubles the cost.

*Credit (H3-04, N38)*
- **AC-15**: The credit is read from Africa's Talking (`GET /version1/user`) every hour, after each delivery batch, and when an operator presses **Check now**. The SMS page and the Hospitality Dashboard show it with when it was read. Below the low credit level from Settings (default UGX 20,000) it shows as low. The first reading below that level sends N38 (push and web bell) to Hospitality's active HOD and delegates, once: no second warning until a reading at or above the level has cleared it. The bell opens the SMS page.

*When the account is not set up*
- **AC-16**: The account counts as set up when the Convex settings `AT_USERNAME` and `AT_API_KEY` are both present. Until then the SMS page shows "SMS is not set up yet. Once the church's Africa's Talking account is ready, the System Admin adds its settings and sending starts working.", Send SMS buttons are hidden, sending is refused, and the hourly check and the evening thank you do nothing.

*The automatic thank you (H3-05, N39)*
- **AC-17**: Every day at 18:30 Kampala, a job sends the Thank you for visiting wording to each walk in (`kind` `walk_in`) who can receive an SMS (AC-3), whose first visit is today or yesterday, and who has never had an automatic thank you. Yesterday is included so a visit recorded after 18:30 still gets its thank you the next evening; anything older never does. The job does nothing when the account is not set up or when the HOD has turned the thank you off in Settings. It writes no contact row, because it is not a person reaching out.
- **AC-18**: Settings (lead only) hold: the automatic thank you on or off (on by default), the price per SMS part in shillings (empty by default), the low credit level (UGX 20,000 by default), and the service day (Sunday by default) and optional time used by `{nextService}`.

*Privacy*
- **AC-19**: Removing a walk in or deleting an account (spec 0024's anonymising) also blanks the text of their SMS rows, as it already blanks contact notes, and never keeps a phone number: SMS rows store no phone, only the visitor id. Nothing about SMS is written to the activity log beyond the visitor id and the count.

*Tests*
- **AC-20**: Shared tests cover the part counting (GSM, extension characters, Unicode, the boundaries at 160/161 and 70/71), placeholder filling, the next service day, the estimate and the Africa's Talking answer and report parsing. Convex tests cover who may send and edit, the AC-3 checks at write and at delivery, the all or nothing send, the delivery job against a stubbed Africa's Talking, the delivery report rules and token, the evening job's choice of visitors, the low credit warning and its reset, templates (edit, restore, add, delete, the limit) and the anonymising.

**Value sourcing**:

| Value | Source |
|---|---|
| Who can receive | `visitors.listStatus`, `consent`, `phone` (spec 0024, AC-22) |
| Built in wordings | `HOSPITALITY_MESSAGE_TEMPLATES` in `@klt-cyber/shared`, overridden by `smsTemplates` rows |
| Account settings | Convex settings `AT_USERNAME`, `AT_API_KEY`, optional `AT_SENDER_ID`, `AT_API_BASE` (default `https://api.africastalking.com`), `AT_DELIVERY_TOKEN`, `APP_DOWNLOAD_URL` |
| Price per part, low level, service day | `smsSettings` (one row) |
| Credit | `smsAccount` (one row), from Africa's Talking |
| Delivery status | Africa's Talking's send answer and delivery reports |

**Key invariants**:
- An SMS row never holds a phone number. The phone is read from the visitor at the moment of sending, so a withdrawn consent (which clears the phone) stops every message still waiting.
- A status only moves forward: Waiting, then Sent or Not sent, then Delivered or Not delivered.
- At most one automatic thank you per visitor, ever.

**Security model**:
- Every function checks `manageHospitality` on the server; template and settings writes also check `isHospitalityLead`.
- The delivery report URL carries a token only Africa's Talking knows. Africa's Talking does not sign its reports, so the token is the guard, and a report can only change the status of a message the church sent.
- The API key lives only in Convex settings, and only actions send it anywhere. Queries and mutations only check that it is set.
- A message that would no longer fit in the part limit when the evening job fills it (an edited thank you with a long name) is kept as **Not sent** with the reason that it is longer than the part limit once filled in, rather than sent cut short.

**Configuration required** (for the System Admin, after Andrew's go ahead; none of it is done by this change):
1. Create the Africa's Talking account and get the "KLT" sender ID approved (SRS 9, spec 0001).
2. In each Convex deployment: `AT_USERNAME`, `AT_API_KEY`, `AT_SENDER_ID` (once approved), `AT_DELIVERY_TOKEN` (a long random string), and `APP_DOWNLOAD_URL`. For a sandbox test: `AT_USERNAME=sandbox` and `AT_API_BASE=https://api.sandbox.africastalking.com`.
3. In Africa's Talking, set the SMS delivery reports callback to `https://<deployment>.convex.site/sms/delivery-report?token=<AT_DELIVERY_TOKEN>`.

**Critical test scenarios**: the AC-20 list.

## Build plan

Tracer Bullet slices.

1. **Shared rules.** Part counting, placeholders, the next service day, the estimate, limits, labels, error codes and the Africa's Talking parsers. Satisfies **AC-8**, **AC-14** and the shared half of **AC-20**
2. **Schema and backend.** `smsTemplates`, `smsSettings`, `smsAccount`, `smsMessages`; `convex/hospitalitySms.ts` with preview, send, history, templates, settings, the delivery job, the credit check and the evening job; `convex/lib/africasTalking.ts`; the delivery report route; two crons; the anonymising and reach rate changes; N38 and its bell target. Satisfies **AC-1**, **AC-3**, **AC-6** to **AC-10**, **AC-15** to **AC-19**
3. **The SMS page.** History, Templates and Settings tabs, the credit card, the not set up notice, the sidebar entry. Satisfies **AC-2**, **AC-11**, **AC-12**, **AC-15**, **AC-16**, **AC-18**
4. **Sending from Visitors.** The choose boxes, the bar, the send dialog with its counter and confirm step, the record page button and SMS history, and the stored wordings in the one tap buttons. Satisfies **AC-4**, **AC-5**, **AC-11**, **AC-13**
5. **Dashboard credit.** The credit card on the Hospitality Dashboard. Satisfies **AC-15**
6. **Tests.** Satisfies **AC-20**

## Decision

**Chosen option**: Option 1: send through Africa's Talking's REST API from a Convex action, one request per message, with status kept per message and the account's settings read from Convex settings.

**Implementation skills**: `convex` · `klt-cyber-web-ui` · `shadcn`

## Rationale

See [rationale.md](rationale.md).

## Feature design

**Data model sketch**: four new tables and one new optional field, nothing to migrate.

| Table | Fields | Indexes | Notes |
|---|---|---|---|
| `smsMessages` | `visitorId`, `kind: "manual" \| "thank_you"`, `body`, `parts`, `unicode`, `status: "queued" \| "sent" \| "delivered" \| "failed" \| "not_sent"`, `providerStatus?`, `failureReason?`, `providerMessageId?`, `costText?`, `sentBy?`, `createdAt`, `sentAt?`, `updatedAt` | `by_createdAt`, `by_status_createdAt`, `by_visitorId_createdAt`, `by_visitorId_kind`, `by_providerMessageId` | no phone; `by_visitorId_kind` finds an earlier thank you (AC-17) |
| `smsTemplates` | `systemKey?`, `label`, `body`, `updatedBy`, `updatedAt` | `by_systemKey` | a built in wording's row exists only once edited |
| `smsSettings` | `thankYouOn`, `pricePerPartUgx?`, `lowCreditUgx`, `serviceDay`, `serviceTime?`, `updatedBy`, `updatedAt` | | one row; defaults when absent |
| `smsAccount` | `balanceUgx?`, `balanceText?`, `checkedAt`, `error?`, `lowWarnedAt?` | | one row |
| `visitorContacts` (existing) | adds `smsMessageId?` | | marks a contact the church sent, so the record can label it Church SMS |

**API surface** (`convex/hospitalitySms.ts`):

| Function | Gate | Notes |
|---|---|---|
| `getStatus` | operator, else null | set up or not, credit, settings, whether the caller is a lead (AC-15, AC-16) |
| `listTemplates` | operator, else null | built in and custom, merged (AC-12) |
| `saveTemplate`, `restoreTemplate`, `addTemplate`, `deleteTemplate` | lead | AC-12 |
| `saveSettings` | lead | AC-18 |
| `previewSend` | operator, else null | counts, parts, estimate, who cannot receive (AC-5) |
| `send` | operator | AC-6, AC-7 |
| `listHistory`, `listForVisitor` | operator, else empty | AC-11 |
| `checkCredit` (action) | operator | AC-15 |
| internal `deliver`, `refreshCredit`, `sendThankYous`, `applyDeliveryReport` | | AC-9, AC-10, AC-15, AC-17 |

## Consequences

**Positive**:
- Hospitality reaches walk ins from the church's own number, with cost and delivery in view.
- The team's own phone buttons and the church SMS use the same wordings.

**Negative / tradeoffs**:
- One request per message is slower than Africa's Talking's bulk send, but every visitor's text is different once filled, and 50 at most go at a time.
- The cost is an estimate from the price the HOD enters; the real cost of each message shows in History once Africa's Talking answers.

**Neutral**:
- The System Admin's analytics page still shows "SMS sent and credit left" as not counted; it can read these tables in a later change.

## Follow-up

- [ ] Configuration: the account, the sender ID and the settings above, after Andrew's go ahead.
- [ ] Product: confirm the assumed decisions in the rationale.
- [ ] Analytics: fill "SMS sent and credit left" on the System Admin analytics page from `smsMessages` and `smsAccount`.
