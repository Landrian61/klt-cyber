# Review notes (draft)

Paste the text in the quote block into App Store Connect (App Review Information → Notes) and Google Play Console (App content → App access → instructions). The test account's email and password go in the stores' own sign in fields, never in this file or anywhere in the repo.

Apple's rules quoted below were read from the App Review Guidelines page on 23 December 2026: <https://developer.apple.com/app-store/review/guidelines/>.

---

> **What the app is.** KLT Cyber Church is the members' app of Kingdom Life Tabernacle, a church in Uganda. Members and visitors use it to follow the church's radio (Reign Radio), read announcements and devotionals, see weekly programs and events, browse the church Library, manage their member profile and see the church's giving details. Church leaders do their administration on a separate web portal, not in this app.
>
> **Why it needs an account.** The app is built around a person's place in the church: their profile, their clan, the departments they serve in, and announcements meant for those groups. A demo account is provided in the sign in fields. It is an ordinary verified member with no leadership role, so everything a member sees is reachable. Account deletion is in the app under Settings → Delete account, and on the web at <portal>/delete-account.
>
> **How giving works (no payments in the app).** The Give tab does not take, process or record any payment. It shows the church's own bank account and mobile money details, which the church's Finance team keeps up to date. The member picks what they are giving towards and how:
> - **Bank:** the app shows the account details and builds a payment reference (for example TITHE-OKELLO) with copy buttons. The member pays in their own banking app or at the bank.
> - **Mobile money (MTN, Airtel):** on Android the app opens the phone's dialer with the network's mobile money code ready; on iPhone it copies the code so the member can dial it. The member confirms the payment with their network, outside the app.
>
> The app never sees an amount, a card, an account login or a payment result, and it stores no giving activity. Nothing digital is sold and no content is unlocked by giving, so in app purchase does not apply. Under guideline 3.2.2(iv), apps that raise money for a cause "may only collect funds outside of the app"; this app collects nothing and only points to the church's own outside channels.
>
> **Permissions.** Notifications (church updates the member chooses in Settings), photos and camera (only when the member picks or takes a profile photo), calendar (only when the member taps Add to calendar on an event). No location permission; radio listening is counted by city, worked out on our server from the connection.
>
> **Radio.** Reign Radio is the church's own station. Audio keeps playing when the screen locks.
>
> **Contact.** <name and phone of the person who will answer the reviewer>

---

## Before submitting

- [ ] Create the demo account on **production** as a verified member with no role, and check that it can open every tab. Put its email and password only in the store forms.
- [ ] Make sure at least one giving category and one payment method are switched on, or the Give tab only says "Giving details are being updated" and the reviewer sees nothing to judge.
- [ ] Fill in the contact line.
- [ ] Replace `<portal>` with the production portal address.
- [ ] Google Play also asks, under App content → Financial features, whether the app offers financial services. The answer is that it does not: it only shows the church's payment details.
