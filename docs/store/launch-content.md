# Launch content (who fills in what)

The store reviewer, and every new member, opens the app on day one. Empty screens look broken, so each item below should be filled on **production** before the app is submitted. The app already handles an empty state on each screen, so nothing breaks if one is missed; it just looks bare.

| What | Where in the portal | Who | Notes |
| --- | --- | --- | --- |
| Home welcome message and vision | Areas of service → Pastoral → Home content | Pastoral HOD or delegate | Built in spec 0029 (PR 85), not merged yet. |
| Weekly programs | Areas of service → Administration → Weekly program | Administration | Seeded with the church's real programs. Check times and places. |
| Radio programs and schedule | Areas of service → Media → Programs, and Media → Radio | Media HOD | Radio programs are seeded. Check the stream address and the on air times. |
| Devotionals | Areas of service → Media → Devotionals | Media | At least a week ahead at launch. |
| Announcements | Areas of service → Administration → Announcements | Administration | One general welcome announcement for launch day. |
| Events | Areas of service → Administration → Events | Administration | Upcoming events for the next month. |
| Giving categories and payment details | Areas of service → Finance → Giving settings | Finance HOD | At least one category and one payment method switched on. Check the bank and mobile money details twice; members will pay to them. |
| Department descriptions | Areas of service → (department) → Settings | Each HOD | Seeded text exists. Read through for accuracy. |
| Tower of Faith | Areas of service → Real Estate → Tower | Real Estate, once the HOD is appointed | Can wait; the screen says when nothing is published. |
| Library | Areas of service → Library & Information → Catalogue and Free content | Library & Information | A few items at launch. Audio items need a new build (feature 25). |

## Also before launch

- [ ] Support contact: `SUPPORT_CONTACT.whatsapp` in `packages/shared` is empty. The Help screen says help isn't set up while it is empty, so add the church's support WhatsApp number (this needs an app update to reach phones).
- [ ] Privacy contact email (`PRIVACY_CONTACT` in `packages/shared/src/constants/privacy.ts`) is set to the church email from the SRS. Confirm it is the one the church wants on the public privacy page.
