# 0036. Google sign-in

**Date**: 2026-12-28
**Status**: Proposed (two decisions wait on the developer, see Decisions to confirm)

## Summary

SRS F1-01 lets a newcomer create an account on mobile with Google as well as with email and password, and asks for Google to be switched on in production. The backend half is already there: `convex/auth.ts` turns the Google provider on whenever `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set, account creation from the web is refused (spec 0004), and a new Google account lands as a visitor through the same `onCreate` trigger as an email sign up. Both mobile screens and the web sign in page already have a "Continue with Google" button.

What has never happened is a real Google sign in, on any deployment. No credentials are set anywhere, so nothing has been tried end to end. Reading the code against the installed libraries (`better-auth` and `@better-auth/expo` 1.6.11) turned up four gaps that would stop it working, or confuse people, the day the credentials go in:

1. **The mobile call never comes back to the app.** Both mobile screens call `signIn.social({ provider: "google", requestSignUp: true })` with no `callbackURL`. The Expo client only turns a relative `callbackURL` into the app's own link (`kltcyber://...`), and the server plugin only hands the session back to the app when the final redirect is an app link. With none given, Google's sign in ends on a web address, the browser sheet never returns a session, and the person is left on the sign in screen.
2. **The web flow likely fails its safety check.** Better Auth's `baseURL` is the Convex site address (`*.convex.site`), so Google sends the person back there. The web sign in starts on the portal's own domain, through its `/api/auth` proxy, so the signed "state" cookie Better Auth checks on return sits on the portal's domain, not on `convex.site`, and the session cookie would be set on the wrong domain too. Unconfirmed until a live run; the first build step proves it either way.
3. **Errors and cancels vanish on mobile.** When Google sign in is refused (for example the address already has a password account, see below), the Expo client swallows the result. The screen shows nothing, and the person can't tell what happened.
4. **The button shows even when Google is off.** Today production has no Google credentials, yet every sign in screen shows the button, and pressing it fails with a raw error.

There is also a store rule to settle before the iPhone app goes to TestFlight: Apple's App Review Guideline 4.8 asks an app that offers Google sign in to also offer an equivalent option that lets people hide their email address, which in practice means Sign in with Apple. An email and password account is not reliably accepted as that equivalent.

This spec closes the four gaps, sets how Google sign in behaves for someone who already has a password account, hides the button wherever Google is off, and proposes keeping Google off the iPhone until Sign in with Apple is planned. It also lists the Google Cloud setup each deployment needs, which is the developer's step (an outside account and secrets).

## Requirements

**User stories**:
- As a newcomer on Android, I want to create my account with my Google account so that I don't have to make up and remember another password.
- As a returning member who signed up with Google, I want to sign in with Google again, on mobile or on the web portal, and land where I left off.
- As someone who already made an account with an email and password, I want a clear message if I tap Google instead, so that I know to use my password and I don't end up with two accounts.
- As a portal user, I want the web portal's Google button to sign me in to my existing account, and to refuse politely if I have no account yet.

**Acceptance criteria**:
- **AC-1**: On an Android development or preview build, with Google switched on for that deployment, a person with no account taps "Continue with Google" on the sign up or sign in screen, picks a Google account, and lands on Home signed in, as a visitor. Exactly as an email sign up: one `users` row with `role: "visitor"`, `profileCompleted: false`, the first and last name split from Google's name, the Google photo as `profilePictureUrl`, one `user.signup` activity log entry, the welcome email queued, and the Hospitality app visitor row created.
- **AC-2**: A person whose account was made with Google signs out and signs back in with Google on mobile → lands on Home with the same account (no second `users` row), and the session follows spec 0003's 30 day rule.
- **AC-3**: On the web portal, a person whose account already exists and has Google linked presses "Continue with Google" → lands on `/areas-of-service` signed in. A Google account with no matching account is refused, no account is created, and `/sign-in` shows "No account found. Create one in the KLT Cyber mobile app first." (spec 0004 AC-3, here proven live for the first time).
- **AC-4**: A person who signed up with an email and password, and has not linked Google, taps Google with the same address, on mobile or web → no account is created or linked, and the sign in screen says to sign in with their password instead. Their password keeps working exactly as before.
- **AC-5**: Closing the Google sheet or browser without finishing → back on the same sign in screen, nothing created, no error shown, and the button can be pressed again.
- **AC-6**: Any other Google failure (Google unreachable, a refused state check, a server error) → the screen shows one plain message, "Google sign-in didn't work. Try again, or use your email and password.", never a raw library error.
- **AC-7**: Where Google is not switched on for a deployment (its two env vars are unset), no sign in or sign up screen shows the Google button, on mobile or web, and no "or" divider is left behind.
- **AC-8**: On iPhone, the Google button follows the iPhone decision below. Proposed: hidden on iPhone until Sign in with Apple is built, shown on Android and the web.
- **AC-9**: The portal's privacy page says that signing in with Google shares the person's name, email address and profile photo with the church, and nothing else.
- **AC-10**: Google's client ID and secret exist only as Convex env vars on each deployment, set by the developer. Nothing is committed, and the mobile app holds no Google secret.

