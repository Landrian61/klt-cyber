# Scope: KLT Cyber Church App — Phase 01

Kingdom Life Tabernacle's digital church platform: a mobile member app and a web portal for department leaders, on one shared Convex backend. Serves about 50 ministers at launch (29 November 2026), then the whole congregation.

**Build approach:** Tracer Bullet (each numbered feature is built end to end — backend, UI, tests — through the full `/architect → /develop → /check verify → /test → /check review → /document → /sync` loop, rather than layering one discipline across the whole app at a time). Inferred from `spec/BUILD-PLAN.md` §1's per-feature loop; not asked as a panel since the build plan already fixes it.
**Workflow:** Beta (after `/develop`: `/check verify`, `/test`, `/document` — the project default). GA features add a fresh-model `/check review` before `/document`; Alpha features skip `/test`. Set by `spec/BUILD-PLAN.md` §1.1, not the generic skill default.

_This scope transcribes the already-agreed `spec/BUILD-PLAN.md` into the living format `/develop`, `/check`, `/test` and `/sync` read from. It does not re-decide order, tiers, or tracks — those come from the build plan. Skip `/architect` on any feature the moment you already know how to build it._

## At a glance

| # | Feature | Phase | Status |
|---|---|---|---|
| 1 | Spec and repo cleanup | Week 1 | existing |
| 2 | Staging and production environments, safe seeding, backups | Week 1 | in-progress |
| 3 | Error screens, Sentry, update channels | Week 1 | in-progress |
| 4 | Stay signed in | Week 1 | in-progress |
| 5 | Remove suspension and web sign-up; move System Admin pages into Administration | Week 1 | in-progress |
| 22 | Devotionals and past events | Week 1 | in-progress |
| 6 | Department-scoped permissions, portal access rules, permission tests | Week 2 | in-progress |
| 7 | Password reset and the five emails (Resend) | Week 2 | in-progress |
| 8 | Account deletion | Week 2 | in-progress |
| 11 | Cancel and restore a single program occurrence | Week 2 | done |
| 12 | Mobile shell and Home slots | Week 2 | in-progress |
| 15 | Updates "My groups", Events & Programs, add to calendar | Week 2 | in-progress |
| 31 | Platform analytics and cost register | Week 2 | in-progress |
| 17 | Shared department shell | Week 3 | in-progress |
| 10 | Notification targeting: appointment audiences, revocation notice, first-publish only, deep links to ended items | Week 3 | in-progress |
| 9 | Profile lifecycle core: pending edits, send-back, edit after verification, clan "I don't know", name and photo sync, spouse search fix, mentorship bug | Week 3 | in-progress |
| 25 | Library: catalogue, free content, stock | Week 3 | in-progress |
| 26 | Real Estate: Tower of Faith and spaces to let | Week 3 | in-progress |
| 20 | Radio core: schedule, player, status, listening records, follow, recordings | Week 4 | in-progress |
| 18 | Administration core: dashboard fix, directory contacts, departments and clans pages, events with times, audiences and cancel, year planner delete | Week 4 | in-progress |
| 13 | Member directory with sharing | Week 4 | in-progress |
| 14 | My Profile and settings | Week 4 | in-progress |
| 24 | Hospitality core: visitors, follow-ups, regulars, clan placement, reports | Week 4 | in-progress |
| 34 | Hospitality dashboard and grouped sidebar | Week 4 | in-progress |
| 28 | Notification settings, web bell, images | Week 4 | in-progress |
| 16 | Give and Finance giving settings | Week 5 | in-progress |
| 19 | Pastoral: Home content, church overview, Radio inbox | Week 5 | in-progress |
| 27 | Hospitality SMS (Africa's Talking) | Week 5 | in-progress |
| 32 | Radio Insights with PDF and city list | Week 5 | in-progress |
| 33 | Library dashboard: collection, stock and free content | Week 5 | in-progress |
| 23 | Clan portal and Super T | Week 6 | in-progress |
| 29 | Mentorship confirmation and reminders | Week 6 | in-progress |
| 30 | Google sign-in | Week 6 | in-progress |
| 21 | Store readiness and launch content | Pilot | in-progress |

## Week 1

### 1. Spec and repo cleanup · existing · Alpha
Track A. Turn the SRS into the single source of truth for the build and retire the old scattered docs, so every later feature builds against one agreed document.
**Done when:** F5-01: `docs/` is deleted and every reference to it removed (including comments citing the missing `docs/Alignment.md`); `spec/SRS.md` is the cited source of truth; `AGENTS.md`/`CLAUDE.md` are short, correct working instructions pointing to it; the DATA_MODEL increments convention is retired from code comments.
SRS: F5-01 · code: `spec/`, `AGENTS.md`, `.gitignore` (commits `54e539f`, `378fa29`)

### 2. Staging and production environments, safe seeding, backups · in-progress
Track A. Give the app real staging and production homes with the right data in each, so nothing built after this runs against a fake or unsafe environment.
**Done when:** F5-02: separate staging and production Convex/R2/Cloudflare/EAS environments exist. F5-03: production seeds only the 12 clans, 13 departments, seeded radio programs and Tower of Faith facility names as hidden drafts, the first System Admin only from `SEED_ADMIN_EMAIL`, and no sample data; staging gets sample data. F5-04: staging mirrors production and every change is tested there first. F5-05: regular restorable backups, and one before any risky change.
- [x] Design it (spec): `/architect staging and production environments`
Spec: [0001](../specs/_root/0001-production-readiness-safe-seeding.md)
- [x] Build it: `/develop staging and production environments`
  - [x] Guard infrastructure: `convex/lib/environment.ts` (`isProductionDeployment`, a pure function), satisfies AC-2, AC-6
  - [x] Safe-everywhere reference seeds: `seed.ts:facilityDrafts`, `seed.ts:weeklyPrograms`, satisfies AC-3, AC-4
  - [x] Guard + bug fixes on the sample seeds: `contentSeed.ts` (remove the role-grant bug, add `allowSampleData` + the guard), `churchAdminSeed.ts` (same guard, fix the seeding-order check), satisfies AC-1, AC-2, AC-5, AC-7
  - [x] Automated tests for the guard, idempotency, and order-independence, satisfies AC-1 through AC-7
- [ ] Verify it: `/check verify staging and production environments`
- [x] Test it: `/test staging and production environments`
- [x] Document it: `/document staging and production environments`
SRS: F5-02, F5-03, F5-04, F5-05, NF-15, NF-16 · code: `convex/seed.ts` (`bootstrapSystemAdmin` already reads `SEED_ADMIN_EMAIL`), `convex/churchAdminSeed.ts`, `convex/contentSeed.ts`, `convex/lib/environment.ts`

### 3. Error screens, Sentry, update channels · in-progress
Track A. Make failure visible and recoverable instead of a blank screen or crash, and get eyes on production errors before ministers report them.
**Done when:** F5-06: every screen shows a friendly message and retry on failure, web and mobile (NF-06). F5-07: Sentry captures errors and crashes from mobile, web and backend (NF-13). F5-08: Expo OTA updates run on separate staging and production channels (NF-14). M1-04: a poor connection shows a clear message and retry, not a blank screen.
- [x] Design it (spec): `/architect error screens, Sentry, update channels`
Spec: [0002](../specs/_root/0002-error-screens-sentry-update-channels/index.md) (umbrella: error screens, Sentry observability, update channels — the last one already shipped, documented not designed)
- [x] Build it: `/develop error screens, Sentry, update channels`
  - [x] Backend Sentry: provisioning, the action-only `reportError` helper, Convex env vars — satisfies AC-3 (0002-sentry-observability.md). Sentry org + 3 projects provisioned, `SENTRY_DSN`/`SENTRY_ENVIRONMENT` set on the dev deployment; staging/production deployments still need the same `convex env set` once those deployments are live.
  - [x] Error screens shared components: `ErrorState`, the connectivity hook, the dependency free fallback, the retry cooldown — satisfies AC-1, AC-2, AC-4, AC-5 (0002-error-screens.md)
  - [x] Sentry SDK init on mobile and web, user context wiring — satisfies AC-1, AC-2, AC-4, AC-5, AC-6 (0002-sentry-observability.md)
  - [x] Wire the four reference screens (boundary for query paths, upgraded local catch for mutation paths) — satisfies AC-1, AC-3, AC-6 (0002-error-screens.md), AC-1, AC-2 (0002-sentry-observability.md)
  - [x] CI config (source maps, release tagging per surface) and a mobile dev-client rebuild/preview APK build to verify the new native dependencies — satisfies AC-7 (0002-sentry-observability.md). All credentials wired (GitHub Actions secret, EAS env vars, Cloudflare Build vars). The "development"-profile EAS build succeeded 2026-10-10 (run `38047517814`); along the way fixed two real bugs (Sentry/NetInfo pinned to non-Expo-compatible npm-latest versions; a pre-existing, unrelated `fingerprint` runtime-version/`GOOGLE_SERVICES_JSON` mismatch dormant since 2026-09-24, worked around for the `development` profile only — see Follow-up). `preview`/`production` profiles still carry the real `fingerprint` policy and haven't been rebuilt since this feature's native deps landed; they'll hit the same dormant mismatch when they are.
- [ ] Verify it: `/check verify error screens, Sentry, update channels`
- [ ] Test it: `/test error screens, Sentry, update channels`
- [ ] Document it: `/document error screens, Sentry, update channels`
SRS: F5-06, F5-07, F5-08, M1-04, NF-06, NF-13, NF-14

### 4. Stay signed in · in-progress
Track A. Stop asking ministers to sign in on every launch — a launch blocker.
**Done when:** F1-09: reopening the app goes straight to Home; session persists until sign-out, deletion, or long-period expiry (NF-10, now also covering the web portal). The cause of today's forced re-sign-in is investigated, not assumed.
- [x] Design it (spec): `/architect stay signed in`
Spec: [0003](../specs/_root/0003-stay-signed-in/index.md)
- [ ] Build it: `/develop stay signed in`
  - [ ] Diagnose the real cold launch cause on the preview APK (force stop and relaunch, check the keychain and the `/get-session` response), satisfies AC-1
  - [x] Fix the confirmed sign out bug: register the `expo()` server plugin, widen `trustedOrigins` via a shared `packages/shared` constant, satisfies AC-3, and AC-1 if the diagnosis points there
  - [x] Set the 30 day rolling session policy shared by mobile and the web portal, and correct the stale plugin comment, satisfies AC-2, AC-6
  - [ ] Roll out to dev, staging and production, then verify by hand on both surfaces, satisfies AC-1 (if resolved), AC-2, AC-3, AC-4, AC-5, AC-6
- [ ] Verify it: `/check verify stay signed in`
- [ ] Test it: `/test stay signed in`
- [ ] Document it: `/document stay signed in`
SRS: F1-09, NF-10 · code: `convex/auth.ts`, `packages/shared/src/constants/appSchemes.ts`, `apps/mobile/app.config.ts`, `apps/mobile/lib/auth.ts`

### 5. Remove suspension and web sign-up; move System Admin pages into Administration · in-progress · GA
Track A. Retire two features nobody should have (suspension, web sign-up) and fold the System Admin's separate area into Administration, since it never needed its own portal.
**Done when:** F1-05: suspend/reactivate controls, the status field and the badge are removed entirely. F1-02: web sign-up is removed (portal access rules in SRS §3.2). F3-02: no separate System Admin portal — `/system-admin` is removed, its pages move under Administration. F3-03: Administration shows the extra System Admin pages (accounts, roles, audit log, analytics, cost register). A8-01/A8-02: account and role management move with it, moved not rebuilt. A8-03: audit log browsing already works, just needs to move.
- [x] Design it (spec): `/architect remove suspension and web sign-up`
Spec: [0004](../specs/_root/0004-remove-suspension-web-signup/index.md)
- [ ] Build it: `/develop remove suspension and web sign-up`
  - [ ] Remove suspension end to end: a two part schema migration (widen then narrow), drop the backend mutations/filters and the UI, delete the dead shared types, keep historical audit log entries, satisfies F1-05 — PR A code done and its migration run against the real dev deployment (`migrateUserStatus`: 27 docs migrated, `verifyUserStatusMigration`: `staleCount: 0`, confirmed live during `/check verify`); staging and production still need the same run before PR B (narrowing `convex/schema.ts`, deleting `userStatusMigration.ts`) can merge
  - [x] Close the web sign up gap: `disableImplicitSignUp` on Google plus the two mobile `requestSignUp` call sites, remove the web sign up page and its links, satisfies F1-02 — rebuilt per spec: the first pass gated email/password sign up on the request's `Origin` header, which `/check verify` found Convex strips before any function runs (confirmed with a live test); now gated on an explicit `X-Client-Platform: mobile` header (shared via `packages/shared/src/constants/auth.ts`) that mobile's sign up call sets, same pattern as the Google path. Typecheck/tests/lint all green; live re-verification of AC-6 (and the still-blocked AC-3/AC-4 device checks) is `/check verify`'s to confirm next
  - [x] Move Accounts and Audit log from `/system-admin` into Administration behind a System Admin only guard, fold the one surviving dashboard card in (fixing an existing non admin crash along the way), redirect the old URLs, leave Content/Themes in place, satisfies F3-02, F3-03, A8-01, A8-02, A8-03 — built on top of spec 0029's branch, which moved Themes to Pastoral, so `/system-admin` is now removed entirely and every old URL redirects (see the spec's "Changes since this was written")
