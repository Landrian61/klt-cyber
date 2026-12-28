# 0036. Google sign-in — rationale

## Context

SRS F1-01 asks for Google sign up on mobile, "wired on the backend and switched on in production". The scope (feature 30) described the backend as already wired, so the remaining work looked like setting two env vars. Reading the code against the installed libraries (`better-auth` and `@better-auth/expo`, both 1.6.11) showed that Google sign in has never run end to end anywhere, and that it would not work as written:

- **Mobile return.** `apps/mobile/app/(auth)/sign-in.tsx` and `sign-up.tsx` call `signIn.social` without a `callbackURL`. In `better-auth/dist/oauth2/state.mjs` the callback then defaults to the server's `baseURL`, which is the `https://*.convex.site` address. In `@better-auth/expo/dist/index.js` the server plugin only appends the session cookie to the final redirect when it is not `http`/`https`, and in `client.js` the Expo client only turns a relative `callbackURL` into the app's link. So the browser sheet ends on a web page and no session ever reaches the app.
- **Web return.** The portal reaches Better Auth through its same origin `/api/auth` proxy, but `baseURL` is `CONVEX_SITE_URL`, so Google returns the person to `convex.site`. Better Auth's database state strategy still checks a signed `oauth_state` cookie on return (`better-auth/dist/state.mjs`, `skipStateCookieCheck` is off), and that cookie was set on the portal's domain. The session cookie would also be set on `convex.site`, not on the portal. Spec 0004's AC-3 (refusing a new Google account on the web) was built against this path but could not be tried, since no credentials existed.
- **Refusals.** `better-auth/dist/oauth2/link-account.mjs` refuses to link a Google identity to an existing account unless that account's email is verified (`requireLocalEmailVerified` defaults to true). Email sign up here never verifies addresses (`requireEmailVerification: false`, no verification email), so every password account would be refused, and the Expo client would swallow that refusal without a word.
- **Production.** No Google env vars are set in production, yet all three sign in screens show the button.

Separately, Apple's App Review Guideline 4.8 asks an app that offers a third party login like Google to also offer an equivalent option that limits data to name and email, lets people keep their email private, and doesn't track. Apple's forum threads show App Review not accepting an ordinary email and password account as that equivalent. The SRS plans TestFlight external testing, which goes through review.

## Options considered

### Option 1: Keep the browser based flow and fix it (chosen)

Keep `signIn.social` through the browser sheet that `@better-auth/expo` already drives, add the missing return addresses, surface refusals, prove and fix the web return, and hide the button where it can't work.

**Pros**:
- Matches what is already built in all three screens and `convex/auth.ts`; the changes are small.
- Needs no native module, so it ships over the air and doesn't wait for a preview APK.
- One Google "Web application" OAuth client per deployment is all the setup needed.

**Cons**:
- A browser sheet instead of Google's native account picker.
- The web return still needs one live run to pick the right fix.

### Option 2: Google's native sign in SDK on mobile

Use a native Google sign in module to get an ID token on the device and pass it to `signIn.social({ idToken })`.

**Pros**:
- Google's native account picker, slightly smoother.
- Avoids the browser return on mobile entirely.

**Cons**:
- A native module, so a new preview APK and store build before anyone can try it.
- Needs separate Android (with each build's signing fingerprint) and iPhone OAuth clients per variant, on top of the web client the portal still needs.
- Doesn't help the web portal's return problem at all.

### Option 3: Leave Google off and drop it from the launch

Hide the button everywhere and treat Google as later work.

**Pros**:
- No work and no Google Cloud setup now.

**Cons**:
- Contradicts SRS F1-01, which asks for it at launch; that would need an SRS change.
- Still leaves the broken buttons to remove.

## Why these defaults

- **Refuse linking a password account.** Better Auth's default. Since addresses are never verified at email sign up, an automatic link would let someone register another person's address with a password and then share that person's Google sign ins. A clear message ("sign in with your password") costs a little convenience and keeps accounts safe. Linking from inside a signed in account is a safe later addition.
- **A query for whether Google is on.** Reading the deployment's env vars through a tiny public query keeps one switch (setting the two vars) for both apps, with no app rebuild or extra env var per surface.
- **Hide Google on iPhone for now (proposed).** The smallest store safe choice until Sign in with Apple is built. Building Sign in with Apple now would need an Apple developer account in the church's name (an SRS launch step not yet done) and its own setup, which is bigger than this feature.

## Sources

- `better-auth` 1.6.11: `dist/oauth2/state.mjs`, `dist/state.mjs`, `dist/oauth2/link-account.mjs`, `dist/api/routes/callback.mjs`, `dist/api/routes/sign-in.mjs`, `dist/api/routes/password.mjs`
- `@better-auth/expo` 1.6.11: `dist/index.js`, `dist/client.js`
- Apple Developer Forums, Guideline 4.8 rejection notices: https://developer.apple.com/forums/thread/760302
