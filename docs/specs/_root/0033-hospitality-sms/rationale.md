# 0033. Hospitality SMS: rationale

**Date**: 2026-12-23

## Context

Hospitality core (spec 0024) lets the team contact visitors from their own phones, with fixed wordings, and promised feature 27 would add the church's own SMS: editable wordings, delivery status, credit and an automatic thank you (SRS H3-01 to H3-05, N38 to N40). Africa's Talking is the provider the SRS names. The church's account and its "KLT" sender ID do not exist yet, so everything must be built and tested without them and must do nothing harmful until they exist.

## Options considered

### Option 1: Africa's Talking's REST API from Convex actions, one request per message (chosen)

- Good: no new package (a plain `fetch`), so nothing to install on the server; each visitor gets their own filled text; each message has its own id, so delivery reports match one row; easy to stub in tests.
- Bad: up to 50 requests for a full send instead of one.

### Option 2: Africa's Talking's bulk send with one shared text

- Good: one request.
- Bad: no names or dates per visitor, which the SRS asks for; one failure answer covers many people.

### Option 3: The official `africastalking` npm package

- Good: maintained by the provider.
- Bad: a new dependency for two HTTP calls, written for Node rather than Convex's default runtime.

## Assumed decisions (owing ratification)

1. **"The evening after their visit" is 18:30 Kampala on the visit day**, with a catch up the next evening for a visit recorded after 18:30. Never later than that, so nobody gets a thank you for a visit weeks ago.
2. **The cost estimate uses a price per SMS part that the HOD enters** in Settings, from Africa's Talking's price list. Africa's Talking has no price lookup in its API, and its real charge per message is shown in History once it answers.
3. **The low credit level defaults to UGX 20,000**, and the warning goes to the HOD and delegates once per drop below it.
4. **`{nextService}` comes from a service day (Sunday by default) and an optional time** the HOD sets. The platform has no service schedule to read from.
5. **Delegates and the System Admin may edit templates and settings**, like the HOD, the same way they can correct visits (spec 0024, AC-13). The SRS names the HOD.
6. **Any operator may send**, as with in app messages, up to 50 visitors a send, the same cap.
7. **A message may be at most 6 SMS parts** once filled. Longer texts cost a lot and arrive split on many phones.
8. **Church SMS counts as a personal contact**, as spec 0025's follow up asked, but not toward the reach rate, which needs an outcome. The automatic thank you does not count: nobody reached out.
9. **Members never get church SMS**, even with a phone and consent kept from their visitor days, because SMS to members is deferred (SRS 7).
10. **The built in wordings stay the defaults in shared code**, and an edit stores a row. Nothing has to be seeded or migrated before the feature works.

## Risks

- Africa's Talking does not sign delivery reports. The secret token in the callback address is the guard; if it leaks, someone could only mark the church's own messages delivered or not, never send anything.
- The sender ID approval can take weeks (SRS 10). Until then, messages come from a generic number, which the settings allow by leaving `AT_SENDER_ID` empty.