- [ ] Verify it: `/check verify remove suspension and web sign-up`
- [ ] Test it: `/test remove suspension and web sign-up`
- [ ] Review it (fresh model): `/check review remove suspension and web sign-up`
- [ ] Document it: `/document remove suspension and web sign-up`
SRS: F1-05, F1-02, F3-02, F3-03, A8-01, A8-02, A8-03 · code: `apps/admin/app/(admin)/areas-of-service/admin/(system)/` (accounts, activity), `apps/admin/next.config.ts` (old URL redirects), `convex/auth.ts`, `convex/admin.ts`, `convex/schema.ts`, `packages/shared/src/enums/user.ts`

### 22. Devotionals and past events · in-progress
Track B. Give members a daily devotional and a browsable archive of past church events, both run entirely by Media.
**Done when:** D1-01/D1-04: Media writes and edits a devotional (title, scripture, text, date), one per date, and can schedule ahead. D1-03: a user reads today's devotional on Home (M2-03) and browses recent ones. P1-01/P1-03: Media adds a past event with title, date and YouTube link, with an automatic thumbnail. P1-02: a user browses past events as thumbnails and opens them in YouTube (M4-05).
- [x] Design it (spec): `/architect devotionals and past events`
Spec: [0005](../specs/_root/0005-devotionals-past-events/index.md)
- [ ] Build it: `/develop devotionals and past events`
  - [x] Schema + authz foundation: `devotionals` and `pastEvents` tables, `getMediaDepartmentId`, `requireMediaAuthority`, `getMediaAuthorityOrNull` in `convex/lib/authz.ts`, satisfies AC-9 (backend), AC-11 (foundation)
  - [x] Media portal shell: `/media/` route group, layout with Media authority check, `MediaSidebar` (Devotionals, Past events only), satisfies AC-9
  - [x] Devotionals backend: `convex/devotionals.ts` with `listDevotionals`, `getToday`, `listRecent`, `createDevotional`, `updateDevotional`, `deleteDevotional`, satisfies AC-1, AC-5, AC-11
  - [x] Devotionals admin UI (rewire): move from `/admin/` to `/media/`, replace mock hooks with real Convex hooks, satisfies AC-2, AC-5
  - [x] Mobile Home devotional card: `getToday` subscription with client dateKey, body preview (~140 chars), hidden when null, "See all" link, satisfies AC-3
  - [x] Mobile devotionals browse screen: `app/devotionals.tsx`, `listRecent` with todayKey filter, satisfies AC-4
  - [x] Past events backend: `convex/pastEvents.ts` with `listPastEvents`, `listPastEventsPublic`, `createPastEvent`, `updatePastEvent`, `deletePastEvent`, satisfies AC-6, AC-8, AC-11
  - [x] Past events admin UI (rewire): move from `/admin/` to `/media/`, replace mock hooks with real Convex hooks, satisfies AC-8
  - [x] Mobile past events section: 6 item preview on Events & Programs, YouTube deep links, "See all" if more exist, satisfies AC-7
  - [x] Cleanup and redirects: 308 redirects from `/admin/devotionals` and `/admin/past-events`, remove mock layer, remove links from AdminSidebar, satisfies AC-10
- [ ] Verify it: `/check verify devotionals and past events`
- [ ] Test it: `/test devotionals and past events`
- [ ] Document it: `/document devotionals and past events`
SRS: D1-01, D1-02, D1-03, D1-04, P1-01, P1-02, P1-03, M2-03, M4-05

## Week 2

### 6. Department-scoped permissions, portal access rules, permission tests · in-progress · GA
Track A. Make every permission in the SRS real on the server, since every later department feature depends on it holding.
**Done when:** F3-01: the Areas of Service hub shows exactly the departments a person can open. F3-04: an HOD sees their own roster only, full profiles, regardless of sharing. F3-05: a delegate only sees buttons the backend will actually let them use. F3-08: church content requires sign-in on every query. F3-09: an HOD appointment always names a department — no unscoped HOD. F3-19: Media, Hospitality and Library roster members open their department portal without holding a role. F5-09/NF-01: automated tests cover the permission rules.
- [x] Design remaining work (spec): `/architect department-scoped permissions`
Spec: [0006](../specs/_root/0006-department-scoped-permissions/index.md)
- [x] Build it: `/develop department-scoped permissions`
  - [x] Content sign in gating and portal access helper (AC-1, AC-4)
  - [x] Roster scoped reads and department access widening (AC-2, AC-7)
  - [x] Hub page with paused tiles, HOD validation, delegate UI trimming (AC-3, AC-5, AC-6)
  - [x] Backend permission tests (AC-8)
Code: `convex/lib/authz.ts` (hasPortalAccess), `convex/events.ts`, `convex/themes.ts`, `convex/announcements.ts`, `convex/weeklyPrograms.ts`, `convex/facilities.ts`, `convex/departmentMemberships.ts` (getRosterReadAuthorityOrNull, listMyDepartmentsForHub, getDepartmentAccess), `convex/roles.ts` (HOD validation), `packages/shared/src/enums/departments.ts` (ROSTER_PORTAL_DEPARTMENTS, PAUSED_DEPARTMENTS), `apps/admin/app/(admin)/areas-of-service/` (hub + paused tiles), `apps/admin/app/(admin)/admin/roster/RosterClient.tsx` (delegate trimming), `convex/permissions.test.ts` (17 tests)
- [ ] Verify it: `/check verify department-scoped permissions`
- [ ] Test it: `/test department-scoped permissions`
- [ ] Review it (fresh model): `/check review department-scoped permissions`
- [ ] Document it: `/document department-scoped permissions`
SRS: F3-01, F3-04, F3-05, F3-08, F3-09, F3-19, S1-03, F5-09, NF-01, NF-17

### 7. Password reset and the five emails (Resend) · in-progress
Track A. Let anyone who forgets their password get back in, and send the five emails the SRS actually calls for — no more, no less.
**Done when:** F1-03: a reset link is requested by email, expires, and the screen shows the same message whether or not the email exists. Exactly five events send email: welcome, password reset, profile verified, profile sent back, account deletion confirmed — from a church-domain Resend address, replies to `kingdomlifeug@gmail.com`.
- [x] Design it (spec): `/architect password reset and emails`
Spec: [0007](../specs/_root/0007-password-reset-emails/index.md)
- [ ] Build it: `/develop password reset and emails`
  - [ ] Email layer foundation: Resend provisioning checklist, the `@convex-dev/resend` component pinned and registered, the closed five template registry plus its two guard tests in `packages/shared`, the shared layout with HTML escaping, and `internal.emails.send` with per template idempotency keys, satisfies AC-14, AC-15, AC-17, AC-20 — all code built and green (component pinned at `0.2.9` and registered, registry plus both guard tests, escaping layout, `internal.emails.send` with the idempotency formulas). Left open deliberately: the Resend account itself and the five `RESEND_*`/`EMAIL_*` env vars on the dev deployment, which need the account owner's credentials. AC-17 cannot pass until those are set
  - [ ] Reset backend wiring in `convex/auth.ts`: the `sendResetPassword` callback through the scheduler, the 1 hour expiry from the shared constant, session revocation, and the database backed rate limiter (plus the one time check that a real client address reaches it on both the mobile and portal proxy paths), satisfies AC-3, AC-5, AC-8, AC-11, AC-18 — all code built and typechecking. Left open: the one time live check of the limiter, which matters more than the spec assumed. Better Auth keys counters on the client IP from `x-forwarded-for` and **skips limiting entirely** (one log warning) when it cannot read one, so if Convex does not forward that header, AC-11 silently does not hold. Also still to measure: the access token window AC-8 names
  - [x] Both portal pages: `/reset-password` (form, expired state with inline re request, success panel) and `/forgot-password`, each public, allowlisted in middleware, `noindex`, with loading, offline and rate limited states, satisfies AC-2, AC-6, AC-7, AC-9, AC-10, AC-21
  - [x] Mobile forgot password screen: replace the `setTimeout` mock with the real call passing `redirectTo`, add `EXPO_PUBLIC_PORTAL_URL` per EAS profile, and fix the expiry copy, satisfies AC-1, AC-4, AC-21
  - [ ] Delivery visibility and the other four emails: the `/resend-webhook` route and event handler writing `email.failed` to Sentry, the remaining templates, the welcome and profile verified triggers, then the verified sending domain and production config, satisfies AC-12, AC-13, AC-16, AC-17, AC-19 — all code built and green (route, signature verified handler, all five templates, welcome trigger in `auth.ts` `onCreate`, profile verified trigger in `verifyProfile`). Left open: registering the webhook in the Resend dashboard per environment, and the verified sending domain plus production `EMAIL_FROM`/`EMAIL_TEST_MODE`, which is blocked on the spec's open DNS identity decision (subdomain versus root)
- [ ] Verify it: `/check verify password reset and emails`
- [ ] Test it: `/test password reset and emails`
- [ ] Document it: `/document password reset and emails`
SRS: F1-03, F1-10 · code: `convex/emails.ts`, `convex/emails.test.ts`, `convex/lib/emails/{layout,templates}.ts`, `convex/auth.ts`, `convex/http.ts`, `convex/convex.config.ts`, `convex/memberProfiles.ts` (`verifyProfile`), `packages/shared/src/constants/emails.ts`, `apps/admin/app/(auth)/{reset-password,forgot-password}/`, `apps/admin/components/auth/RequestResetForm.tsx`, `apps/admin/lib/password-reset.ts`, `apps/admin/middleware.ts`, `apps/mobile/lib/password-reset.ts`, `apps/mobile/app/(auth)/forgot-password.tsx`, `apps/mobile/eas.json`

