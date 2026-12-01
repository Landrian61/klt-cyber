# Verify: Give and Finance giving settings · spec 0028 · updated 2026-12-01
_Steps derived from spec 0028 acceptance criteria and its Value sourcing table. `/check verify` runs these; `/test` locks the durable ones._

You'll want four portal accounts on the dev deployment: the Finance HOD, a Finance delegate, a System Admin who holds no Finance role, and the Pastoral HOD. You'll also want one member account on the phone, and ideally an Android phone and an iPhone.

## UI / manual

### Finance portal
- [ ] As the Finance HOD, open `/areas-of-service/finance` → the sidebar shows "Giving settings" and "Change history" → AC-13
- [ ] As the Finance delegate and as the System Admin, the sidebar shows both entries too → AC-13
- [ ] As the Pastoral HOD, the Library HOD and a Finance roster member, open `/areas-of-service/finance/giving-settings` and `/areas-of-service/finance/giving-history` → not found on both → AC-13
- [ ] Giving settings shows four tabs (Categories, Bank accounts, Mobile money, Reference format). Each list has an On and Off filter, and every item shows "Last changed … by …" → AC-14
- [ ] As the delegate, add "Tithe" with code `tithe` → it is saved as `TITHE`. Rename it, edit the description, move it down and up, then switch it off and on → AC-15
- [ ] Try to add a second active category called "TITHE", then one with code `TITHE` → each is rejected with a plain message → AC-15
- [ ] As the System Admin, the Categories tab is read only (no Add, Edit, reorder or switch) → AC-15
- [ ] As the HOD, add a bank account with the account number `6001 2345 67` → it is stored as `6001234567` and created switched off. As the delegate, Bank accounts and Mobile money are read only → AC-16
- [ ] As the HOD, add an MTN method with pattern `*165*3*{PAY_NUMBER}*{AMOUNT}#` → the sample code shows `*165*3*<pay number>*10000#`. Change the sample amount to `5000` → the code updates live. Clear `{AMOUNT}` from the pattern, or type `0` as the sample → "Pattern incomplete" → AC-17, AC-18
- [ ] Press Review → old and new are listed (new only on create), along with the sample code. Save stays off until the pay number is typed again exactly, and pasting into that field does nothing → AC-19
- [ ] Edit the method, change only the recipient name → no retype is asked. Edit again, put spaces into the pay number only → "Nothing changed." → AC-19
- [ ] Open the same method in two tabs, save in one, then save in the other → "This changed since you opened it. Review the latest and try again." and the form shows the latest → AC-23
- [ ] Add a second MTN method and try to switch it on while the first is on → rejected, naming the active one by its masked pay number → AC-21
- [ ] As the System Admin, switch a method off → it works. The switch is not offered for an off method → AC-21
- [ ] Switch off the last active method → a confirmation first says members will see "Giving details are being updated" → AC-21
- [ ] Reference format: until first saved it reads `{CATEGORY}-{SURNAME}`. The preview uses the first active category code and OKELLO. `{CATEGORY}{CATEGORY}` and `give {CATEGORY}` can't be saved. Only the HOD sees Save → AC-20
- [ ] Change history lists every change above, newest first, in Kampala time, with who made it, their role and the full old and new values. Load more appears after 25. The four filters narrow it correctly → AC-25
- [ ] Finance Dashboard shows "Giving at a glance": the active category count, each active method with its last change, the "No payment method is on" warning when none is on, and the "Pastoral HOD seat is empty" warning when it is → AC-29
- [ ] Open the Dashboard of any other department → no giving card → AC-29

### Alerts
- [ ] After the HOD changes the MTN pay number, the Pastoral HOD and every other System Admin get a push and a bell item reading like "MTN pay number changed by … (Finance HOD): ••4821 → ••7730". The HOD gets nothing → AC-26, AC-27
- [ ] A dial pattern change says "dial code changed" and shows no digits → AC-27
- [ ] A category rename and any reorder send no alert → AC-26
- [ ] In the notification settings, N42 can't be muted → AC-26
- [ ] Click the bell item → `/giving-changes/<id>` shows the full, unmasked change. The Pastoral HOD can open it, and the Library HOD gets not found → AC-28
- [ ] On the phone, tap the N42 push → it opens `/portal-work?type=giving_change` with the "Giving details changed" copy → AC-28

