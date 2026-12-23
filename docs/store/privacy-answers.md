# Store privacy answers (draft)

Answers for Google Play Console → App content → **Data safety**, and App Store Connect → App Privacy (**privacy nutrition labels**). Each row points to the section of the privacy policy (`packages/shared/src/constants/privacy.ts`, shown at `/privacy`) that says the same thing, so the forms and the policy agree.

> **Keep this in step.** A change that stores a new kind of personal data, adds an outside service, or changes who can see something must update `privacy.ts` and this file in the same pull request (spec 0034).

Checked against `convex/schema.ts` on 23 December 2026.

## General answers (both stores)

| Question | Answer | Why |
|---|---|---|
| Does the app collect or share user data? | Collects: yes. Shares: **no**. | The outside services in the policy's "Services that help us run the app" work only for the church. Both stores treat such service providers as not sharing. |
| Is data used for tracking? (Apple) | **No** | No adverts, no advertising IDs, no data broker. Policy: "What we never collect". |
| Is data encrypted in transit? (Google) | **Yes** | Every connection is HTTPS (Convex, Cloudflare, Expo, Sentry). |
| Can users ask for their data to be deleted? (Google) | **Yes** | In the app (Settings → Delete account) and on the web at `/delete-account`. Policy: "Your choices". |
| Account deletion URL (Google) | `<portal>/delete-account` | Spec 0008. |
| Does the app ask for any permissions at runtime? | Notifications; calendar (only when the person taps Add to calendar); photos and camera (only when the person chooses a picture to upload). | No location, contacts, microphone, reminders or Face ID permission is declared (spec 0034, AC-20). |

## Data types

"Required" means the app does not work without it; "Optional" means the person chooses to give it.

| Data | Google category | Apple category | Collected | Required? | Purpose | Linked to the person (Apple) | Policy section |
|---|---|---|---|---|---|---|---|
| Name | Personal info → Name | Contact info → Name | Yes | Required | App functionality, Account management | Yes | What we collect |
| Email address | Personal info → Email address | Contact info → Email address | Yes | Required | App functionality, Account management | Yes | What we collect |
| Phone number | Personal info → Phone number | Contact info → Phone number | Yes | Optional | App functionality | Yes | What we collect |
| Home address | Personal info → Address | Contact info → Physical address | Yes | Optional | App functionality | Yes | What we collect |
| Account ID | Personal info → User IDs | Identifiers → User ID | Yes | Required | App functionality, Account management | Yes | What we collect |
| Date of birth, sex, marital status, spouse, anniversary, next of kin, occupation, employer, industry, skills, bio, join date, mentorship status, children's names and dates of birth, leadership progress, clan and department roles | Personal info → Other info | Other data → Other data types | Yes | Optional | App functionality | Yes | What we collect |
| Church membership (it is a church's app) | Personal info → Religious or political beliefs | Sensitive info | Yes | Required | App functionality | Yes | Who we are |
| Profile photo | Photos and videos → Photos | User content → Photos or videos | Yes | Optional | App functionality | Yes | What we collect |
| Prayer requests and messages to the radio team | Messages → Other in-app messages | User content → Other user content | Yes | Optional | App functionality | Yes (stored with the sender; never shown to the radio team) | What we collect, Who can see it |
| Radio listening time per broadcast; when the app was last used | App activity → App interactions | Usage data → Product interaction | Yes | Required | Analytics, App functionality (clan elders see their clan's listening) | Yes | What we collect, Who can see it |
| City while listening to the radio | Location → Approximate location | Location → Coarse location | Yes | Required while listening | Analytics | **No** (counted per city; not kept against the person once the listening stretch ends) | What we never collect |
| Device type, app version, last seen; push notification token | Device or other IDs | Identifiers → Device ID | Yes | Required | App functionality (notifications, support) | Yes | What we collect |
| Crash and error reports | App info and performance → Crash logs, Diagnostics | Diagnostics → Crash data, Other diagnostic data | Yes | Required | App functionality (fixing errors) | **No** (Sentry is set to send no personal details) | Who can see it |

**Not collected**: financial info (no payments, amounts or card details; giving happens outside the app), precise location, contacts, SMS or call logs, files and documents, calendar contents (the app only adds an event the person asks for and never reads the calendar), audio, health, web browsing, search history, advertising data.

## Judgement calls for Andrew

1. **Religious beliefs.** Using a church's member app says something about a person's faith, and the profile holds clan and department roles in the church. Google lists "Religious or political beliefs" as its own type and Apple lists "Sensitive info". Declaring it is the cautious answer and is recommended here. Leaving it out risks a rejection or a later policy strike.
2. **Visitor records kept by Hospitality.** The Hospitality team records people who visit the church, most of whom never install the app. Store forms are about data collected *from the app's users*, so these records are covered in the privacy policy but not in the forms. If a reviewer asks, the policy's "What we collect" last line is the answer.
3. **Approximate location.** The city is worked out from the internet connection while someone listens and only counted per city. It may count as "processed ephemerally" under Google's rules, but because the city sits on the open listening stretch until it closes, declaring it is the safer answer.