## Decision

**Chosen option**: Option 1, keep the browser based flow that is already wired, and fix it, rather than adding Google's native sign in SDK. See `rationale.md` for the options weighed.

The browser flow needs one Google "Web application" OAuth client per Convex deployment and no native module, so every change here ships over the air and the preview APK is not a blocker. Its cost is a browser sheet instead of Google's native account picker.

### Decisions to confirm (the developer's call)

1. **iPhone.** Proposed: hide the Google button on iPhone for now (`Platform.OS === "ios"`), and plan Sign in with Apple as its own feature before iPhone users get Google. Alternatives: build Sign in with Apple as part of this feature, or show Google on iPhone and argue the case with App Review. Android and the web are not affected by this rule.
2. **SRS wording.** SRS §10's Google Cloud row says "Credentials for Android, iPhone and web". With the browser flow only a web OAuth client per deployment is needed. Proposed: amend that row to "One web OAuth client per deployment; consent screen with privacy policy" when this feature is built. The SRS wins over code, so this needs the developer's yes.

## Feature design

**Data model sketch**: None. Google identities live in the Better Auth component's own `account` table (`providerId: "google"`), as they already would. `convex/schema.ts` is unchanged.

**State transitions**: Unchanged from today. A new Google sign in on mobile creates a visitor exactly as email sign up does. An existing Google sign in creates a session. A Google sign in for an address that already has a password account is refused (AC-4) and creates nothing.

**API surface**:
- One new public Convex query, `auth.providers` (in `convex/auth.ts` or a small `convex/authProviders.ts`), returning `{ google: boolean }` from whether both env vars are set. No arguments, no authentication, no secret in the answer: it says only whether the button should show.
- No new HTTP route. The two mobile `signIn.social` calls gain `callbackURL` and `errorCallbackURL`. The web call keeps its own, plus whatever the build plan's step 2 shows the web path needs (see Build plan).

**Value sourcing**:
| Action | Value produced or displayed | Source |
|---|---|---|
| Whether the Google button shows | Shown or hidden | `auth.providers` query (env vars present on this deployment), combined on mobile with the iPhone rule (`Platform.OS`) |
| Where mobile returns after Google | The app's own link | `callbackURL: "/"`, which the Expo client turns into `<scheme>://` (the scheme is one of `APP_URL_SCHEMES`, already trusted in `convex/auth.ts`) |
| Where mobile returns after a refusal | The sign in screen with an error code | `errorCallbackURL` pointing at the sign in route; how the code reaches the screen is confirmed in Build plan step 3 |
| The message for each failure | Fixed copy | A new `GOOGLE_SIGN_IN_ERROR_MESSAGES` map in `packages/shared` (no account on web, password account exists, generic failure), used by both apps, so mobile and web never drift |
| The new visitor's name and photo | First name, last name, photo | Google's profile, through the existing `onCreate` trigger in `convex/auth.ts` (unchanged) |
| Linking to an existing password account | Refused | Better Auth's default `requireLocalEmailVerified: true`. Email sign ups here never verify the address, so a password account is never linked implicitly |

**Key invariants**:
- A Google sign in never creates an account from the web portal (spec 0004 stays true).
- A Google sign in never joins an existing password account by matching the email alone. Linking, if wanted later, happens only from inside an account its owner is already signed in to (see Follow-up).
- The Google button only shows where pressing it can work.
- No Google secret reaches either app, and nothing about Google is committed.

**Security model**: Authentication only. This feature does not touch `users.role` or `roleAssignments`. A new Google account is a visitor like any other, and portal access still comes only from `roleAssignments`, checked by middleware, layouts and every Convex function as today. Refusing implicit linking (AC-4) closes the known "pre-claimed account" risk: since email sign up never checks that the address belongs to the person, someone could register another person's address with a password, and an implicit link would later hand them that person's Google sign ins. The only data asked of Google is the default `openid email profile` scope, nothing that needs Google's app verification. The client secret lives only in Convex env vars per deployment.

