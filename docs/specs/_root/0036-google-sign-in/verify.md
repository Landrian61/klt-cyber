# Verify: Google sign-in · spec 0036 · updated 2026-12-28
_Steps derived from spec 0036's acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._

## Setup
- [ ] A dev deployment with `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` set, and its redirect URI registered in Google Cloud (Build plan step 1)
- [ ] An Android development or preview build pointed at that deployment (Expo Go can't be used: its `exp://` link is not a trusted app scheme)
- [ ] Two test Google accounts: one never used here, and one whose address you first sign up with by email and password

## UI / manual

### Mobile (Android)
- [ ] Sign up screen → "Continue with Google" → pick the new Google account → Home, signed in → AC-1
- [ ] In the data: one `users` row with `role: "visitor"`, `profileCompleted: false`, first and last name from Google, the Google photo URL; one `user.signup` activity log; the welcome email queued; the Hospitality app visitor row → AC-1
- [ ] Sign out, then sign in with the same Google account from the sign in screen → Home, and still exactly one `users` row for that address → AC-2
- [ ] Open the Google sheet and close it without choosing → back on the screen, no message, button works again → AC-5
- [ ] Sign up with email and password using the second account's address, sign out, tap Google with that Google account → the "sign in with your password" message; no `google` row added to the Better Auth `account` table; the password still signs in → AC-4
- [ ] Turn off the network after the Google sheet opens (or force a failure) → the generic "Google sign-in didn't work" message, never a raw error → AC-6

### Web portal
- [ ] With the Google-made account holding a role: "Continue with Google" → `/areas-of-service`, signed in. Without a role → `/unauthorized`, as with email sign in → AC-3
- [ ] A Google account with no account here → refused on `/sign-in` with "No account found. Create one in the KLT Cyber mobile app first."; nothing created → AC-3
- [ ] The password account's address with Google → the "sign in with your password" message → AC-4

### Switched off and iPhone
- [ ] Unset both env vars on the dev deployment → no Google button and no "or" divider on the mobile sign in, mobile sign up and portal sign in screens → AC-7
- [ ] On an iPhone build, the button follows the confirmed iPhone decision (proposed: hidden) → AC-8

### Content and secrets
- [ ] The portal's `/privacy` page says Google sign in shares name, email address and profile photo → AC-9
- [ ] `git grep -i "GOOGLE_CLIENT_SECRET"` shows only docs and `convex/auth.ts`'s `process.env` read, no value; no Google value in any `EXPO_PUBLIC_*` or `NEXT_PUBLIC_*` variable → AC-10

## Automated (`/test`)
- [ ] `packages/shared`: `GOOGLE_SIGN_IN_ERROR_MESSAGES` has the three keys and no empty copy → AC-6
- [ ] Convex: `auth.providers` returns `{ google: true }` only when both vars are set → AC-7

## Acceptance-criteria coverage
- AC-1 … the mobile sign up step and its data check
- AC-2 … the mobile return visit step
- AC-3 … the two web steps
- AC-4 … the mobile and web password account steps
- AC-5 … the cancel step
- AC-6 … the failure step and the shared copy test
- AC-7 … the switched off step and the Convex test
- AC-8 … the iPhone step
- AC-9 … the privacy page step
- AC-10 … the secrets step
