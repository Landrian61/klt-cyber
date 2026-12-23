# Screenshots (plan)

Sizes were read from Apple's screenshot specifications page on 23 December 2026: <https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/>.

## What each store needs

| Store | Size | How many | Note |
| --- | --- | --- | --- |
| App Store, iPhone | 1320 x 2868 portrait (6.9 inch class). App Store Connect scales it down for smaller iPhones. | 1 to 10, aim for 6 | PNG or JPEG, no transparency |
| App Store, iPad | 2064 x 2752 portrait (13 inch) | 1 to 10 | Needed only because `app.config.ts` sets `ios.supportsTablet: true`. See the decision below. |
| Google Play, phone | Portrait, between 320 and 3840 pixels a side, longest side no more than twice the shortest | 2 to 8, aim for 6 | The same iPhone pictures can be reused |
| Google Play, feature graphic | 1024 x 500 | 1 | A banner, not a screenshot. Logo and church name on the brand background. |

## Decision for Andrew: iPad

`ios.supportsTablet` is `true`, so Apple will ask for iPad screenshots and will review the app on an iPad. Two choices:

1. **Keep iPad support** and take a second set of pictures on a 13 inch iPad simulator. Reviewers also check that every screen looks right on iPad.
2. **Turn iPad support off** (`supportsTablet: false`). The app still installs on iPads as a scaled iPhone app, no iPad pictures are needed, and there is less to review. This is a one line change in a new build.

Nothing here changes until you choose.

## The six pictures

Take them on **staging** with sample data, signed in as a test member with no leadership role. Never use a real member's name, photo, phone number or prayer request.

1. **Home:** welcome, vision and the next event. (Welcome and vision need spec 0029, PR 85.)
2. **Radio:** Reign Radio playing, with the program on air.
3. **Updates:** a list of announcements for the member's groups.
4. **Events and programs:** this week's programs or an event with Add to calendar.
5. **Give:** the giving categories and the church's payment details, with no amount on screen.
6. **Library or devotionals:** a devotional or a Library item.

Optional seventh: **Profile** with the membership details, using the test member only.

## Steps

- [ ] Fill staging with tidy sample content (see `launch-content.md`).
- [ ] Run a preview build on an iPhone 16 Pro Max simulator (1320 x 2868) and take the pictures with the simulator's screenshot button, which saves them at full size.
- [ ] Repeat on a 13 inch iPad simulator if iPad stays on.
- [ ] Check every picture for real personal data before uploading.
- [ ] Make the Google Play feature graphic (1024 x 500).