**Critical test scenarios**:
- Happy path, Android: a brand new Google account signs up from the sign up screen → Home, visitor, every AC-1 row and side effect present. Verifies **AC-1**.
- Return visit: sign out, sign in with the same Google account → same `users` row, Home. Verifies **AC-2**.
- Web, existing account: a Google-made account signs in on the portal → `/areas-of-service` (with a role) or `/unauthorized` (without one, exactly as email sign in). A new Google account on the web → refused with the spec 0004 message. Verifies **AC-3**.
- Password account, then Google: sign up with email and password, sign out, tap Google with the same address → refusal message, no link added in the Better Auth `account` table, password still signs in. Verifies **AC-4**.
- Cancel: open the Google sheet, close it → back on the screen, no message. Verifies **AC-5**.
- Switched off: unset the two env vars on a dev deployment → no Google button and no divider on any of the three screens. Verifies **AC-7**.
- iPhone: on an iPhone build, the button follows the confirmed iPhone decision. Verifies **AC-8**.

## Build plan

1. **Google Cloud setup for one dev deployment (the developer's step).** In the church's Google Cloud project: an OAuth consent screen (app name, support email, the portal's `/privacy` page as the privacy policy, default scopes only), and one "Web application" OAuth client whose authorised redirect URI is `<that deployment's CONVEX_SITE_URL>/api/auth/callback/google`. Then `pnpm exec convex env set GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` on that dev deployment. Also check here whether Google accepts a `*.convex.site` address as an authorised domain; if not, a custom domain for the Convex site becomes a prerequisite.
2. **Prove both paths live, before changing code.** On that dev deployment, try a Google sign up from an Android development build and a Google sign in on the portal. Record exactly where each stops (summary points 1 and 2). For the web path, if the state or session cookie lands on the wrong domain as predicted, choose the fix from what the run shows: send the web flow's Google return through the portal's own proxy (a second authorised redirect URI on the portal's domain), or Better Auth's `oauthProxy` plugin, which exists for this kind of split. Write the choice and the evidence into this spec before step 5.
3. **Mobile fix.** Pass `callbackURL: "/"` and an `errorCallbackURL` to the sign in route on both mobile calls. Confirm on the device how a refusal's error code reaches the screen (route params on the returning link, or wrapping the call); show AC-4's and AC-6's messages from the shared map; treat a closed sheet as AC-5 (no message, button usable again). Satisfies **AC-1, AC-2, AC-4, AC-5, AC-6**.
4. **Show the button only where it works.** The `auth.providers` query, read by both mobile screens and the web sign in page; hide the button and its "or" divider when Google is off, and on iPhone per the confirmed decision. Satisfies **AC-7, AC-8**.
5. **Web fix.** Apply step 2's chosen fix, keep spec 0004's refusal and message, and map the password account case to the shared message. Satisfies **AC-3, AC-4, AC-6**.
6. **Shared copy and tests.** `GOOGLE_SIGN_IN_ERROR_MESSAGES` in `packages/shared/src/constants` with a Vitest guard test, and a Convex test for `auth.providers` (true only when both vars are set). Satisfies **AC-6, AC-7**.
7. **Privacy page and docs.** One paragraph on the portal privacy page (**AC-9**). A Google sign in section in `spec/DEPLOYMENT.md`: the consent screen, one OAuth client and redirect URI per deployment, the two env vars, and where each is set (**AC-10**). README already lists the env vars. If the developer says yes, the SRS §10 row amendment.
8. **Staging and production (the developer's yes needed).** The same Google Cloud client and env vars for staging, then production, through the normal `main` and `prod` flow. Turning Google on in production is a production settings change and waits for the developer's go ahead.

## Consequences

**Positive**:
- Google sign in works for the first time, instead of failing silently the day credentials are added.
- People see the button only where it can work, and always get a plain message when it can't.
- A password account can never be taken over through an unverified address.
- Everything ships over the air: no native module, no wait for a preview APK.

**Negative or tradeoffs**:
- Someone who signed up with a password cannot start using Google until linking from inside the account is built (Follow-up). They keep using their password.
- The browser sheet is a little less smooth than Google's native picker.
- If the iPhone decision is to hide Google, iPhone users get email and password only until Sign in with Apple exists.
- Each developer's own dev deployment needs its own OAuth client and redirect URI to try Google locally. Email and password keep working without it.

**Neutral**:
- No schema change and no migration.
- A Google-made account that later uses "Forgot password" gains a password too, since Better Auth's reset adds one. Account deletion (spec 0008) then asks for the password instead of emailing a link, which is the behaviour that spec already defines for anyone with a password.

## Follow-up

- [ ] Sign in with Apple, as its own feature, before iPhone users get Google (if the iPhone decision is to hide it).
- [ ] "Link Google" from Settings, for people who signed up with a password and want Google too. It would use Better Auth's `linkSocial` while signed in, which needs no email verification change.
- [ ] If Google refuses `*.convex.site` as an authorised domain in step 1, a custom domain for the Convex site in each environment, recorded in `spec/DEPLOYMENT.md`.
