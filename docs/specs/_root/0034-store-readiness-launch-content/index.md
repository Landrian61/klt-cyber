# 0034. Store readiness and launch content

**Date**: 2026-12-23
**Status**: In Progress

## Summary

Before ministers are invited, the app has to pass Apple and Google review and the church's real content has to be in place. Most of the app side already exists: the store name, the church identifiers (`com.kltcyber.church`), the icon, the splash screen and the public account deletion page. What is missing is a public privacy policy page, a way to reach it from inside the app, and the written pack the store forms ask for: the listing text, the privacy questionnaire answers, the review notes that explain the giving flow, the screenshot plan and the launch content checklist. This spec adds the privacy page and the in app link, and writes that pack in `docs/store/`. It changes no data, sends nothing and submits nothing: the store accounts, the submissions and the real content are the church's to do.

## Requirements

**User stories** (SRS F5-10, F5-12):
- As a store reviewer, I open the privacy policy and the deletion page from the listing and read what the app collects and how to remove it, without signing in.
- As a member, I open the privacy policy from Settings in the app.
- As Andrew, I fill in the Play Console and App Store Connect forms from one pack whose answers match the app and the policy.
- As Andrew, I see exactly which launch content is still missing, where each piece is entered, and who owns it.

**Acceptance criteria**:

*Privacy policy page (web portal)*
- **AC-1**: `/privacy` is a public page on the web portal. It opens signed out and signed in, and `middleware.ts` lets it through without a session, the same way it lets `/delete-account` through. A request carrying a session cookie is not redirected. The page can be indexed (unlike `/delete-account`), because a privacy policy is meant to be found.
- **AC-2**: Every word of the policy comes from `PRIVACY_POLICY` in `packages/shared/src/constants/privacy.ts`. The page composes no copy of its own except the page title. The policy has a "Last updated" date (`PRIVACY_POLICY.updated`, shown as "23 December 2026") and these sections, in this order: Who we are; What we collect; What we never collect; How we use it; Who can see it; Services that help us run the app; How long we keep it; Your choices; Contact.
- **AC-3**: "What we collect" names each kind of personal data the app stores today, matched against `convex/schema.ts`: account (name, email, photo); member profile (phone, sex, date of birth, marital status, address, spouse, anniversary, next of kin, clan, occupation, employer, industry, skills, short bio, join date, mentorship status); children's names, dates of birth and sex as entered by a parent; leadership progress; department and clan roles; device records (platform, app version, last seen) and the push notification token; when the person last used the app; listening time per Reign Radio broadcast; prayer requests and messages sent to the radio inbox; visitor records the Hospitality team keeps (name, phone, sex, age bracket, who invited them, visits, contact consent, notes) and the texts and calls made to visitors.
- **AC-4**: "What we never collect" says: no payment, amount or giving activity (giving happens at the bank or on mobile money, outside the app); no precise location (radio listening is counted by city only, worked out from the connection, and never stored against a person once the listening stretch ends); no contacts, messages, photos or files from the phone other than a photo the person chooses to upload; no advertising or tracking, and no data sold or shared for advertising.
- **AC-5**: "Who can see it" says that each person sees only what their roles allow; that other members see a person in the directory only when that person switches directory sharing on; that only a person's clan elder sees their name against radio listening, and everyone else sees totals; that the sender of a prayer request is never shown to the radio team; and that error reports carry no names, emails or other personal details.
- **AC-6**: "Services that help us run the app" lists, each in one line with what it does: Convex (database and backend), Cloudflare (web portal and file storage), Expo with Apple and Google (app updates and push notifications), Sentry (error reports, without personal details), Resend (account emails), Africa's Talking (texts to visitors who agreed to be contacted) and Google (only when a person chooses Sign in with Google). It names no service the app does not use.
- **AC-7**: "How long we keep it" restates SRS §9 in plain words and lists `ACCOUNT_DELETION_REMOVED` and `ACCOUNT_DELETION_KEPT` (spec 0008) by reference, so the deletion page and the policy can never disagree.
- **AC-8**: "Your choices" covers editing the profile, the directory sharing switch, notification settings, and deleting the account in the app (Settings, then Delete account) or on the web at `/delete-account` without the app. The `/delete-account` mention is a link built from `DELETE_ACCOUNT_PATH`.
- **AC-9**: "Contact" gives the church's name (`CHURCH_NAME`) and `PRIVACY_CONTACT.email`. When `PRIVACY_CONTACT.email` is empty the Contact section says "Use Help & Support in the app." instead of an address, and the store pack's checklist says the listing must not be submitted until the address is set.
- **AC-10**: `/delete-account` gains one line at the bottom linking to the privacy policy.

