# Verify: Store readiness and launch content · spec 0034 · updated 2026-12-23
_Steps derived from spec 0034 acceptance criteria. `/check verify` runs these; `/test` locks the durable ones._

## UI / manual

### Privacy policy page (staging portal)
- [ ] In a private window with no session, open `/privacy` → the page loads, no redirect to `/sign-in` → AC-1
- [ ] Signed in to the portal, open `/privacy` → the page loads, no redirect → AC-1
- [ ] View the page source → no `noindex` robots tag → AC-1
- [ ] The page shows "Last updated 23 December 2026" and the sections in this order: Who we are, What we collect, What we never collect, How we use it, Who can see it, Services that help us run the app, How long we keep it, Your choices, Contact → AC-2
- [ ] Read What we collect against `convex/schema.ts` → every personal field the schema stores is covered, and nothing listed is missing from the schema → AC-3
- [ ] What we never collect mentions payments, precise location, phone contents, advertising and selling → AC-4
- [ ] Who can see it mentions roles, directory sharing, the clan elder rule for listening, the hidden prayer request sender and error reports without personal details → AC-5
- [ ] Services lists Convex, Cloudflare, Expo with Apple and Google, Sentry, Resend, Africa's Talking and Google, and no others → AC-6
- [ ] How long we keep it shows the same removed and kept lists as `/delete-account` → AC-7
- [ ] Your choices has a working link to `/delete-account` → AC-8
- [ ] Contact shows "Kingdom Life Tabernacle" and the contact address → AC-9
- [ ] Set `PRIVACY_CONTACT.email` to `''` locally → Contact says "Use Help & Support in the app." → AC-9
- [ ] Open `/delete-account` → the bottom has a link to the privacy policy that opens `/privacy` → AC-10
- [ ] Open both pages on a phone width (375 px) → readable, no sideways scrolling → AC-1

### App (preview build or Expo Go against staging)
- [ ] Open My Profile → gear → Settings → Help group shows Help & Support, then Privacy policy → AC-11
- [ ] Tap Privacy policy → the browser opens the staging portal's `/privacy` → AC-11, AC-12
- [ ] Run a build without `EXPO_PUBLIC_PORTAL_URL` → the row is hidden and the console warns naming the variable → AC-11

### Permissions (AC-20)
- [ ] In `apps/mobile`, run `APP_VARIANT=production npx expo config --type introspect --json` → iOS usage keys are only the calendar ones, `NSPhotoLibraryUsageDescription` and `NSCameraUsageDescription`, each with the KLT text; Android permissions have no `RECORD_AUDIO` → AC-20
- [ ] On a new preview build, edit the profile photo → iPhone asks with the KLT photos text; take a photo → the KLT camera text → AC-20
- [ ] Add an event to the calendar on the same build → still works → AC-20

### Store pack
- [ ] `docs/store/README.md` lists every F5-10 item with a status → AC-13
- [ ] `docs/store/listing.md`: short description is 80 characters or fewer, subtitle 30 or fewer, full description under 4,000 → AC-14
- [ ] `docs/store/privacy-answers.md`: each collected type appears in the policy's What we collect, and the reverse → AC-15
- [ ] `docs/store/review-notes.md` explains the giving flow, has no password in it, and says who creates the test account → AC-16
- [ ] `docs/store/screenshots.md` names the screens and sizes and the staging-only rule → AC-17
- [ ] `docs/store/launch-content.md` lists all seven F5-12 items with where, who and status → AC-18

## Automated
- [ ] `pnpm exec vitest run --config packages/shared/vitest.config.ts privacy` passes → AC-12, AC-19
- [ ] `pnpm exec tsc --noEmit -p .` in `apps/admin` and in `apps/mobile` are clean
