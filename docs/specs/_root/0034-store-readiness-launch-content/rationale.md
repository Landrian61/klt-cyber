# 0034. Store readiness and launch content: rationale

The decision record behind [index.md](index.md). `/develop` builds from the index; this file explains why.

## Context

Feature 21 in `docs/scope/scope.md` (Alpha, pilot fortnight) covers SRS F5-10 (store readiness) and F5-12 (launch content). The build plan marks Alpha features as skipping `/architect`, but the build plan also says `/architect` is skipped "only when there is no open design question", and this one has a few (where the policy lives, who is named as the contact, how the store answers stay true). So a short spec records them.

What already exists in `main`:
- `apps/mobile/app.config.ts`: name "KLT Cyber Church", `com.kltcyber.church` on both platforms, the icon and adaptive icon, the splash screen, the calendar permission text, and production build settings in `eas.json` (app bundle, auto increment).
- `/delete-account` on the portal (spec 0008), public, already written for "a reader who arrived from a store page".
- Help & Support in Settings (spec 0023).

What is missing: the privacy policy itself, a link to it from the app (Apple asks for one inside the app as well as on the listing), and the answers to the stores' forms. F5-12 content is the church's real words and figures, which cannot be written from the code.

## Options considered

### Option 1: Privacy page on the web portal, words in a shared constant (chosen)

**Pros**: the portal is already public, already hosts `/delete-account`, and already deploys with every merge. The shared constant lets the app, the page and the tests use the same words and path, the way spec 0008 did for the deletion copy.

**Cons**: until the church domain exists, the address is the Workers address.

### Option 2: A separate small church web page (SRS §11.1 item 3)

**Pros**: matches the SRS to-do list literally.

**Cons**: a second site to host and keep in step, with no shared code. The SRS item's purpose is a public page with the policy and the deletion request, and the portal already gives both.

### Option 3: Policy as a Markdown file only

**Pros**: no code.

**Cons**: the stores need a working URL, and a GitHub file is not one the church should hand out.

## Assumptions made here (each is Andrew's to confirm)

- **Contact address**: `kingdomlifeug@gmail.com`, the reply address the SRS already gives for Resend. Change `PRIVACY_CONTACT.email` if the church wants another.
- **Who we are**: "Kingdom Life Tabernacle (KLT), a church in Uganda". The church's registered legal name and address are not in the repo, so the policy does not invent them.
- **Minimum age and age rating**: not stated in the policy. The SRS doesn't say whether teenagers sign up themselves. Both stores' content rating forms ask, so the README lists it as Andrew's decision.
- **Personal Data Protection Office registration** (SRS §11.1 item 9): not mentioned in the policy, because it may not have happened.
- **Policy scope**: the policy describes Phase 01 as it will ship, including Hospitality SMS (feature 27, open PR) and Google sign in (built, off in production). Both are named only in the conditional way they apply.

## Consequences

The policy is a list of facts about the code, so it can go stale. `privacy-answers.md` says at the top that any change adding a new kind of personal data must update `privacy.ts` and that file in the same pull request.