*In the app*
- **AC-11**: Settings, Help group, gains a "Privacy policy" row under Help & Support. Tapping it opens `buildPrivacyPolicyUrl(EXPO_PUBLIC_PORTAL_URL)` in the browser with `Linking.openURL`. When `EXPO_PUBLIC_PORTAL_URL` is unset the row is hidden and the dev console warns once naming the variable, the same rule the portal pointer follows (spec 0023, AC-6).
- **AC-12**: `buildPrivacyPolicyUrl(portalUrl)` returns `null` for an empty or missing value, trims trailing slashes, and appends `PRIVACY_POLICY_PATH` (`/privacy`). The portal route, the middleware allowlist, the app and the store pack all use `PRIVACY_POLICY_PATH`.

*Store pack (`docs/store/`)*
- **AC-13**: `docs/store/README.md` is a checklist for F5-10 with one line per store item (name, icon, splash, identifiers, privacy policy URL, deletion URL, Google Data safety, Apple App Privacy, age rating, screenshots, review notes, test account, store accounts in the church's name), each marked done, drafted here, or Andrew's to do, with what is still needed.
- **AC-14**: `docs/store/listing.md` drafts the app name, the short description (80 characters at most, for Google) and the full description (4,000 characters at most), the subtitle (30 at most, for Apple), the category and the support and privacy URLs, written from what the app does today. It promises nothing the app does not do.
- **AC-15**: `docs/store/privacy-answers.md` gives the Google Play Data safety answers and the Apple App Privacy answers, one row per data type, each tied to the policy section that says it. Collected types match AC-3; "shared" is no for every type (service providers acting for the church are not sharing under both stores' definitions); "used for tracking" is no; "encrypted in transit" is yes; "users can ask for deletion" is yes with both deletion routes.
- **AC-16**: `docs/store/review-notes.md` holds the review notes text for both stores: what the app is and who it is for; that sign in needs an account and how the reviewer gets one (a test account the church creates; no password is written in the repo); and the giving flow: the app only shows the church's bank and mobile money details and builds the code, it takes no payment, records no amount and sells nothing digital, so in app purchase does not apply (Apple guideline 3.2.2 on donations to a church through outside payment) and on Android the dialer opens with the code, on iPhone the code is copied.
- **AC-17**: `docs/store/screenshots.md` lists the screens to capture (Home, Updates, Events and Programs, Reign Radio, Library, Give, Profile), the sizes each store asks for, and the rule that screenshots use staging sample data, never a real member's details.
- **AC-18**: `docs/store/launch-content.md` lists each F5-12 item (Home welcome and vision, weekly programs, broadcast schedule, first devotionals, giving details, department descriptions, Tower of Faith), where in the portal it is entered, which role enters it, and a status column. Items whose screen is not built yet (Home welcome and vision, feature 12) say so.

*Permissions the app declares*
- **AC-20**: The production build declares only permissions the app uses, each with text that says what it is for. Checked with `npx expo config --type introspect` on 23 December 2026, the build declared the photo picker's default camera, photo library and microphone text ("Allow KLT Cyber Church to access your camera"), a microphone permission on both platforms (Android `RECORD_AUDIO`) from `expo-image-picker` and `expo-audio`, a Reminders permission from `expo-calendar` and a Face ID text from `expo-secure-store`, none of which the app uses except the camera and photos. After this spec, `app.config.ts` sets: photo library and camera text written for profile photos; no microphone on either platform; no Reminders text; no Face ID text. The calendar text (spec 0010) is unchanged. This is a native change, so it reaches phones only in a new build.

*Guards*
- **AC-19**: Vitest in `packages/shared` covers `buildPrivacyPolicyUrl` (missing, empty, trailing slashes, normal), that every policy section has a heading and at least one paragraph or bullet, that the headings are unique and in the AC-2 order, and that the policy text never says "sell", "advertis" or "track" except inside the "What we never collect" section.

## Decision

**Chosen option**: a privacy page on the existing web portal, its words in a shared constant, plus a written store pack in `docs/store/`. See [rationale.md](rationale.md).

**Implementation skills**: `klt-cyber-brand` (project skill) for the page.

## Feature design

**Data model**: no change.

**Routes**:

| Path | File | Status |
|---|---|---|
| `/privacy` (portal) | `apps/admin/app/(legal)/privacy/page.tsx` with `apps/admin/app/(legal)/layout.tsx` | new |
| `/delete-account` (portal) | existing page | one link added |
| `/settings` (app) | `apps/mobile/app/settings/index.tsx` | one row added |
| App permissions | `apps/mobile/app.config.ts` | plugin options for `expo-image-picker`, `expo-audio`, `expo-calendar`, `expo-secure-store` |

The policy is long, so it gets its own simple reading layout (`(legal)`) instead of the narrow sign in column.

**Shared** (`packages/shared/src/constants/privacy.ts`, exported from the index):
- `PRIVACY_POLICY_PATH = '/privacy'`
- `PRIVACY_CONTACT: { email: string }`, set to the church's reply address from the SRS (`kingdomlifeug@gmail.com`).
- `PRIVACY_POLICY: { updated: string; sections: PrivacySection[] }`, where `PrivacySection = { id; heading; paragraphs: string[]; bullets?: string[] }`.
- `buildPrivacyPolicyUrl(portalUrl?: string | null): string | null`
- `SETTINGS_COPY.help.privacyTitle` and `privacyBody` in `settings.ts`.

**Security model**: a public, read only page with no data access. Nothing new is stored or sent.

**Configuration required**: none new. `EXPO_PUBLIC_PORTAL_URL` already exists. The policy URL a store listing gives is the production portal's `/privacy`, which only exists once this is merged and deployed.

## Build plan

1. [ ] **Shared policy and URL.** `privacy.ts` with the policy, the path, the contact and the URL builder; the settings copy; tests, satisfies **AC-2** to **AC-9** (words), **AC-12**, **AC-19**
2. [ ] **Portal page.** The `(legal)` layout, `/privacy`, the middleware allowlist, the link on `/delete-account`, satisfies **AC-1**, **AC-2**, **AC-8**, **AC-9**, **AC-10**
3. [ ] **App row and permissions.** The Privacy policy row in Settings, and the permission text in `app.config.ts`, satisfies **AC-11**, **AC-20**
4. [ ] **Store pack.** `docs/store/` README, listing, privacy answers, review notes, screenshots and launch content, satisfies **AC-13** to **AC-18**

## Consequences

**Positive**:
- One source for the policy, the deletion page and the store answers, so they cannot drift apart.
- Reviewers and members reach the policy without signing in.
- The pack turns two long store forms into copying answers that were checked against the code.

**Negative / tradeoffs**:
- The policy describes the app as it is in this branch. When a feature adds a new kind of personal data, `privacy.ts` and `privacy-answers.md` must be updated in the same change.
- The page lives on the portal's address until the church domain exists, and the store listing must use the final address.

## Follow-up

- [ ] Andrew: confirm the contact address, the minimum age and age rating, and the church's legal name for the policy (see rationale).
- [ ] Andrew: open the Apple and Google developer accounts in the church's name, move the Expo project from the personal account to a church account, create the reviewer test account, take the screenshots and submit. None of this is done here.
- [ ] Church: provide the launch content in `docs/store/launch-content.md`.
