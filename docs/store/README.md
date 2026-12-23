# Store readiness pack

Everything Apple and Google ask for before the KLT Cyber Church app can go to testers (SRS F5-10), and the church content the pilot needs (F5-12). Written for spec [0034](../specs/_root/0034-store-readiness-launch-content/index.md).

Nothing in this folder has been submitted anywhere. The store accounts, the submissions, the test account and the real content are the church's to do.

| File | What it is for |
|---|---|
| [listing.md](listing.md) | Name, descriptions, category and links to paste into both stores |
| [privacy-answers.md](privacy-answers.md) | Google Play "Data safety" and Apple "App Privacy" answers |
| [review-notes.md](review-notes.md) | Notes for the reviewers, including how giving works |
| [screenshots.md](screenshots.md) | Which screens to capture, at which sizes, and with which data |
| [launch-content.md](launch-content.md) | The church content to enter before ministers are invited |

## F5-10 checklist

Status: **done** (in the code on `main` or in this branch), **drafted** (written here, needs Andrew's check), or **Andrew** (only he or the church can do it).

| Item | Status | Where, and what is still needed |
|---|---|---|
| App name | done | "KLT Cyber Church" in `apps/mobile/app.config.ts`. Development and preview builds are named differently so they can sit beside it on one phone. |
| Identifiers | done | `com.kltcyber.church` for both the Android package and the iPhone bundle. These can never change after the first upload, so confirm them before the first store build. |
| Icon | done | `apps/mobile/assets/images/icon.png`, 1024 by 1024, no transparency (Apple rejects transparent icons). Android adaptive icon set in the same folder. |
| Splash screen | done | `logo-circle.png` on navy `#0C2154`, set in `app.config.ts`. |
| Permission texts | done | Spec 0034 AC-20: only notifications, calendar, photos and camera are declared, each with KLT's own words. No microphone, Reminders or Face ID. Reaches phones only in a new build. |
| iPad support | **Andrew** | `ios.supportsTablet` is `true`, so Apple needs iPad screenshots and reviews on an iPad. Keep it, or turn it off. See [screenshots.md](screenshots.md). |
| Privacy policy URL | drafted | The page is `/privacy` on the web portal (this branch). It goes live only after merge and deploy. The listing must use the final portal address, ideally on the church domain. |
| Account deletion URL | done | `/delete-account` on the web portal (spec 0008). Google asks for this URL in the Data safety form. |
| Google Play Data safety | drafted | [privacy-answers.md](privacy-answers.md) |
| Apple App Privacy | drafted | [privacy-answers.md](privacy-answers.md) |
| Content rating and age | **Andrew** | Both stores ask for a content rating questionnaire. The app has no violence, gambling or adult content, but members can post content others see (devotionals, announcements, group messages from leaders), and Google asks about that. Decide the minimum age for signing up; the privacy policy does not state one yet. |
| Screenshots | **Andrew** | [screenshots.md](screenshots.md) lists them. Take them on staging with sample data only. |
| Review notes | drafted | [review-notes.md](review-notes.md) |
| Reviewer test account | **Andrew** | A verified member account on production made only for reviewers. Its email and password go into the store forms, never into this repo. |
| Store accounts in the church's name | **Andrew** | SRS §11.1 item 1: the church's D-U-N-S number, then the Apple Developer Program (organisation) and the Google Play Console (organisation). |
| Expo project owner | **Andrew** | `app.config.ts` has `owner: "landrian12"`, a personal Expo account. Move the project to an Expo organisation the church controls before the first store build, so builds and over-the-air updates do not depend on one person's account. |
| Contact email in the policy | **Andrew** | `PRIVACY_CONTACT.email` is set to `kingdomlifeug@gmail.com`, the reply address the SRS already uses. Change it if the church wants another. Do not submit a listing while it is empty. |
| Help & Support number | **Andrew** | `SUPPORT_CONTACT.whatsapp` in `packages/shared/src/constants/settings.ts` is still empty, so the Help screen says help isn't set up. Apple checks that support works. |
| Leftover template images | tidy-up | `react-logo*.png` and `partial-react-logo.png` in `apps/mobile/assets/images` are from the Expo template, and no code imports them. They can be removed; the store never sees them. |