### Member Give flow (phone)
- [ ] The tab reads "Give". It lists active categories in Finance's order (with description) and active methods (banks in order, then MTN, then Airtel). Only one of each can be picked → AC-1
- [ ] Switch a category on in the portal → it appears on the phone without a reload → AC-1
- [ ] Pick a method, then switch it off in the portal → it leaves the Give tab at once. On a method's screen, it shows "This payment option was just switched off" and returns to Give → AC-2
- [ ] Switch everything off (or every category off) → Give shows only "Giving details are being updated. Please check back soon." → AC-3
- [ ] Bank screen: bank, account name, account number, branch, note and the reference each have a Copy button with a haptic tap and "Copied" → AC-4
- [ ] The surname field is prefilled from your profile's last name. Type `Mukasá` → the reference is `<CODE>-MUKASA`. Clear it → just `<CODE>`. Leave and come back → it is prefilled again → AC-5
- [ ] Mobile money screen: "MTN will show: <RECIPIENT>" sits first and largest, with the line about the category under it → AC-6
- [ ] Amount: letters are ignored, a leading zero is dropped, the amount is shown with separators in the numerals face, and the button stays off until it is at least 1 → AC-7
- [ ] Android: "Open dialer" opens the dialer with the full code including `#`. "Copy code" sits under it → AC-8
- [ ] iPhone: the only button is "Copy code". The guidance shows three steps (open Phone, paste, press call) → AC-9
- [ ] After the dialer, a copy, or "I've copied the details", the guidance screen says to complete the payment and expect a confirmation. It has one "Done" back to Give, and says nothing about a gift being received → AC-10
- [ ] With the Convex dashboard's function logs open, go from Give to Done → only `giving:getGiveScreen` runs, and no mutation → AC-10, AC-11
- [ ] Turn on airplane mode on the bank screen → the account number is replaced by "Can't load giving details. Check your connection." with Retry → AC-12
- [ ] On first open, a skeleton shows, not an empty state → AC-12

### Value sourcing (one step per row)
- [ ] Category list and order follow `givingCategories.sortOrder` among active rows: reorder in the portal and watch the phone follow
- [ ] Method order is banks by `sortOrder`, then MTN, then Airtel: add a second bank, reorder banks, and confirm MTN stays after every bank
- [ ] "Being updated" is derived from no active method OR no active category: test each half separately
- [ ] Bank fields come from `givingMethods.details`: edit the branch in the portal and watch the phone update
- [ ] The reference uses `givingSettings.referenceFormat`: save `KLT {CATEGORY} {SURNAME}` and the phone shows `KLT TITHE OKELLO` for Okello
- [ ] With no settings row, the default `{CATEGORY}-{SURNAME}` applies (fresh deployment)
- [ ] The surname prefill uses `memberProfiles.lastName`, else `users.lastName`, else empty: test a member with a profile, a visitor with only an account last name, and one with neither
- [ ] The recipient name comes from `details.recipientName`: change it and the phone updates
- [ ] The full code is `buildDialCode(pattern, payNumber, amount)` on the phone, the same as the portal preview for the same amount
- [ ] The amount is never sent: check the function logs (above)
- [ ] Dial or copy depends on `Platform.OS`: Android shows two buttons, iPhone one
- [ ] The portal sample code uses a local sample amount, default 10,000
- [ ] The portal reference preview uses the first active category code, or TITHE when none is active, and OKELLO: switch every category off and the preview shows `TITHE-OKELLO`
- [ ] "Last changed" is the newest `givingChanges` row for that item
- [ ] Dashboard "Pastoral HOD vacant" reads active `hod` role assignments for Pastoral: revoke the Pastoral HOD and the warning appears
- [ ] "Changed" and "matches" compare after `normaliseDigits`: spaces alone are neither a change nor a mismatch
- [ ] The phone's connection state comes from `useConvexConnectionState()`: airplane mode (above)
- [ ] The history actor name is read at view time: rename the HOD's account and old rows show the new name. After account deletion they show "Deleted user", and the role stays
- [ ] The role label maps `hod`, `delegate` and `system_admin` to Finance HOD, Finance delegate and System Admin
- [ ] History times are in Kampala time: view from a browser set to another timezone and the times don't shift
- [ ] N42 recipients are the active Pastoral HOD plus active System Admins, minus the actor
- [ ] N42 masks numbers with `maskDigits` (`••` plus the last 4)
- [ ] The N42 method label is "MTN", "Airtel" or "<bank>: <account name>"
- [ ] The N42 bell links to `/giving-changes/<id>`, and the phone tap goes to `/portal-work?type=giving_change`
- [ ] The stale check uses `givingMethods.version`, `givingSettings.version` (absent counts as 0) and `givingCategories.updatedAt`

## Commands
- [x] `pnpm --filter @klt-cyber/shared test -- giving` → all pass, including the AC-5 table → AC-5, AC-7, AC-17, AC-19, AC-20, AC-30
- [x] `pnpm exec vitest run --config convex/vitest.config.ts giving departmentShell` → all pass → AC-13, AC-19, AC-21 to AC-24, AC-26, AC-31
- [x] `pnpm exec tsc --noEmit -p convex`, `pnpm --filter admin exec tsc --noEmit -p .`, and in `apps/mobile` `pnpm exec tsc --noEmit -p .` → clean
- [x] `pnpm exec convex data` → lists `givingCategories`, `givingMethods`, `givingSettings`, `givingChanges` → AC-31

## Acceptance-criteria coverage
- AC-1 to AC-12: Member Give flow (phone), plus Value sourcing
- AC-13 to AC-23: Finance portal, plus the Convex test command
- AC-24 to AC-29: Alerts, Change history, Dashboard, plus the Convex test command
- AC-30: shared test command
- AC-31: Convex test command and `convex data`
