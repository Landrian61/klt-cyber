# 0033. Hospitality SMS: verify

Hands-on checks on a deployment with a sandbox Africa's Talking account (`AT_USERNAME=sandbox`, `AT_API_BASE=https://api.sandbox.africastalking.com`, a sandbox API key, a delivery token and the callback set in the sandbox), signed in as Hospitality's HOD unless a step says otherwise. Open Africa's Talking's sandbox simulator to see messages arrive.

## Not set up
- [ ] With no `AT_USERNAME` or `AT_API_KEY`, open Hospitality → **SMS** → the not set up notice shows; Visitors shows no Send SMS → AC-16
- [ ] As a roster member, Templates and Settings are read only → AC-1
- [ ] As someone without Hospitality, open `/areas-of-service/hospitality/sms` → "not found" → AC-2

## Sending
- [ ] Add a walk in with a sandbox phone and consent. On Visitors, the row has a choose box; choose it → the bar offers Send SMS → AC-4
- [ ] In the dialog pick Checking in → the counter shows characters and parts; add an emoji → it switches to Unicode and the parts go up → AC-5, AC-14
- [ ] Press Review and send → the confirm step shows 1 message, the parts, "Set a price per part…" and the credit → AC-5
- [ ] Set a price per part in Settings, send again → the estimate shows shillings → AC-5, AC-18
- [ ] Send → the simulator shows the message with the name and visit date filled in; History shows it Sent, then Delivered after the report → AC-7, AC-9, AC-10, AC-11
- [ ] The visitor's record shows the SMS in its history and the contact list → AC-7, AC-11
- [ ] Choose a visitor, withdraw their consent in another tab, then send → refused, nothing written → AC-6
- [ ] Use `{appLink}` with `APP_DOWNLOAD_URL` unset → refused with "The app link is not set up yet" → AC-8

## Templates
- [ ] Edit Thank you for visiting, save, then Restore the original → the wording comes back → AC-12
- [ ] Add a template, use it in a send, delete it → History keeps the sent text → AC-12
- [ ] On Follow ups, the one tap SMS button opens with the edited wording → AC-13

## Credit
- [ ] Press Check now → the credit and the time show on the SMS page and the Dashboard → AC-15
- [ ] Set the low level above the sandbox balance and Check now → the HOD gets the N38 push and bell once; Check now again → no second warning; lower the level and check → cleared → AC-15

## Thank you
- [ ] Record a consenting walk in's first visit today; run `hospitalitySms:sendThankYous` from the dashboard → one thank you; run it again → none → AC-17
- [ ] Turn the thank you off in Settings and repeat with another walk in → none → AC-17, AC-18

## Privacy
- [ ] Remove a walk in who got an SMS → History shows "Removed visitor" with an empty text → AC-19
- [ ] Post to `/sms/delivery-report` with a wrong token → 403 → AC-10

## Automated
- [ ] `pnpm --filter @klt-cyber/shared test` and `pnpm exec vitest run --config convex/vitest.config.ts hospitalitySms` pass → AC-20