### 8. Account deletion · in-progress · GA
Track A. Let a person leave the platform from inside the app, without leaving their personal data behind.
**Done when:** F1-06: deleting an account revokes roles, leaves rosters, and anonymizes personal data (not erasing it); the audit log keeps an anonymized record; a confirmation email is sent; a public web page also accepts deletion requests.
- [x] Design it (spec): `/architect account deletion`
Spec: [0008](../specs/_root/0008-account-deletion/index.md)
- [ ] Build it: `/develop account deletion`
  - [ ] Prove the identity delete, then land the schema: a throwaway spike confirming `@convex-dev/better-auth` 0.12.2 can destroy an identity and revoke its sessions on dev, then `users.deletedAt`, `users.identityDeletePending` and the `accountDeletionRequests` table in one migration, sequenced after spec 0004's PR B has run on staging and production, satisfies AC-3, AC-10, AC-15 — schema code written and typechecking (`users.deletedAt`, `users.identityDeletePending`, the `by_identityDeletePending` index, the `accountDeletionRequests` table, plus an `activityLogs.by_target` index the metadata scrub needs and the spec's sketch did not list). Left open deliberately: nothing has been pushed to any Convex deployment, so the schema is not live anywhere. The spike was de risked statically rather than live — `components.betterAuth.adapter.deleteOne`/`deleteMany` both exist and `deleteMany` is paginated, and the component's delete trigger dispatches through optional chaining with only `user.onCreate` registered, so destroying the identity provably cannot cascade into our `users` row. The live run on dev still owes. Also still true: spec 0004's PR B has not run on staging or production, so `users.status` is still widened
  - [x] In app deletion end to end: the `precheck` query, `performDeletion` anonymizing the `users` row, the `deleteMyAccount` action, the `deletedAt` guard in `convex/lib/authz.ts`, and the mobile confirm screen with its signed out cleanup, satisfies AC-1, AC-2, AC-3, AC-9, AC-10, AC-12, AC-17, AC-19, AC-23 — not built behind a hidden flag after all, because the slice 2 fan out landed in the same pass, so no build ever existed that could delete an account while profile data survived. The password is verified by a real `signInEmail` attempt, because Better Auth exposes no "check this password" call, and enabling its own `deleteUser` endpoint was rejected deliberately: it would have opened a public route that destroys an identity while leaving our `users` row live and full of personal data
  - [x] Everything personal actually goes: profiles, children and leadership rows deleted, spouse links cleared, R2 objects deleted after the commit, role and membership rows transitioned with their free text cleared, notification rows paginated, the audit entry written and existing metadata scrubbed deny by default, then the entry point revealed, satisfies AC-1, AC-4, AC-5, AC-6, AC-7, AC-8, AC-13, AC-20, AC-24 — the scrub runs before the deletion entry is appended, not after, because that entry carries `viaPublicPage`, which is deliberately off the allow list and would otherwise have been scrubbed out of the very record it was written to make. R2 keys are discriminated from absolute URLs, so a Google avatar or a seeded Unsplash cover is never handed to the bucket as a key
  - [ ] The retry, the sweep and the released address: Sentry reporting plus `retryIdentityDelete` selecting on `identityDeletePending`, patching every existing user count and list to exclude `deletedAt`, and confirming a fresh sign up on the released address, satisfies AC-11, AC-18, AC-22 — the retry action, its Sentry reporting and the whole AC-22 sweep are built and green (`convex/admin.ts` directory list and dashboard counts, `convex/notifications.ts` "everyone" audience, `convex/users.ts` spouse picker, both `convex/emails.ts` recipient lookups, and the two seed actor pickers; the three `SEED_ADMIN_EMAIL` lookups in `convex/seed.ts` need no guard, since an anonymized row's address can never match one). Left open: AC-11, confirming a fresh sign up on the released address, which needs a live deployment to exercise
  - [x] The public door: the SRS amendment to six email events and the new template, `requestByEmail` and `confirmByToken` with hashed tokens bound to a `userId`, the rate limit and its indistinguishable reply, the shared message constants, the emailed link path for accounts with no password, and the public page in `apps/admin`, satisfies AC-14, AC-15, AC-16, AC-17, AC-21 — `spec/SRS.md` now says six events, and all four places that enforce the closed registry moved in the same change (the shared list, its length guard test, the `Record<EmailTemplate, ...>` renderer map, and the `vEmailTemplate` validator in `convex/emails.ts`). The confirm page deletes on a button press rather than on GET, so a mail client or security scanner prefetching the link cannot destroy an account
- [ ] Verify it: `/check verify account deletion`
- [ ] Test it: `/test account deletion`
- [ ] Review it (fresh model): `/check review account deletion`
- [ ] Document it: `/document account deletion`
SRS: F1-06 · code: `convex/accountDeletion.ts`, `convex/schema.ts` (`users.deletedAt`/`identityDeletePending`, `accountDeletionRequests`, `activityLogs.by_target`), `convex/lib/authz.ts` (the `getCurrentUser` deleted guard), `convex/emails.ts` (`sendAccountDeletionRequested`), `convex/lib/emails/templates.ts`, `convex/{admin,notifications,users,churchAdminSeed,contentSeed}.ts` (AC-22 exclusions), `packages/shared/src/constants/accountDeletion.ts` (plus its test), `apps/mobile/app/delete-account.tsx`, `apps/mobile/app/profile.tsx` (entry point), `apps/admin/app/(auth)/delete-account/`, `apps/admin/middleware.ts`

### 11. Cancel and restore a single program occurrence · done
Track A. Let Administration call off one Wednesday's service without deleting the recurring program or leaving a stale reminder.
**Done when:** A4-02: a single occurrence is cancelled with an optional reason, shows as cancelled, sends no reminder, with an option to notify members (N20). A4-03: a cancelled occurrence can be restored. F4-02: reminders never fire for a cancelled occurrence. M2-05/M4-03: a cancelled occurrence shows as cancelled wherever programs appear.
- [x] Design remaining work (spec): `/architect cancel and restore a program occurrence`
Spec: [0009](../specs/_root/0009-cancel-restore-program-occurrence/index.md)
- [x] Build it: `/develop cancel and restore a program occurrence`
  - [x] Schema and shared contract: the `programOccurrenceCancellations` table with both indexes, plus `PROGRAM_CANCELLATION_REASON_MAX_LENGTH` and `formatOccurrenceDate` in a new `packages/shared/src/constants/weeklyPrograms.ts` with its test, foundation for AC-1, supports AC-2
  - [x] Cancel and restore end to end, reminder already safe: the two mutations with their validation asymmetry and duplicate rejection, the shared lookup in a new `convex/lib/occurrences.ts`, the dispatch-time guard on `notifications.dispatch`, the Year Planner popup actions and chip treatment, the mobile Home cancelled badge, satisfies AC-1, AC-3, AC-5, AC-6, AC-7, AC-9, AC-10, AC-11, AC-12, AC-13
  - [x] Member notifications on both actions plus the 48 hour pre-tick, and the `spec/SRS.md` §4.5 amendment adding the restore notification, satisfies AC-2, completes AC-3
  - [x] Reason correction: `updateCancellationReason` and the edit affordance on an already cancelled row, satisfies AC-4
  - [x] Mobile programs list and detail: `nextOccurrence` and `cancelledUpcoming` on `listActivePrograms` over the 8 week horizon, the next-occurrence line and the cancelled dates section, satisfies AC-8
- [x] Verify it: verified by hand by the developer (UI and functions), not via `/check verify`
- [ ] Test it: SKIPPED by the developer's decision at close-out. `docs/specs/_root/0009-cancel-restore-program-occurrence/verify.md` holds the durable steps if you ever want to lock them: `/test cancel and restore a program occurrence`
- [ ] Document it: `/document cancel and restore a program occurrence`
SRS: A4-02, A4-03, F4-02, M2-05, M4-03 · code: `convex/weeklyPrograms.ts` (3 mutations), `convex/lib/occurrences.ts`, `convex/schema.ts`, `convex/notifications.ts` (dispatch guard), `convex/calendar.ts`, `convex/plannedActivities.ts`, `packages/shared/src/constants/weeklyPrograms.ts`, `apps/admin/app/(admin)/areas-of-service/admin/year-planner/`, `apps/mobile/app/{(tabs)/index,programs,program-detail}.tsx`

### 12. Mobile shell and Home slots · in-progress
Track B. Give the app its real tab bar and a Home screen built from real content instead of placeholders, so every later mobile feature has somewhere to slot in.
**Done when:** M1-01: Home, Radio, Give, Updates, Community on the tab bar, everything else in the top-bar menu. M1-02: every menu item works — nothing locked or dead. M2-01/M2-02: Home shows the current theme and the Team Leader's welcome, vision and core values, authored by Pastoral. M2-04: a "Live now" card opens Radio when live, hidden otherwise. M2-06/M2-07: Home shows upcoming events/activities and the visitor's own membership status (pending, sent back with reason, or become-a-member). M2-08: empty sections don't render.
- [x] Design remaining work (spec): `/architect mobile shell and Home slots`
Spec: [0035](../specs/_root/0035-mobile-shell-home/index.md)
- [x] Build it: `/develop mobile shell and Home slots`
  - [x] Shared tab and menu lists
  - [x] Five tabs with Community
  - [x] Top-bar menu
  - [x] Home Coming up
- [ ] Verify it: `/check verify mobile shell and Home slots` (needs a preview build; steps in the spec's verify.md)
- [x] Test it: `/test mobile shell and Home slots` (shared guard test `appShell.test.ts`; the mobile app has no unit test runner)
- [ ] Document it: `/document mobile shell and Home slots`
SRS: M1-01, M1-02, M1-03, M1-04, M2-01, M2-02, M2-03, M2-04, M2-05, M2-06, M2-07, M2-08, M8-01 · code: `packages/shared/src/constants/appShell.ts`, `apps/mobile/app/(tabs)/_layout.tsx`, `apps/mobile/app/(tabs)/index.tsx`, `apps/mobile/app/(tabs)/community.tsx`, `apps/mobile/components/navigation/` (`app-menu.tsx`, `top-bar.tsx`, `bottom-nav-bar.tsx`), `apps/mobile/components/directory/members-screen.tsx`

### 15. Updates "My groups", Events & Programs, add to calendar · in-progress
Track B. Give members one place to find their department/clan messages and every upcoming church happening, with a one-tap way to remember it.
**Done when:** M3-03: department and clan messages appear under "My groups" even after the notification is cleared, and disappear when deleted. M3-02: an announcement's category shows. M4-01/M4-02: upcoming events and the caller's activities show tagged, with date, times, location, description; cancelled items marked. M4-04: an event or activity can be added to the phone's calendar in one tap.
- [x] Design remaining work (spec): `/architect Updates, Events and Programs`
Spec: [0010](../specs/_root/0010-updates-events-programs/index.md)
- [ ] Build it: `/develop Updates, Events and Programs`
  - [x] Shared contract, schema and the category set: the `groupActivities` and `groupMessages` tables with their per-group indexes, the cancellation fields on `events`, the `clan` audience plus its `resolveAudience` case, the shared constants and category union, the portal category select with its server validation, and the `seedGroupSamples` sample seed, foundation for AC-1, AC-16, satisfies AC-11, AC-12, AC-14 — schema and functions pushed live to the dev deployment and the seed run there (7 activities, 6 messages, 1 cancelled event, 3 roster rows), guards and idempotency both confirmed by re-running. The category set was fixed at `general`/`event`/`program` from a dev audit, which is all three values any dev row holds; staging and production were not read, and an off-set value there still renders as a neutral chip rather than breaking. Also added a `memberProfiles.by_clanId_profileStatus` index the spec's sketch did not list, so the clan push audience filters verified members inside the index read rather than in memory. Nothing is pushed to staging or production
  - [ ] Native dependency up front: `expo-calendar` with its iOS and Android permission strings, then the manual preview APK build so every later milestone ships over the air, prerequisite for AC-9 — `expo-calendar` `~15.0.8` installed and its config plugin registered, with one shared permission string reused for `NSCalendarsUsageDescription`, `NSCalendarsFullAccessUsageDescription` (both via the plugin) and `NSCalendarsWriteOnlyAccessUsageDescription` (added by hand in `ios.infoPlist`, since the plugin does not write that iOS 17 key); Android `READ_CALENDAR`/`WRITE_CALENDAR` come from the plugin. Left open deliberately: the manual "Build (preview APK)" workflow has not been run, so nothing native has reached a device and add to calendar cannot be exercised yet. That run is the developer's to trigger
  - [x] My groups end to end: the membership helper, `listMyGroupMessages` over the 90 day window, the category chip and the grouped My groups section on the Updates tab, satisfies AC-1, AC-2, AC-3, AC-4, AC-15 — `convex/lib/groupMembership.ts` (deduped active rosters, clan only when the profile is verified), `convex/groups.ts` (`listMyGroupMessages` plus `getActivity`), and `components/my-groups-section.tsx`, which renders nothing at all rather than an empty section. Not yet exercised as a signed in member: `convex run` is unauthenticated, so the queries were only confirmed to return `null` there
  - [x] One upcoming list end to end: `listUpcomingForMember` merging events and eligible activities with server resolved tags and cancelled marking, the merged Events and Programs screen with its programs strip, and one shared detail screen for both kinds, satisfies AC-5, AC-6, AC-7, AC-8 — `convex/upcoming.ts`, the rebuilt `app/events.tsx` (merged tagged list, this week's programs strip, spec 0005's past events grid kept at the bottom) and the new `app/item-detail.tsx`, with `app/event-detail.tsx` reduced to a redirect. Also added `events.getEvent`, which the spec's API table assumed existed: both detail screens were finding their row inside a list query, so nothing outside the upcoming window could open at all
  - [x] Add to calendar and deep links: the one tap write with its device memory and refused permission path, plus the `activity` and `groupMessage` deep link types, satisfies AC-9, AC-10, AC-13 — `lib/add-to-calendar.ts` (permission, a writable calendar via `getCalendarsAsync` on Android and the default on iOS, Africa/Kampala times, the entry id written to AsyncStorage before the button reads as added) and the two new deep link cases. Code only: it needs the preview APK from the milestone above before it can run on a device
- [ ] Verify it: `/check verify Updates, Events and Programs`
- [ ] Test it: `/test Updates, Events and Programs`
- [ ] Document it: `/document Updates, Events and Programs`
SRS: M3-01, M3-02, M3-03, M3-04, M4-01, M4-02, M4-03, M4-04 · code: `convex/schema.ts`, `convex/groups.ts`, `convex/upcoming.ts`, `convex/lib/groupMembership.ts`, `convex/contentSeed.ts` (`seedGroupSamples`), `packages/shared/src/constants/groupContent.ts`, `packages/shared/src/enums/announcements.ts`, `apps/mobile/app/(tabs)/updates.tsx`, `apps/mobile/app/events.tsx`, `apps/mobile/app/item-detail.tsx`, `apps/mobile/components/my-groups-section.tsx`, `apps/mobile/lib/add-to-calendar.ts`

### 31. Platform analytics and cost register · in-progress
Track B. Give the System Admin one screen for platform health (people, activity, devices, engagement, notifications, errors) and one for what every paid service actually costs.
**Done when:** F3-17/A8-04: System Admin sees people/activity/device/engagement/notification/health numbers as specified in SRS §4.3.3. A8-05: a cost register (plan, cost, billing cycle, renewal date per service) with renewal reminders (F5-07). F1-11: "last active" is recorded on use, feeding active-user counts.
- [x] Design it (spec): `/architect platform analytics and cost register`
Spec: [0011](../specs/_root/0011-platform-analytics-cost-register/index.md)
- [x] Build it: `/develop platform analytics and cost register`
  - [x] The thinnest honest thread: the shared cost register contract with its tests, the Africa/Kampala day and month helpers, one additive schema change (`userActivity`, `userDevices`, `costServices`, `costRenewalNotices`, `platformMetrics`, `notifications.recipientCount`), the System Admin route group under `areas-of-service/admin/(system)/`, and the Analytics page showing the People section live, satisfies AC-4, AC-17, AC-20
  - [x] Activity and devices end to end: `recordActivity` with its per target 55 minute throttle, the mobile reporter and its device id, the portal reporter in the `(admin)` layout, the Activity and Devices sections, and the `performDeletion` extension, satisfies AC-1, AC-2, AC-3, AC-5, AC-19
  - [x] The remaining sections, gaps and all: `recipientCount` on dispatch, Engagement and Notifications over the calendar month, the nightly R2 storage job, Health, and every honest gap line, satisfies AC-6, AC-7, AC-8, AC-9, AC-10
  - [x] The cost register end to end: the five mutations with their validation and audit entries, the safe everywhere reference seed, the Costs page with per currency totals and the record renewal action, and the three `serviceKey` lookups feeding Devices, Notifications and Health, satisfies AC-11, AC-12, AC-13, AC-16, AC-18
  - [x] Renewal reminders: the daily threshold sweep with its idempotency key and scheduled dispatch to System Admins, the overdue treatment, and the notice cap, satisfies AC-14, AC-15
- [ ] Verify it: `/check verify platform analytics and cost register`
- [ ] Test it: `/test platform analytics and cost register`
- [ ] Document it: `/document platform analytics and cost register`
SRS: F3-17, F1-11, A8-04, A8-05 · code: `convex/schema.ts`, `convex/{activity,analytics,costs}.ts`, `convex/lib/costValidators.ts`, `convex/calendar.ts`, `convex/crons.ts`, `convex/notifications.ts` (`dispatch`), `convex/accountDeletion.ts` (`performDeletion`), `convex/seed.ts` (`costServices`), `convex/exchangeRates.ts`, `packages/shared/src/constants/costRegister.ts`, `apps/admin/lib/serviceLogos.ts`, `apps/admin/components/ui/ServiceLogo.tsx`, `apps/admin/app/(admin)/layout.tsx`, `apps/admin/components/ActivityReporter.tsx`, `apps/admin/app/(admin)/areas-of-service/admin/(system)/{analytics,costs}/`, `apps/mobile/{lib/device-id.ts,hooks/use-activity-reporter.ts,app/_layout.tsx}`

## Week 3

### 17. Shared department shell · in-progress · GA
Track A. Give every in-scope department the same working home (Dashboard, Roster, Activities, Messages, Settings) so each department then only has to add what's genuinely its own.
**Done when:** S1-01: picking a department from the hub lands on its Dashboard (F3-01). S1-03: a portal user only sees pages/buttons their role allows, enforced on the server. S3-05/S3-06/S3-07/S3-09/S3-10: an HOD confirms or declines claims, adds a verified member, removes a roster member, appoints/removes a delegate — all logged and notified. S4-01/S4-02: an HOD or delegate creates, edits and cancels a department activity with verified members notified and reminded (F4-17). S5-01/S5-04: department messages and HOD-to-HOD notices (F4-20). S1-04: every page works on a phone browser.
- [x] Design remaining work (spec): `/architect shared department shell`
Spec: [0012](../specs/_root/0012-shared-department-shell/index.md)
- [x] Build it: `/develop shared department shell`
  - [x] Foundation and the claim contract: the additive schema (pending_claim/declined, hodNotices, activityLogs.departmentId, the activity reminder field), the shared contract in `packages/shared`, and the five existing writers and reads taught about pending rows before any claim can exist, satisfies AC-14, AC-15, AC-21, AC-37, AC-39
  - [x] The shell and its permission matrix: the `[slug]` host with server side slug resolution, `getShellContext` and its `can` object, and the server side assertion helper every shell mutation calls, satisfies AC-1, AC-2, AC-4, AC-5, AC-18
  - [x] Roster and claims end to end: the two list roster read with its sorts and labels, the sharing bypassed profile, confirm and decline with their notifications, and the existing roster management surfaced, satisfies AC-10, AC-11, AC-12, AC-13, AC-16, AC-17, AC-19, AC-20
  - [x] Activities, messages and HOD notices: activity create, edit and cancel with church local time, the day before reminder and its guards, the calendar and planner query, department messages with their soft delete split, and the new HOD notice, satisfies AC-22 through AC-32
  - [x] Dashboard, settings, phone layout and the Media rewire: the six dashboard cards and the per department feed, the description editor and Settings, the tables to cards pass, and pointing Media at the shared pages, satisfies AC-3, AC-6, AC-8, AC-9, AC-33, AC-34, AC-35, AC-36, AC-38
- [ ] Verify it: `/check verify shared department shell`
- [ ] Test it: `/test shared department shell`
- [ ] Review it (fresh model): `/check review shared department shell`
- [ ] Document it: `/document shared department shell`
SRS: S1-01, S1-02, S1-03, S1-04, S2-01, S2-02, S2-03, S2-04, S3-01, S3-02, S3-03, S3-04, S3-05, S3-06, S3-07, S3-08, S3-09, S3-10, S4-01, S4-02, S4-03, S4-04, S5-01, S5-02, S5-03, S5-04, S5-05, S6-01, S6-02, F4-08, F4-14, F4-15, F4-16, F4-17, F4-18, F4-20 · code: `convex/schema.ts`, `convex/{departmentShell,departmentActivities,hodNotices}.ts`, `convex/lib/{authz,departmentMembership}.ts`, `convex/{departmentMemberships,groups,memberProfiles,roles,notifications,accountDeletion}.ts`, `packages/shared/src/{enums/departments.ts,constants/departmentShell.ts}`, `apps/admin/components/department/`, `apps/admin/components/{account/AccountPanel.tsx,ui/ResponsiveTable.tsx}`, `apps/admin/lib/{churchTime,departmentIcons,departmentRoutes}.ts`, `apps/admin/app/(admin)/areas-of-service/{[slug],media}/`

### 10. Notification targeting: appointment audiences, revocation notice, first-publish only, deep links to ended items · in-progress · GA
Track A. Make sure a notification reaches only the people it actually concerns, and that tapping one never dead-ends on "not found".
**Done when:** F4-03: a new HOD/delegate/elder and the people they now lead are told — never all users. F4-04/F3-10: a person whose role is removed is told privately. F4-05: Administration is alerted on profile submission/resubmission and mentorship-confirmation requests. F4-06: profile verified/sent-back notices go push, in-app and email, with the reason on send-back. F4-12: tapping a notice about a started event or expired announcement still opens it, marked ended (today shows "not found"). F4-13: profile notices open My Profile; appointment notices explain the role. F4-01: an announcement notifies only on its first publish.
- [x] Design remaining work (spec): `/architect notification targeting`
Spec: [0013](../specs/_root/0013-notification-targeting/index.md)
- [x] Build it: `/develop notification targeting`
  - [x] Private appointment notice and the role screen: the shared `NotificationKind`, `ROLE_COPY` and `PORTAL_WORK_COPY` contract, the additive `kind` and `firstPublishedAt` fields, N13 to the appointee only, `getRoleNotice` and `/role-notice`, then the frozen N14 group notice with its member view, the re-appoint no-op and the empty audience skip, satisfies AC-1, AC-2, AC-4, AC-14, AC-15, AC-17, AC-18
  - [x] Every ended role told once: `endRoleAssignment` on all six revocation writes (account deletion suppressed), the combined roster removal notice, the duplicate in `removeDelegate` removed, satisfies AC-5, AC-6, AC-7
  - [x] Reviewer and claim alerts: Administration reviewers with the System Admin fallback, the HOD claim alert at verification, the already verified guard, and `/portal-work`, satisfies AC-8, AC-9, AC-10, AC-16
  - [x] Announcements push once and open after they end, plus ended events and activities: the first publish gate, `getAnnouncement`, the ended banner and markers, and the backfill and retarget migration, satisfies AC-3, AC-11, AC-12, AC-13
- [ ] Verify it: `/check verify notification targeting`
- [ ] Test it: `/test notification targeting`
- [ ] Review it (fresh model): `/check review notification targeting`
- [ ] Document it: `/document notification targeting`
SRS: F4-01, F4-03, F4-04, F4-05, F4-06, F4-07, F4-12, F4-13, F3-10, M3-04 · code: `convex/notifications.ts`, `convex/lib/reminders.ts`, `convex/lib/roleNotices.ts`, `convex/lib/reviewerNotices.ts`, `convex/roles.ts`, `convex/departmentMemberships.ts`, `convex/memberProfiles.ts`, `convex/announcements.ts`, `convex/accountDeletion.ts`, `apps/mobile/app/{role-notice,portal-work,announcement-detail,item-detail}.tsx`

### 9. Profile lifecycle core: pending edits, send-back, edit after verification, clan "I don't know", name and photo sync, spouse search fix, mentorship bug · in-progress · GA
Track A. Close the biggest gaps in the one path from visitor to member: editable pending submissions, an honest send-back flow, full post-verification editing, and two known bugs (mentorship always showing "Completed", spouse search leaking email).
**Done when:** F2-03: a pending visitor edits their submission while it waits; reviewers always see the latest version. F2-05/A2-02: Administration sends a profile back with a written reason; the person is notified and can edit and resubmit (marked "Resubmitted", A2-03). F2-06: a verified member edits all their profile details, saved immediately and logged. F2-07: adding an Area of Service creates a pending claim; removing is blocked while HOD/delegate there; max three active. F2-11: mentorship status shows the real value, not a hardcoded "Completed" (bug). F2-12: spouse search results show name and photo of verified members only, never email (privacy fix). F2-16: a member with no clan sees "Your clan will be assigned by the Hospitality team". F1-07: name and photo are one source of truth everywhere.
- [x] Design remaining work (spec): `/architect profile lifecycle core`
Spec: [0014](../specs/_root/0014-profile-lifecycle-core/index.md)
- [x] Build it: `/develop profile lifecycle core`
  - [x] Absorb the widening first: the three-value `profileStatus` and its send-back fields, the two hardcoded two-value union types, the "Pending" buckets and the two Administration counts, and the five mobile gating files (`use-my-account.ts`, `profile-completion/index.tsx`, `profile.tsx`, `member-gate.tsx`, `profile-completion-banner.tsx`), satisfies AC-1, AC-31
  - [x] Send back and resubmit end to end: the shared error codes, reason caps and copy; `sendProfileBack` with its authority gate, stale guard and N06 wired to the dormant email action; `resubmitProfile` with its id-based reconcile and the N04 re-alert; the portal send-back dialog; the mobile sent-back screen and the wizard reopened pre-filled, satisfies AC-2 to AC-7, AC-9, AC-10, AC-11, AC-32, AC-33, AC-34
  - [x] Everything a member owns: the sent-back list, the children and leadership row mutations, the mentorship gate both ways, the `directorySharing` field and toggle, the resolved-photo sweep across eleven clients, the R2 cleanup for replaced files, portal Settings on the one mutation, and the name backfill, satisfies AC-8, AC-12 to AC-18
  - [x] Areas of Service and clan self service: add, withdraw and leave via the factored removal helper, `changeMyClan` as the only `clanId` writer with both elders told, and the clan copy, satisfies AC-19 to AC-24
  - [x] Copy sweep, the two bugs, and the tests: four reviewer names onto the shared constant, the mentorship map, the rewritten spouse search, the Convex tests, and the F2-10 live-app proof, satisfies AC-25 to AC-30
- [ ] Verify it: `/check verify profile lifecycle core`
- [ ] Test it: `/test profile lifecycle core`
- [ ] Review it (fresh model): `/check review profile lifecycle core`
- [ ] Document it: `/document profile lifecycle core`
SRS: F2-01, F2-02, F2-03, F2-04, F2-05, F2-06, F2-07, F2-08, F2-09, F2-10, F2-11, F2-12, F2-13, F2-16, F1-07, A2-02, A2-03, A2-05 · code: `convex/{memberProfiles,profile,users,children,leadershipProgress,uploads,admin,analytics,schema}.ts`, `convex/lib/{identity,media,mediaCleanup}.ts`, `packages/shared/src/constants/profileLifecycle.ts`, `apps/admin/app/(admin)/areas-of-service/admin/verification/**`, `apps/mobile/app/profile-completion/**`

### 25. Library: catalogue, free content, stock · in-progress
Track B. Let members browse and search what the Library carries (books, flash disks, merchandise, free content) and let the Library team keep the catalogue and stock counts current.
**Done when:** L1-01/L1-04: Library adds, edits, hides and removes an item (title, category, author, cover, type, price, availability). L1-05/L1-06: a user browses and searches the catalogue; paid items say "Available at the Library desk" with one-tap WhatsApp/call. L2-01/L2-02: free PDFs/audio upload and play in-app. L3-01/L3-03: starting quantity, stock movements logged, and an alert at 10 or fewer. L3-04: an out-of-stock item says so.
- [x] Design it (spec): `/architect Library`
Spec: [0015](../specs/_root/0015-library-catalogue-free-content-stock/index.md)
- [ ] Build it: `/develop Library`
  - [x] Shared contracts and the schema: the `library.ts` constants module (unions, caps, threshold, error codes, file limits, feed actions, the shared E.164 regex, `formatUgx`), then the three tables and `departments.contactPhone` in one migration, satisfies AC-6, AC-22, AC-23, AC-29, AC-31 — schema pushed and verified live on dev (`convex data` lists `libraryCategories`, `libraryItems`, `libraryStockMovements`); `formatUgx` has a parity test against `formatCostAmount(amount, "UGX")`
  - [x] The authority thread: the `roster` shell role, the `manageLibrary` capability on an optional department name argument, the `canEnterDepartment` fix, the Dashboard's role gating and its new extras slot, and the three gated `[slug]` pages, satisfies AC-1 to AC-5, AC-32 — `getDashboard` and `listDepartmentFeed` were also narrowed to `viewRoster`, since hiding the cards without closing the queries would still have handed a roster member the department's claim numbers through the API
  - [x] The catalogue end to end: create, edit, hide and remove with the R2 cleanup, categories, the contact number on Settings, and the mobile Library screen with its search, filters, detail screen, price, desk line, contact buttons and "Out of stock" label, satisfies AC-6 to AC-17, AC-29, AC-30
  - [ ] Free content: the upload with its server side size and type check, the Free content page, `expo-audio` plus a fresh preview APK, the PDF browser sheet and the in app audio player, satisfies AC-18 to AC-21 — all code landed (`getMetadata` size and type check on both file and cover, the Free content page, `expo-audio` `~1.1.1` installed and its config plugin registered, the PDF browser sheet, the in app player with its buffering and failure states, pause on blur and release on unmount). Left open deliberately for the same reason feature 15's native box is: the manual "Build (preview APK)" workflow has not been run, so nothing native has reached a device and audio playback cannot be exercised yet. That run is the developer's to trigger
    - **Open question for that APK run:** whether AC-20's browser sheet actually RENDERS a PDF on Android, or hands it to the download manager (a Chrome Custom Tab historically does the latter, which would also defeat AC-21's no-download rule). Untested, and Android is nearly the whole congregation. The engineer chose to test on a device before adding a native renderer rather than add one speculatively — three verify steps are waiting in spec 0015's `verify.md` under *The Android PDF question*. If it downloads, a real in-app renderer is an `/architect` decision and a second native build
  - [x] Page one covers and PDF preview (extension, spec [0016](../specs/_root/0016-library-pdf-preview-and-page-one-covers/index.md), ratified): a freshly attached PDF offers its first three pages as thumbnails so the book's own cover can be adopted in one tap, since many of the Library's PDFs already carry the cover as an early page. `pdfjs-dist` in `apps/admin` only, client side, no native dependency, no new Convex function. The offer reads the local file before upload, so it needs no R2 GET CORS rule in any environment. Spec 0016's build tasks 1 to 6 landed, satisfies AC-1 to AC-17, AC-19: `pdfFirstPage.ts` became `pdfCoverPages.ts` (three pages, real page numbers, a page that fails skipped rather than abandoning the set), one shared parse options object with script evaluation disabled, and `apps/admin/scripts/pdfjs-assets.mjs`, which stages the worker, character maps and standard fonts into `public/pdfjs` and refuses the build when `pdfjs-dist` is unpinned or installed twice (proven by simulating a nested 4.x copy). The worker moved from a shared `workerPort` to `workerSrc`, which is what makes the double mount safe: from a path pdf.js spawns one worker per parse, so no task can destroy the live mount's worker. Choosing and adopting are two taps, per AC-1's thumbnails-beside-an-action, so a mis-tap writes no orphan. The row level Preview action is on both tables for a PDF that still has a `fileKey`
    - Task 6 answered rather than built: the inline content disposition cannot be asked for here, so AC-17's second branch applies. `@convex-dev/r2`'s `getUrl` takes an expiry and nothing else, and a SigV4 URL signs its own query string, so `response-content-disposition` cannot be appended to a signed URL without voiding the signature. Carrying it would mean this project signing R2 URLs itself, a second credential path through the one storage gateway, to improve only the case of a browser configured to download every PDF. Instead of only apologising for that setting, the preview hands over the same URL as a top level document through a "New tab" action, where the browser's own viewer is at its most capable. The reasoning is recorded in `LibraryPdfPreview.tsx` so nobody re-opens it from scratch
    - The item form was restructured while this landed, because the cover offer is the tallest thing in it and spec 0015's single column at `max-w-xl` could not hold it: the form now follows `EventDialog`'s `grid-rows-[auto_1fr_auto]` at `max-w-4xl`, pinning the title, the tabs and the actions so only one panel scrolls. Two tabs, *Details* and *File and cover* (*Cover image* on a physical item), with the short fields in two columns and the prose fields at full width. The file and the cover share a tab deliberately, since the page offer is raised by attaching a PDF and writes into the cover field. A refusal switches to the tab holding the field it names, which is what stops a message pointing at something off screen. Fields, validation and mutations are unchanged. The Categories dialog got the same treatment. Both now use the `subtle-scrollbar` utility, which already existed in `globals.css` and was being used in exactly one place; at the developer's call it was also swept across the other 24 scroll containers in the portal (14 files, one class each, no behaviour change), so a dialog that does overflow shows the slim tonal bar rather than the chunky OS one. `components/shadcn/sidebar.tsx` was left alone deliberately: it is a regenerable shadcn primitive and part of the nav chrome rather than a dialog
    - The preview is a full height sheet from the right (`components/shadcn/sheet`, the pattern `RosterMemberSheet` already set), not the centred dialog the first version used. A PDF viewer fits a portrait page to the shorter axis, so the dialog's 70vh was spending a third of the window on margins and delivering a page too small to read. The sheet takes the full window height, runs to 1024 pixels wide, drops its own padding so the frame gets every pixel, and separates its header by a tonal step rather than a rule (No Line Rule). A dedicated route was considered and declined: a page is new gated surface in the three layer authorization model with its own navigation entry, which is a lot of structure to look at a file with, and the New tab action covers the full screen case for nothing
    - Task 7 is deferred to verify, not built: its two proofs need a live bucket and a signed in operator (strip the dev bucket's GET origin rules and confirm the cover offer still works, AC-18; replace a generated cover and confirm the cleanup fires, AC-10). Both are waiting in spec 0016's `verify.md`
  - [x] Stock, the alert and the dashboard: the starting quantity as a first movement, `recordStockMovement` with its guards, the Stock page, the N43 crossing latch with its deduplicated recipients, and the four Library cards, satisfies AC-22 to AC-28, AC-32 — N43's recipient set is read department-scoped rather than through `resolveRoleAudience`, which carries no department and would have told all thirteen HODs; delivered as a `users` audience so nobody holding both a roster row and an appointment is told twice
- [ ] Verify it: `/check verify Library`
- [ ] Test it: `/test Library`
- [ ] Document it: `/document Library`
SRS: L1-01, L1-02, L1-03, L1-04, L1-05, L1-06, L2-01, L2-02, L3-01, L3-02, L3-03, L3-04, M10-01, F3-19, N43 · code in `convex/{library,schema,notifications,departmentShell,departmentMemberships}.ts`, `convex/lib/{authz,libraryValidators}.ts`, `convex/library.test.ts`, `packages/shared/src/constants/{library,notifications}.ts`, `apps/admin/components/library/` (incl. `pdfCoverPages.ts`, `LibraryPdfPreview.tsx`), `apps/admin/scripts/pdfjs-assets.mjs`, `apps/admin/app/(admin)/areas-of-service/[slug]/{catalogue,free-content,stock}/`, `apps/admin/lib/departmentRoutes.ts`, `apps/mobile/app/{library,library-item}.tsx`

### 26. Real Estate: Tower of Faith and spaces to let · in-progress
Track B. Build the Tower of Faith on both ends and move facility permission from Administration to Real Estate. Note that despite "move", there is nothing user facing to move: the `facilities` table and four Convex functions exist but no screen in either app reads them, and the mobile More panel's `tower` entry does nothing when tapped. Spec 0018 records this; the permission change is one task, not the feature.
**Done when:** RE1-02: adding a facility to a floor moves onto the existing facilities table, permission moving from Administration to Real Estate. RE1-03: opening hours per weekday drive "Open now"/"Closed". RE1-05: an incomplete facility (no contact yet) stays hidden from the app. RE2-01/RE2-04: Real Estate lists, marks (available/reserved/let) and edits spaces to let; a let space leaves the app; a user browses and contacts Real Estate in one tap.
- [x] Design it (spec): `/architect Real Estate`
Spec: [0018](../specs/_root/0018-real-estate-tower-and-spaces-to-let/index.md)
- [ ] Build it: `/develop Real Estate`
  - [x] Shared contracts, the schema and the authority thread: `packages/shared/src/constants/realEstate.ts` with the caps, error codes, photo allowlist and the `isFacilityOpenNow` helper, then one schema push adding `realEstateFloors` and `realEstateSpaces` plus the optional `facilities` fields, the `realEstateMigration.ts` backfill, then `manageRealEstate` scoped to Real Estate with the two gated `[slug]` pages and `createFacility`/`updateFacility` repointed off `canManageChurchAdmin`, satisfies AC-1 to AC-3, AC-24, AC-25, AC-29 — code all written and green (shared constants plus 75 unit tests, `convex/schema.ts`, `realEstateMigration.ts`, `manageRealEstate`, both gated pages, both mutations repointed); done: schema and all 28 functions live on dev, and the backfill verified on live data (`photosBackfilled: 3`, idempotent on re-run, `imageUrl` retained, 0 loose phones). `/check verify` first found it copying 0 of 3 because it filtered the copy through `toR2Key`; that and a matching gap on the delete path are fixed, with 11 end to end migration tests added so neither can regress
  - [x] Floors and the Tower page: the six floor functions with the name uniqueness check, the absorbing reorder and the in use refusal, and the page's floor groups including "Not yet placed" and the four reason labels, satisfies AC-5 to AC-7, AC-27
  - [x] One facility end to end (the tracer bullet): the shared `ImageGalleryUpload`, the facility form with the weekday hours editor and the responsible person toggle, the grown mutations with their photo `getMetadata` checks and R2 cleanup, and the mobile Tower screen's Facilities tab plus detail with "Open now" and the contact buttons, satisfies AC-8 to AC-14, AC-17 to AC-19, AC-22, AC-23
  - [x] Spaces to let end to end: the five space functions, the Spaces page, and the mobile tab plus detail with the per field contact fallback, satisfies AC-15, AC-16, AC-20, AC-21
  - [ ] The dashboard cards, the seed and the tests: the three extras cards, `FACILITY_DRAFT_NAMES` rewritten to SRS 4.14.3's seven names, and the Convex suite covering the authority matrix, the floor refusals, the hours validation and the visibility gate, satisfies AC-4, AC-26, AC-28 — seed (AC-26) and the Convex suite (AC-28, 30 new tests) landed, and `realEstate.getDashboardCards` is built and green; the three CARDS are blocked because AC-4 targets the shared Dashboard `extras` slot, which spec 0017 deliberately removed (`apps/admin/components/department/DepartmentDashboard.tsx:33`). Needs `/architect Real Estate: where the three dashboard cards live now that the extras slot is gone`
- [ ] Verify it: `/check verify Real Estate`
- [ ] Test it: `/test Real Estate`
SRS: RE1-01, RE1-02, RE1-03, RE1-04, RE1-05, RE1-06, RE2-01, RE2-02, RE2-03, RE2-04, M7-01, M7-02, M7-03 · code in `packages/shared/src/constants/realEstate.ts`, `convex/{realEstate,facilities,realEstateMigration,schema,seed,churchAdminSeed}.ts`, `convex/lib/{authz,realEstateShared}.ts`, `convex/realEstate.test.ts`, `apps/admin/components/realEstate/`, `apps/admin/components/ui/ImageGalleryUpload.tsx`, `apps/admin/app/(admin)/areas-of-service/[slug]/{tower,spaces}/`, `apps/mobile/app/{tower,facility-detail,space-detail}.tsx`, `apps/mobile/hooks/use-building-clock.ts`, `apps/mobile/components/ui/open-pill.tsx`

## Week 4

### 20. Radio core: schedule, player, status, listening records, follow, recordings · in-progress
Track A. Replace the static Radio tab with a real live stream, schedule and listening tracker, and give Media the tools to run broadcasts and recordings — the foundation the clan portal's Super T and Radio Insights both depend on.
**Done when:** R1-01: the live stream plays, replacing the static screen and fake listener count/chat. R1-02: playback continues on lock screen/background. R1-04: Live/Off air/Interrupted status, automatic with Media's manual override winning (R2-05). R1-08: listening time is recorded per user per broadcast while actually listening. R2-01: Media maintains the seeded broadcast schedule (Morning Glory, Super T, Midweek Service, etc.). RC1-01: Super T is never recorded. R1-09: an anonymous prayer request or named testimony reaches the Radio inbox.
- [x] Design remaining work (spec): `/architect Radio core`
Spec: [0019](../specs/_root/0019-radio-core/index.md)
Also: assumed decision (spec [0020](../specs/_root/0020-radio-players-everywhere/index.md)), the portal player, the in app mini player and the lock screen card, owing ratification
- [x] Build it: `/develop Radio core`
  - [x] The source of truth, the contracts and the foundation: the three SRS amendments this feature owes (N34's trigger, F3-19's Media wording, PS2-04 and PS2-06 handed to feature 19), the shared validators, caps, upload limits and eight seeded program definitions, then the seven table schema and the new `manageRadio` capability with Media leaving the leaders only list, satisfies AC-10, AC-19, AC-23, AC-28, AC-30, AC-32, AC-33, AC-38
  - [x] The thin thread and the schedule: the stream probe with its minute cron and two faster scheduled probes, the status derivation including the stale probe and interrupted rules, the display only override, the mobile player with background audio and lock screen controls, the auto broadcast opener, then the programs, the nightly materialisation, broadcasts by hand, adjust, cancel and the member schedule, satisfies AC-1 to AC-8, AC-17 to AC-23, AC-39
  - [x] Listening and the follow push: the beat with server resolved broadcasts and capped credits, the sweep, the device cap, the city counter written on close, the portal's city route, both listener figures, the follow toggles and the Followed radio programs screen, and N33 once per broadcast inside the probe's own transaction, satisfies AC-9 to AC-16
  - [x] Recordings and the Radio inbox: the resumable multipart upload with its prefix, size and type checks, explicit replacement, removal with storage cleanup, the Super T refusal, the mobile recordings list, then the on air only send forms, the grouped inbox read serving Media and Pastoral, mark prayed for and the hourly digest, satisfies AC-24 to AC-31, AC-38
  - [x] The surfaces and the suite: the Media dashboard replacing the redirect, Home's Live now card, the deletion sweep over follows and inbox items, every empty and error state, and the Convex tests over the authority matrix, the status table, the materialisation rules, the refusals, the beat arithmetic and the sender privacy rule, satisfies AC-34 to AC-37 and the refusal and privacy rules throughout
- [ ] Verify it: `/check verify Radio core`
- [ ] Test it: `/test Radio core`
SRS: R1-01, R1-02, R1-03, R1-04, R1-05, R1-06, R1-07, R1-08, R2-01, R2-02, R2-03, R2-04, R2-05, R2-06, RC1-01, RC1-02, RC1-03, RC1-04, M2-04, NF-09, PS2-03 · amends SRS §5 (N34), F3-19 and §4.12.4 (PS2-04, PS2-06) · code in `convex/radio*.ts`, `convex/recordings.ts`, `apps/admin/components/radio/`, `apps/mobile/components/radio/`, `apps/mobile/lib/radio-player.tsx`

### 18. Administration core: dashboard fix, directory contacts, departments and clans pages, events with times, audiences and cancel, year planner delete · in-progress
Track A. Fix what Administration's dashboard gets wrong today and finish the pages every other department's shell also needs: real audiences on events, single-occurrence program control, and a clans page.
**Done when:** A1-03: the dashboard's recent-activity card stops erroring for non-System Admins (bug — today it uses a System Admin-only query). A3-01: the members directory shows contact details (age stays out of the table). A3-05: a clans page lists all 12 with elders, appoint/replace (F3-16). A5-02: an event's audience is whole church, everyone serving anywhere, or selected departments — only that audience is notified. A5-04: an event can be cancelled, staying visible marked "Cancelled". A6-02: publishing an announcement notifies only the first time. A7-03: a planned activity can be deleted, with confirmation and logging.
- [x] Design remaining work (spec): `/architect Administration core`
- [ ] Build it: `/develop Administration core`
  - [ ] Event audiences end to end: shared contracts, the optional `events.audience` field, member read filtering, push fan out, the portal picker, then the backfill and the required field, satisfies AC-11, AC-12, AC-13
  - [x] Event edits, reminders and cancel: the relevant change rule with N16 for newcomers and N17, `deliverEventReminder`, final cancel with its refusals, the shell Activities page widening, satisfies AC-14 to AC-19
  - [x] Dashboard and directory: `listChurchActivity` fixing the recent activity card, the This week card, phone, email and mentorship in the directory and CSV, satisfies AC-1, AC-2, AC-3
  - [x] Departments and clans: sidebar entries, the Departments page with HOD and no leader flags, the Clans page, the Administration HOD appointing and removing elders from their own clan, satisfies AC-4 to AC-10
  - [x] Year planner and the suite: delete planned activities with a logged snapshot, department and clan activities shown read only, the Convex tests, satisfies AC-20, AC-21, AC-22
- [ ] Verify it: `/check verify Administration core`
- [ ] Test it: `/test Administration core`
Spec: [0021](../specs/_root/0021-administration-core/index.md)
SRS: A1-01, A1-02, A1-03, A1-04, A2-01, A2-02, A2-03, A2-04, A2-05, A3-01, A3-02, A3-03, A3-04, A3-05, A3-06, A4-01, A4-02, A4-03, A5-01, A5-02, A5-03, A5-04, A5-05, A6-01, A6-02, A6-03, A7-01, A7-02, A7-03, F3-16, F4-15 · code: `apps/admin/app/(admin)/admin/` (dashboard, verification, weekly-program, events, announcements, year-planner all exist)

### 13. Member directory with sharing · in-progress · GA
Track B. Replace the placeholder member list with a real, privacy-respecting directory: private by default, and only sharers see other sharers' details.
**Done when:** M5-01/M5-02: real verified-member data replaces the placeholder list; search by name/occupation, filter by Area of Service/clan. M5-03: a sharing member opens another sharer's card and contacts them in one tap, only the fields the SRS's field-visibility table allows. M5-04: a private member sees a note that sharing unlocks others' details, with a one-tap toggle. NF-02: sharing is off by default and enforced on the server.
- [x] Design remaining work (spec): `/architect member directory with sharing`
Spec: [0022](../specs/_root/0022-member-directory-sharing/index.md)
- [x] Build it: `/develop member directory with sharing`
  - [x] Shared contract and the thin thread: `directory.ts` in `packages/shared` (phone normalizer, search matcher, copy, error codes) with tests, the server gate in `convex/lib/directory.ts`, `directory.list`, and `members.tsx` on real rows with name search, the pinned "You" row and the contact mark, satisfies AC-1 to AC-4, AC-7, AC-8, AC-10
  - [x] The card: `directory.getCard` and `member-detail.tsx` with Call, WhatsApp and Email, the private note and the not found state, satisfies AC-9, AC-10, AC-11, AC-14
  - [x] Share to see unlock: the consent sheet, the list banner and card note, and the own card switch, live through reactivity, satisfies AC-12, AC-13, AC-16
  - [x] Filters, states and the suite: Area of Service and clan chips, occupation matching between sharers, the loading, empty and error states, and `convex/directory.test.ts`, satisfies AC-5, AC-6, AC-15, AC-17
- [ ] Verify it: `/check verify member directory with sharing`
- [ ] Test it: `/test member directory with sharing`
- [ ] Review it (fresh model): `/check review member directory with sharing`
- [ ] Document it: `/document member directory with sharing`
SRS: M5-01, M5-02, M5-03, M5-04, M5-05, F2-13, NF-02 · code: `apps/mobile/app/members.tsx` (visitor-invite state already Built — M5-05), `apps/mobile/app/member-detail.tsx` (new), `convex/directory.ts` (new), `convex/lib/directory.ts` (new), `packages/shared/src/constants/directory.ts` (new), `apps/mobile/components/directory/` (new: consent sheet, sheet, row, avatar), `convex/directory.test.ts` (new)

### 14. My Profile and settings · in-progress
Track B. Give every user one screen to see and change everything about themselves — profile, sharing, notifications, account.
**Done when:** M6-01: My Profile shows the real mentorship status (F2-11). M6-02: editing details/photo (F2-03, F2-06 to F2-08); a change to mentorship "Completed" shows "Awaiting confirmation" (F2-14). M6-03: departments, pending claims, clan (or "to be assigned"), and roles are visible; role holders get a pointer to the web portal. M6-04: directory sharing toggles on/off. M6-05: notification categories and followed radio programs are chosen here (F4-19, R1-07). M6-06: change password, sign out, delete account. M6-07: Help & Support reaches Andrew (F5-11).
- [x] Design remaining work (spec): `/architect My Profile and settings`
Spec: [0023](../specs/_root/0023-my-profile-settings/index.md)
- [x] Build it: `/develop My Profile and settings`
  - [x] Thin thread: the Settings shell, `getMyChurchLife`, the roles list and the portal pointer end to end, satisfies AC-1, AC-4, AC-5, AC-6, AC-17, AC-26, AC-27
  - [x] Move sharing, notifications, sign out and delete account into Settings; read only areas for pending visitors, satisfies AC-3, AC-4, AC-18, AC-19, AC-20, AC-25
  - [x] The edit screen: `profileEditSchema`, the snapshot diff, sections, photo, row sheets, mentorship lock, leave guard, errors, sent back takeover, satisfies AC-2, AC-7 to AC-16, AC-25, AC-27
  - [x] Change password and Help & Support, satisfies AC-21 to AC-25, AC-27
- [ ] Verify it: `/check verify My Profile and settings`
- [ ] Test it: `/test My Profile and settings`
- [ ] Document it: `/document My Profile and settings`
SRS: M6-01, M6-02, M6-03, M6-04, M6-05, M6-06, M6-07, F5-11 · code: `apps/mobile/app/profile.tsx`, `apps/mobile/app/edit-profile.tsx`, `apps/mobile/app/settings/{_layout,index,notifications,change-password,help}.tsx`, `apps/mobile/app/_layout.tsx` (routes, `NO_MINI_PLAYER_ROUTES`), `apps/mobile/components/settings/settings-ui.tsx`, `apps/mobile/components/profile/{portal-pointer-card,edit-row-sheets}.tsx`, `apps/mobile/components/my-areas-of-service.tsx` (`readOnly`), `apps/mobile/components/ui/image-upload-field.tsx` (`onBusyChange`), `apps/mobile/lib/flash-message.ts`, `convex/profile.ts` (`getMyChurchLife`), `convex/profileChurchLife.test.ts`, `packages/shared/src/constants/settings.ts` (plus its test), `packages/shared/src/schemas/{profile,profileEdit}.ts` (plus `profileEdit.test.ts`)

### 24. Hospitality core: visitors, follow-ups, regulars, clan placement, reports · in-progress · GA
Track B. Give Hospitality one place to record every visitor (app or walk-in), follow up with first-timers, spot regulars heading toward membership, and place unassigned members into a clan.
**Done when:** H1-01: a walk-in is added with name, phone, gender, age group, visit date, invited-by, notes; a phone number requires the consent tick. H1-03: walk-in and app visitors appear in one list, first-timers and regulars flagged (3+ visits in a calendar month). H2-02/H2-03: one-tap call/WhatsApp/SMS from a template; outcome recorded (reached, no answer, wrong number, asked-not-to-be-contacted — which withdraws consent). H5-01: the profile wizard offers a clan or "I don't know my clan". H5-02/H5-04: Hospitality sees unassigned verified members oldest-first, clan sizes, and assigns — member and elder notified, logged.
- [x] Design remaining work (spec): `/architect Hospitality core`
Spec: [0024](../specs/_root/0024-hospitality-core/index.md)
- [x] Build it: `/develop Hospitality core`
  - [x] Thin thread and shared contract: schema, `manageHospitality`, add a walk in and see them listed, satisfies AC-1 to AC-6, AC-22, AC-39
  - [x] Visitors end to end: app visitor rows (sign up, backfill, verification, deletion), visits, regulars, search and filters, the visitor record, consent and removal, satisfies AC-7 to AC-14, AC-23 to AC-26, AC-31
  - [x] Follow ups and contact: one tap buttons and templates, outcomes, assignment (N36), in app message (N41), satisfies AC-15 to AC-21
  - [x] Join, toward membership and clan placement (N37), satisfies AC-27 to AC-30, AC-32 to AC-34
  - [x] Dashboard extras, reports and print to PDF, phone layout pass and tests, satisfies AC-35 to AC-39
- [ ] Verify it: `/check verify Hospitality core`
- [ ] Test it: `/test Hospitality core`
- [ ] Review it (fresh model): `/check review Hospitality core`
- [ ] Document it: `/document Hospitality core`
SRS: H1-01, H1-02, H1-03, H1-04, H1-05, H1-06, H1-07, H1-08, H2-01, H2-02, H2-03, H2-04, H2-05, H4-01, H4-02, H4-03, H5-01, H5-02, H5-03, H5-04, H6-01, H6-02 · code: `convex/hospitality.ts`, `convex/lib/hospitality.ts`, `convex/lib/visitorAccount.ts`, `convex/hospitalityMigration.ts`, `packages/shared/src/constants/hospitality.ts`, `apps/admin/components/hospitality/`, `apps/mobile/app/profile-completion/clan.tsx` (the "I don't know my clan" wizard step already exists)

### 34. Hospitality dashboard and grouped sidebar · in-progress
Track B. Give the Hospitality team a Dashboard about visitors instead of roster upkeep: what to act on today first (follow ups waiting, unassigned or overdue), then the trends that guide decisions (attendance, the journey toward membership, contact outcomes, team load, who is visiting, clan balance). Group Hospitality's sidebar by purpose, with count badges for the work waiting. From spec 0025, which came out of feature 24.
**Done when:** a Hospitality operator lands on Hospitality content, not roster stats, and every operator sees the same Dashboard. A period switch (4 weeks, 12 weeks, 6 months) drives the headline numbers (each compared with the period before), the attendance trend, the visitor journey, contact outcomes and visitor mix. Follow up health, needs attention, team load and clan balance always show the present. First timers count as contacted on time only through a personal contact within 2 days, and nobody inside that window is counted late. Hospitality's sidebar reads Dashboard, Welcome and care, Insights, Team, with Settings at the bottom and badges for unassigned follow ups, members waiting for a clan and requests waiting. Every other department's Dashboard and sidebar are unchanged.
- [x] Design it (spec): `/architect Hospitality dashboard and sidebar`
Spec: [0025](../specs/_root/0025-hospitality-dashboard/index.md)
- [x] Build it: `/develop Hospitality dashboard and sidebar`
  - [x] Thin thread: SRS 4.7.1 and 4.10 edits, the shared period and contact helpers, the Hospitality Dashboard replacing the shared one with the period switch, headline numbers and welcome panel, satisfies AC-1 to AC-3, AC-5 to AC-8, AC-10, AC-17
  - [x] Grouped sidebar and count badges, satisfies AC-21 to AC-23
  - [x] Act today: follow up health, needs attention, team load and clan balance, satisfies AC-9, AC-15, AC-16
  - [x] Trends: attendance trend on the shared bin helper, visitor journey, contact outcomes, visitor mix, satisfies AC-11 to AC-14
  - [x] Finish: remove the spec 0024 AC-35 cards, per panel error boundaries, accessibility and 375 pixel pass, tests, satisfies AC-4, AC-18 to AC-20, AC-24
- [ ] Verify it: `/check verify Hospitality dashboard and sidebar`
- [ ] Test it: `/test Hospitality dashboard and sidebar`
SRS: H1-03, H2-01, H2-04, H4-01, H4-03, H5-02, H5-03, H6-01, 4.7.1, 4.10 (both to be amended by this feature) · code: `convex/hospitality.ts`, `convex/lib/hospitalityStats.ts`, `packages/shared/src/constants/hospitality.ts`, `apps/admin/components/hospitality/`, `apps/admin/app/(admin)/areas-of-service/[slug]/DepartmentSidebar.tsx`, `apps/admin/app/(admin)/areas-of-service/[slug]/dashboard/page.tsx`

### 28. Notification settings, web bell, images · in-progress
Track B. Let every user control which push categories they get, give portal users the web bell as a real inbox of their portal work, and put images in notifications wherever the SRS's catalogue calls for one.
**Done when:** F4-19: mutable categories switch off push only (items still appear in-app) per the SRS §4.5 table; account/roles/Super T/portal-work stay non-mutable. F4-10: the web bell shows portal work with unread counts and mark-read, scoped to what SRS §4.5 lists — not general member content. F4-11: event/announcement/activity/message notifications show their image, always in-app and web bell, in the push where supported.
- [x] Design remaining work (spec): `/architect notification settings and web bell`
Spec: [0027](../specs/_root/0027-notification-settings-web-bell/index.md)
- [ ] Build it: `/develop notification settings and web bell`
  - [x] Channels and mutes end to end: the shared catalogue with its test, the additive schema change, `kind` on every call site with queued reminders kept safe, the mute filter, the 90 day read window, the phone centre showing in app rows only, and the seven Settings switches, satisfies AC-1 to AC-7, AC-9, AC-14, AC-19, AC-21, AC-22
  - [x] The radio master switch over followed programs, satisfies AC-8
  - [x] The web bell: bell queries with server resolved destinations, the N37 elder override, and the shared `NotificationBell` popover on all four top bars, satisfies AC-2, AC-10 to AC-16
  - [x] Images in the phone centre and the bell, satisfies AC-17
  - [ ] Backfill of old rows and the SRS §4.5 amendment, satisfies AC-18, AC-20 (code, test and SRS amendment in; the backfill run waits on your go ahead)
- [ ] Verify it: `/check verify notification settings and web bell`
- [ ] Test it: `/test notification settings and web bell`
SRS: F4-10, F4-11, F4-19, M6-05, R1-07 · code: `packages/shared/src/constants/notifications.ts`, `convex/{schema,notifications,notificationPreferences,notificationChannelsMigration,hospitality,accountDeletion}.ts`, `convex/lib/{reminders,radioLivePush,notificationPreferences}.ts`, `apps/mobile/app/{notifications.tsx,settings/notifications.tsx}`, `apps/admin/components/notifications/NotificationBell.tsx`, `apps/admin/lib/bellRoutes.ts`, the four portal top bars

## Week 5

### 16. Give and Finance giving settings · in-progress · GA
Track A. Guide members to give outside the app, honestly, while Finance keeps every payment detail accurate and every change auditable — a wrong number here sends someone's money to the wrong place.
**Done when:** M9-01/M9-02: giving category and payment method are chosen from what Finance has set up and switched on (FN1-01, FN1-06). M9-04/M9-05: Android opens the dialer with the full MTN/Airtel code ready; iPhone copies the code (no `*`/`#` prefill). M9-06: the recipient name the network will show is shown first. M9-07: after starting a payment, honest guidance is shown — no fake "gift received", no fake transaction history. FN2-01: only the Finance HOD changes payment details, server-enforced. FN2-02: any change to payment details or method status immediately, non-mutably notifies the Pastoral HOD and System Admin.
- [x] Design remaining work (spec): `/architect Give and Finance giving settings`
- [x] Build it: `/develop Give and Finance giving settings`
  - [x] Thin thread: shared builders and schemas, the four tables, role helper, one MTN method from portal to phone dialer and guidance, satisfies AC-6 to AC-10, AC-13, AC-17, AC-21, AC-24, AC-30
  - [x] Categories and banks end to end: category tab and selection, bank tab and screen, reference format with surname rules, satisfies AC-1, AC-4, AC-5, AC-15, AC-16, AC-20
  - [x] Edit safeguards and alerts: live sample code, review and retype, stale edits, N42 with masking, change page, bell and phone routing, satisfies AC-17 to AC-19, AC-23, AC-26 to AC-28
  - [x] History, dashboard and honest states: Change history page, "Giving at a glance" card, being updated and offline states, mock removal, satisfies AC-2, AC-3, AC-11, AC-12, AC-14, AC-25, AC-29
  - [x] Permission and data tests, satisfies AC-22, AC-31
- [ ] Verify it: `/check verify Give and Finance giving settings`
- [ ] Test it: `/test Give and Finance giving settings`
- [ ] Review it (fresh model): `/check review Give and Finance giving settings`
- [ ] Document it: `/document Give and Finance giving settings`
Spec: [0028](../specs/_root/0028-give-finance-giving/index.md)
SRS: M9-01, M9-02, M9-03, M9-04, M9-05, M9-06, M9-07, M9-08, FN1-01, FN1-02, FN1-03, FN1-04, FN1-05, FN1-06, FN2-01, FN2-02, FN2-03 · code: `convex/giving.ts`, `convex/lib/giving.ts`, `packages/shared/src/constants/giving.ts`, `packages/shared/src/schemas/giving.ts`, `apps/admin/components/giving/`, `apps/mobile/app/give/`, `apps/mobile/app/(tabs)/giving.tsx`

### 19. Pastoral: Home content, church overview, Radio inbox · in-progress · GA
Track A. Give the Pastoral team the spiritual-voice tools (themes, welcome message, vision) and a read-only view across the whole church, without any Administration powers.
**Done when:** PS1-01: annual/monthly themes move from `/system-admin` to Pastoral, warning when next month has none. PS1-02/PS1-03: the Team Leader's welcome/photo and the vision/core values are editable here (M2-02). PS2-01/PS2-02: prayer requests are always anonymous; testimonies carry the sender's name. PS2-03: Pastoral and Media see requests/testimonies arrive live, grouped by broadcast. PS3-01/PS3-02: every department and clan visible read-only, including contact details.
- [x] Design remaining work (spec): `/architect Pastoral home and church overview`
Spec: [0029](../specs/_root/0029-pastoral-home-overview-inbox/index.md)
- [x] Build it: `/develop Pastoral home and church overview`
  - [x] Thin thread: Home content end to end, from the shared schema and the `managePastoral` capability to the Welcome and Our vision cards on Home, satisfies AC-1, AC-2, AC-7 to AC-11
  - [x] Themes move to Pastoral, with the next month warning and the `/system-admin/content` redirect, satisfies AC-4 to AC-6
  - [x] Radio inbox for Pastoral: read on air, hide and unhide, prayed for widened, N34 routed, satisfies AC-12 to AC-15
  - [x] Church overview: departments, clans, rosters, clan lists and membership, read-only, satisfies AC-3, AC-16 to AC-18
  - [x] Pastoral dashboard with the five cards, satisfies AC-20
  - [x] Permission and privacy tests, satisfies AC-21 to AC-23
- [ ] Verify it: `/check verify Pastoral home and church overview`
- [ ] Test it: `/test Pastoral home and church overview`
- [ ] Review it (fresh model): `/check review Pastoral home and church overview`
- [ ] Document it: `/document Pastoral home and church overview`
SRS: PS1-01, PS1-02, PS1-03, PS2-01, PS2-02, PS2-03, PS2-04, PS2-05, PS2-06, PS3-01, PS3-02, PS3-03, PS3-04, PS4-01, R1-09 · code: `convex/homeContent.ts`, `convex/pastoral.ts`, `convex/themes.ts`, `convex/radioInbox.ts`, `apps/admin/components/pastoral/`, `apps/mobile/components/home/welcome-vision-cards.tsx`, `apps/mobile/app/welcome.tsx`

### 27. Hospitality SMS (Africa's Talking) · in-progress · GA
Track B. Give Hospitality a real SMS channel for follow-ups and thank-yous, with cost and delivery visibility so nobody sends blind.
**Done when:** H3-01: SMS goes to one visitor or a selected group, consenting only, with a cost estimate shown before sending. H3-02: the HOD maintains templates with name/visit-date/next-service placeholders and a character counter. H3-03: delivery status shows via Africa's Talking delivery reports. H3-04: remaining credit is visible; the HOD is warned when low. H3-05: a consenting first-time walk-in gets an automatic thank-you SMS the evening after their visit.
- [x] Design it (spec): `/architect Hospitality SMS`
Spec: [0033](../specs/_root/0033-hospitality-sms/index.md)
- [x] Build it: `/develop Hospitality SMS`
  - [x] Shared rules
  - [x] Schema and backend
  - [x] The SMS page
  - [x] Sending from Visitors
  - [x] Dashboard credit
  - [x] Tests
- [ ] Verify it: `/check verify Hospitality SMS`
- [ ] Test it: `/test Hospitality SMS`
- [ ] Review it: `/review Hospitality SMS`
- [ ] Document it: `/document Hospitality SMS`
SRS: H3-01, H3-02, H3-03, H3-04, H3-05 · code in `convex/hospitalitySms.ts`, `convex/hospitalitySmsHttp.ts`, `convex/lib/africasTalking.ts`, `convex/hospitalitySms.test.ts`, `packages/shared/src/constants/hospitalitySms.ts`, `apps/admin/components/hospitality/sms/` · nothing is sent until the Africa's Talking settings in the spec's Configuration list exist

### 32. Radio Insights with PDF and city list · in-progress
Track B. Give Media, Pastoral and the System Admin the analytics view over everything Radio and Super T produce — filtered, exportable, and never showing a named individual.
**Done when:** RI1-01/RI1-03: listeners live right now, total listening hours/unique listeners/average time, programs ranked. RI1-06: Super T observation by clan. RI1-07: listening totals by city, ranked with each city's share (no map, decided 28 December 2026), from connection-derived location, never an individual's location. RI1-08: a PDF export in the system's theme, filters and dates printed. RI1-09: totals and breakdowns only, never named individuals (NF-02).
- [x] Design it (spec): `/architect Radio Insights`
Spec: [0032](../specs/_root/0032-radio-insights/index.md)
- [x] Build it: `/develop Radio Insights`
  - [x] Shared counting
  - [x] Backend
  - [x] The page
  - [x] PDF
  - [x] City list only, no map (Andrew's decision, 28 December 2026): the city list gains a Share column, and SRS RI1-07 now says a ranked list
  - [x] Tests
- [ ] Verify it: `/check verify Radio Insights`
- [ ] Test it: `/test Radio Insights`
- [ ] Review it: `/review Radio Insights`
- [ ] Document it: `/document Radio Insights`
SRS: RI1-01, RI1-02, RI1-03, RI1-04, RI1-05, RI1-06, RI1-07, RI1-08, RI1-09

### 33. Library dashboard: collection, stock and free content · in-progress
Track B. Give the Library team a dashboard about the Library. It stops using the shared department dashboard, whose roster and verification cards lead a page the Library team never came for, and gets its own four tabs: Overview (the four cards the SRS already names), Collection, Stock and Free content. From spec 0017, which came out of feature 25.
**Done when:** the Library dashboard opens on Library content, not roster stats, and every caller holding `manageLibrary` sees the same four tabs. Collection shows the format mix, items per category, twelve months of additions, and catalogue health as the share of items carrying a cover, an author and a description. Stock shows units on hand, shelf value, running low and out of stock as disjoint figures, twelve months of quantities in against out, and the five fastest moving items over ninety days. Free content shows PDFs, recordings and storage used. An HOD keeps sight of a pending claim, the next activities and the feed; a roster member sees the four tabs and none of that. Every panel with nothing to say shows an empty state rather than a chart of zeros.
- [x] Design it (spec): `/architect Library dashboard`
Spec: [0017](../specs/_root/0017-library-dashboard/index.md)
- [x] Build it: `/develop Library dashboard`
  - [x] Correct the source of truth and lay the foundation: the three SRS and spec 0012 edits first, then the `by_created` index, the three constants and the Kampala month helpers with their boundary tests, satisfies AC-21, AC-25 — SRS 4.13.3 now carries the four tabs as a table rather than a cards line, SRS 4.7.1 states that the Dashboard is the one page a department may replace, and spec 0012 AC-2 names the Library beside Media. `kampalaMonthWindow` was added beside the two helpers the spec named: generating all twelve keys and the window's lower bound in one place is what stops the server and a caller disagreeing about where the window starts, and `Date.UTC` normalising an out of range month is what keeps the year rollback out of hand written arithmetic. Schema pushed to dev and the functions redeployed
  - [x] The thin thread: `getLibraryOverview` replacing `getLibraryDashboard`, the four tab shell with Overview filled, the `[slug]` route swap for Library only, and the HOD roster section below the tabs, satisfies AC-1 to AC-7, AC-28 — the route branches on `shell.can.manageLibrary` rather than on the slug, since the slug is a URL the seed decides while the capability is the thing both dashboards' queries re-check on the server. `LibraryDashboardCards.tsx` and the shared Dashboard's `extras` slot both came out with it: the slot had exactly one caller, and an unused one invites a third department to half use it instead of deciding what the shared shell is for. Every other department's dashboard renders exactly as before
  - [x] Collection and Free content: the two queries, the format mix, per category counts, twelve month additions, catalogue health, and the free content figures with their honest hints, satisfies AC-8 to AC-12, AC-18, AC-19, AC-20, AC-26 — the format mix is driven off `LIBRARY_ITEM_FORMATS` rather than off what is in the table, so a format nothing is filed under stays an honest zero instead of changing the chart's shape. Crimson was deliberately NOT spent as the third categorical hue: it is the portal's destructive and LIVE colour, and a status colour reused as series three makes a quiet audio count look like a problem. The third slot is the warm text ink the portal's existing charts already use as a series colour, lower in chroma, so every segment also carries its own label and a legend swatch
  - [x] Stock and the finishing pass: the single descending capped movement read, the four figures, the in against out trend, the movers and low stock lists, then per tab subscription, every empty state, and the tests, satisfies AC-13 to AC-17, AC-22, AC-23, AC-24, AC-27, AC-29 — the combined Overview count is DEFINED as `runningLow + outOfStock` rather than computed a second way, which is what makes the two tabs unable to drift apart. Per tab subscription falls out of Radix `TabsContent` not mounting an inactive tab, so an unopened tab holds no subscription at all. Every counting rule AC-29 names was written as a pure exported function the handler calls, because these handlers resolve the caller through Better Auth and the test harness cannot stand that up, so an inlined rule would be a rule no test can reach
- [ ] Verify it: `/check verify Library dashboard`
- [ ] Test it: `/test Library dashboard`
SRS: L1-01, L1-04, L3-01, L3-03, 4.7.1, 4.13.3 (both amended by this feature) · code in `convex/library.ts`, `convex/schema.ts`, `convex/libraryDashboard.test.ts`, `packages/shared/src/constants/{library,weeklyPrograms}.ts`, `packages/shared/src/constants/__tests__/weeklyPrograms.test.ts`, `apps/admin/components/library/{LibraryDashboard,LibraryOverviewTab,LibraryCollectionTab,LibraryStockTab,LibraryFreeContentTab,LibraryRosterSection,LibraryTrendCharts,LibraryAdditionsChartBody,LibraryMovementsChartBody}.tsx`, `apps/admin/components/library/libraryDashboardParts.tsx`, `apps/admin/app/(admin)/areas-of-service/[slug]/dashboard/page.tsx`, `apps/admin/components/department/DepartmentDashboard.tsx` · also amended `spec/SRS.md` §4.7.1 and §4.13.3 and `docs/specs/_root/0012-shared-department-shell/index.md` AC-2, per spec 0017 build task 1

## Week 6

### 23. Clan portal and Super T · in-progress · GA
Track A. Give clan elders their own portal — members, messages, activities, and running the 24-hour Super T prayer rota — the last major piece that depends on Radio (feature 20) being live first.
**Done when:** F3-07: the clan portal link works (today a 404). F3-11: an elder sees all their clan's members, verified and pending, full profiles. F3-14: an elder assigns at most 2 members per gate from their own clan's verified members, deadline Monday 4PM, reminders Sunday 1PM/8PM (SRS §4.4). F3-15: an elder sees which of their clan members listened to each program, by name, in-app only. F3-18: an elder creates/edits/cancels clan activities, verified members notified and reminded, shown on the Year Planner read-only. ST1-02/ST1-03: Media sees empty gates after the deadline and marks a no-show gate not-observed, notifying the elder.
- [x] Design it (spec): `/architect clan portal and Super T`
Spec: [0031](../specs/_root/0031-clan-portal-super-t/index.md)
- [x] Build it: `/develop clan portal and Super T`
  - [x] Portal shell and Members, satisfies AC-1 to AC-5
  - [x] Messages and Activities, satisfies AC-6 to AC-11
  - [x] Listening, satisfies AC-12
  - [x] Super T rota: plan, assigning, N29 to N31 and the Home card, satisfies AC-13 to AC-19
  - [x] Super T observation: recording, Media's page, N32 and history, satisfies AC-20 to AC-24
  - [x] Tests, satisfies AC-25 to AC-27
- [ ] Verify it: `/check verify clan portal and Super T`
- [ ] Test it: `/test clan portal and Super T`
- [ ] Review it (fresh model): `/check review clan portal and Super T`
- [ ] Document it: `/document clan portal and Super T`
SRS: F3-07, F3-11, F3-12, F3-13, F3-14, F3-15, F3-18, ST1-01, ST1-02, ST1-03, ST1-04, ST1-05, M8-02

### 29. Mentorship confirmation and reminders · in-progress
Track A. Make sure a mentorship-completion claim is confirmed by Administration before it counts, and nudge members who haven't finished.
**Done when:** F2-14: a change to "Completed" waits for Administration to confirm; the previous status stands until then; the member is notified either way. A2-04: Administration confirms or rejects, with an optional note on rejection. F2-15/M2-09: a verified member who hasn't completed mentorship sees a gentle Home banner plus a monthly push, stopping once confirmed.
- [x] Design it (spec): `/architect mentorship confirmation and reminders`
Spec: [0030](../specs/_root/0030-mentorship-confirmation-reminders/index.md)
- [x] Build it: `/develop mentorship confirmation and reminders`
  - [x] Asking end to end: Completed on Edit profile becomes a waiting request with N07, withdraw, the waiting state and note on the phone, satisfies AC-1 to AC-5
  - [x] Confirming: the Administration Mentorship page, confirm and not confirmed with N08 and the stale check, satisfies AC-6 to AC-10
  - [x] Reminding: the Home card and the monthly N09, satisfies AC-11 to AC-13
  - [x] Tests, satisfies AC-14 to AC-16
- [ ] Verify it: `/check verify mentorship confirmation and reminders`
- [ ] Test it: `/test mentorship confirmation and reminders`
- [ ] Review it (fresh model): `/check review mentorship confirmation and reminders`
- [ ] Document it: `/document mentorship confirmation and reminders`
SRS: F2-14, F2-15, A2-04, M2-09, F4-21

### 30. Google sign-in · in-progress
Track A. Turn on the Google sign-in path that's already wired on the backend, so newcomers aren't forced through email/password.
**Done when:** F1-01: a newcomer can create an account with Google, landing as a visitor exactly like email/password sign-up. Backend wiring already exists; this switches it on in production.
- [x] Design remaining work (spec): `/architect Google sign-in` (two decisions wait on the developer: Google on iPhone, and the SRS §10 Google Cloud wording)
Spec: [0036](../specs/_root/0036-google-sign-in/index.md)
- [ ] Build it: `/develop Google sign-in`
  - [ ] Google Cloud consent screen, one web OAuth client and the two env vars on one dev deployment (the developer's step)
  - [ ] Prove the mobile and web paths live on that deployment, and record the web return fix
  - [ ] Mobile return addresses, refusal and cancel messages
  - [ ] Show the Google button only where it works (`auth.providers` query, iPhone rule)
  - [ ] Web return fix
  - [ ] Shared error copy and tests
  - [ ] Privacy page paragraph and the `spec/DEPLOYMENT.md` Google section
  - [ ] Staging and production credentials, after the developer's yes
- [ ] Verify it: `/check verify Google sign-in`
- [ ] Test it: `/test Google sign-in`
- [ ] Document it: `/document Google sign-in`
SRS: F1-01 · code: `convex/auth.ts`, `apps/mobile/app/(auth)/sign-in.tsx`, `apps/mobile/app/(auth)/sign-up.tsx`, `apps/admin/app/(auth)/sign-in/page.tsx`, `README.md` (`GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` env vars already documented, optional)

## Pilot

### 21. Store readiness and launch content · in-progress · Alpha
Track Both (pilot fortnight). Get the app store-ready and the church's real content in place before ministers are invited — app identifiers, privacy pages, and the actual welcome/programs/giving/department content real users will see.
**Done when:** F5-10: app name, icon, splash, identifiers under the church, privacy policy and deletion pages, store privacy questionnaires, screenshots, and review notes explaining the giving flow are all in place. F5-12: Home welcome and vision, weekly programs, broadcast schedule, first devotionals, giving details and department descriptions are real before the pilot; Tower of Faith is completed by Real Estate after appointment.
- [x] Design it (spec): `/architect store readiness and launch content` (short spec, because a few design choices were open)
Spec: [0034](../specs/_root/0034-store-readiness-launch-content/index.md)
- [x] Build it: `/develop store readiness and launch content`
  - [x] Shared policy and URL
  - [x] Portal privacy page
  - [x] App privacy row and permission texts
  - [x] Store pack
- [ ] Verify it: `/check verify store readiness and launch content`
- [ ] Document it: `/document store readiness and launch content`
SRS: F5-10, F5-12 · code in `packages/shared/src/constants/privacy.ts`, `apps/admin/app/(legal)/privacy/`, `apps/mobile/app/settings/index.tsx`, `apps/mobile/app.config.ts`, `docs/store/`

## Legend

**Tracks.** Track A (Andrew): backend-heavy and sensitive work — environments, permissions, profile lifecycle, notifications, shell, Administration, Pastoral, Finance/giving, radio core, clan portal/Super T. Track B: mostly screens and department features built on Track A's foundations. Andrew owns the Convex schema and all deployments; Track B proposes schema changes in its spec, Andrew merges them. Full mapping and dependencies: `spec/BUILD-PLAN.md` §2.1 and §4.4.

**Phase = build week**, from `spec/BUILD-PLAN.md` §4 (Track A's fixed weekly schedule; Track B's "earliest start" week from its dependency-ordered queue). A feature whose Track A work spans two weeks (9, 18) is phased at its start week.

**Status**, set here from the SRS's own per-story `Built`/`Change`/`New` labels (as of commit `b847b7e`, the day this scope was written), not re-derived from scratch: `existing` = every mapped story is `Built`; `in-progress` = at least one mapped story is `Built` or `Change` (code exists, even if partial or wrong) alongside others still `New`; `planned` = every mapped story is `New` (nothing built yet). A handful of `in-progress`/`existing` claims are corroborated directly against the code (see each feature's code pointer); the rest rely on the SRS's own recent audit.

**Needs a decision**, applied by tier: every GA and Beta feature gets `/architect` first (this build's own loop always starts there — see `spec/BUILD-PLAN.md` §1 — and the SRS's key rules leave real design choices open: data models, third-party integrations, multi-screen flows). The two Alpha features (1, done; 21) skip straight to `/develop`, per the build plan's own tier definition ("small UI changes and content").

**Fallback priority** (Must / Should / Could, from `spec/BUILD-PLAN.md` §3 and §5) is not repeated per feature here — if the extra Track B capacity doesn't materialize, `spec/BUILD-PLAN.md` §5 is the source for what moves to December, in Could-then-Should order from the bottom.

**Pointer line** (`SRS: <story IDs>` and, once building starts, `code in <path>`): the SRS story IDs cited here are seeds for the spec's acceptance criteria, not the acceptance criteria themselves — `/architect` grows them into the full spec.
