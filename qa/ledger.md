# Moonday: QA ledger

## Before round 1 (lessons from the other apps)
- **Landscape:** allowed (orientation "default"). Side safe areas and a 640 point readable width were already in.
- **Double page:** on a window at least 700 wide and 500 tall (the unfolded Duo), the dial and today sit on the left page and the calendar on the right. The calendar month became one shared view, used by the Calendar tab and the right page.
- **Checks:** types and 97 tests pass; no dashes in app text; lint has only warnings from before.

## Run 1: non-native, breaker, skeptic (Duo)
All three reached first success in 6 to 9 actions. The double page and folding were right; no freeze. Problems: during a period the dial never said when the next is due; a quick double tap on Log period took the day back off; a period could be logged weeks ahead; Insights said "Nothing unusual" after one period; the notification prompt came cold.

## Fix pass 1
- **Dial:** during a period it also says "Next period around 29 Dec".
- **Log period:** a second tap within 0.8 s is ignored.
- **Future days:** the Period choice shows only for days that have come.
- **Months late:** more than 60 days late reads "Log your latest period" instead of "125 days late".
- **Insights:** with fewer than two cycles it says "After two cycles, Moonday can point out anything worth asking about."
- **Reminders:** the last Welcome step says Moonday will ask to remind you before your period, and that it can be turned off.
- **Settings:** "Conceiving" shrinks to fit instead of breaking mid word. "They cannot change anything."
- New strings in all 9 languages.

## Run 1: impatient and mobile (17e)
Both reached first success in 6 actions. The double tap guard and the next period line worked. Problems: "Remove today from period" looked like Log period; "How are you today?" fell below the fold; the card gave no sign a day was logged; on a phone on its side the dial filled the screen.

## Fix pass 2
- **Remove today from period:** a quiet text button, not the big one.
- **How are you today?:** right under the period button. Once something is noted it says "Logged for today. Tap to see or change." (9 languages).
- **Phone on its side:** a smaller dial, so the button shows under it.

## Judge (run 1)
Needs round 2: double taps, the card after logging, the sideways dial, days ahead on the Duo, months late, Insights, the reminder line (`judge.md`). Also found: the sideways dial could measure below zero on its first frame, and removing today had no Undo.

## Fix pass 3
- **Remove today from period:** offers Undo.
- **Dial:** never smaller than 160 points.
- **A day ahead already marked:** keeps its Period choice, so it can be cleared.

## Run 2: breaker (17e and Duo)
Most checks passed. Undo after removing today didn't work: the 6 s snackbar went and the page moved, so the tap landed on the card.

## Fix pass 4
- **Snackbar:** a message with Undo stays 10 s, and on Today it floats above the tab bar instead of pushing the page. Undo after removing today now brings the period back (`first-users/evidence/17e-undo-after-remove-restores.png`).

## Fixes from the 6 Dec 2026 audit (and the 3 Dec rejection)
- **Pricing:** Plus is now Moonday Plus Monthly (com.philipnader.moonday.plus.monthly, US$1.99) and Moonday Plus Yearly (com.philipnader.moonday.plus.yearly, US$14.99, free first week), one subscription group. Plus for life (com.philipnader.moonday.plus.lifetime) is no longer sold; anyone who owns it keeps Plus. The free week that ran inside the app is gone: the App Store gives the trial now, so there is only one free week and the paywall and the store always agree.
- **Paywall (guideline 2.1(b) and 3.1.2(c)):** the paywall reads each plan's price and free trial from StoreKit, and whether she can still have the trial. Each plan shows its title, length and price ("Free for 1 week, then A$22.99 a year"); by the buy button it says the trial length, the price after it, that it renews automatically and how to cancel, with Restore, Terms of Use and Privacy Policy. A trial on the monthly plan shows too, if App Store Connect has one. US prices show until the store answers. `storekit/Moonday.storekit` has both plans with the free week on the yearly, for testing in Xcode (Edit Scheme, Run, Options, StoreKit Configuration).
- **iPad:** App Review used an iPad Air. Moonday is iPhone only (`supportsTablet` false), so on iPad it runs in the iPhone window, the same screens as on an iPhone. Judgement call: kept iPhone only, so no iPad screenshots are needed.
- **Settings:** Help and support, Email us, Privacy Policy, Terms of Use, Website and Rate Moonday; the contact email under them. New `site/terms/` (our terms, taking in Apple's standard EULA and the subscription); the paywall's Terms link goes there.
- **Delete all my data** at the bottom of Settings: asks first, then removes the log, settings, reminders, the widget and Watch summary, Moonday's days in Apple Health, the code keys and the online backup and partner copy, and returns to Welcome. Plus stays. If the backup can't be reached nothing is deleted and she is told. Privacy and support pages say what it removes.
- **Rating prompt:** never in the first session or the first 3 days after install, at most once every 120 days, and only at a logging milestone not asked at before.
- **Permission reasons:** Face ID and Apple Health reasons in all 10 languages (`locales/*.json`, through app.json `locales`).
- **Apple Watch:** every Watch word in all 10 languages. Log period on the wrist shows as logged at once when the iPhone is away, and is saved on the iPhone when they meet. New complication and Smart Stack widget (`targets/watch-widget`, free): the cycle day or days to the period and the phase. Watch icon and Info.plist now in git.
- **Android (not shippable yet):** no crash at launch from expo-widgets (`glance.android.ts`, as in Nuzzle); adaptive icon from the app icon on its own background colour. Still to do: Google Play billing (`purchases.android.ts` is a stand in that sells nothing), an Android widget, a themed (monochrome) icon, the Play listing and graphics, Android double page check.

## Submission checklist (from SUBMISSION_CHECKLIST.md, checked in the repo on 6 Dec 2026)

### 1. Accounts
- [ ] [P] Apple Developer Program membership active; latest Program License Agreement accepted.
- [ ] [P] Apple Paid Applications agreement, tax and bank.
- [ ] [P] Apple EU trader status.
- [ ] [P] Google Play developer account verified.
- [ ] [P] Google Play payments profile and merchant account.
- [ ] [P] Personal Play account: 12 testers for 14 days, then production access.
- [ ] Keys for no login uploads. Not checked from the repo (EAS credentials live in EAS).

### 2. Names and ids
- [x] App name: Moonday (store name "Moonday: Period Tracker").
- [x] iPhone bundle id: com.philipnader.moonday. Note: not au.quietcove, but a build was already uploaded, so it can't change.
- [x] Android package: au.com.quickquote.moonday.
- [x] Apple SKU: moonday.
- [ ] Expo project linked and remote build numbers on: yes. `updates.url` not set, so no phone previews yet.
- [ ] [P] App in App Store Connect: yes. Play Console: not yet.
- [ ] Publisher name matches on both stores: pages say QuickQuote Group; stores not checked here.

### 3. Pages
- [x] Privacy policy, with what Delete all my data removes.
- [x] Terms of use (`site/terms/`, live once the Website workflow has run).
- [x] Support page with a working email.
- [x] Marketing page (`site/index.html`).
- [x] All four linked from Settings.
- [x] No accounts, so no account deletion page.

### 4. Listing text
- [ ] All listing items: handled by the listings agent (not edited in this pass).

### 5. Graphics
- [x] App icon 1024 × 1024, no transparency.
- [ ] Every other size (6.1 inch, iPad not needed while iPhone only, Watch in every language, Duo, Play): not made yet.

### 6. Questionnaires and declarations
- [x] Export compliance: `ITSAppUsesNonExemptEncryption` false.
- [ ] Privacy manifest: not checked in this pass.
- [ ] [P] App Privacy, age rating, content rights, Made for Kids, and the whole Play App content page: console only. Note the Play Health apps declaration applies (Moonday tracks health data).

### 7. Subscriptions
- [ ] Apple: group "Moonday Plus" with monthly US$1.99 and yearly US$14.99 with a one week free trial, ids above, localised names. Today ASC has the monthly (A$2.99, with a trial) and for life: store side to change.
- [ ] Google: no Play billing yet.
- [ ] Prices for all countries: store side.
- [x] Paywall says price, trial, price after, auto renewal and how to cancel by the buy button; Restore; Terms and Privacy links.
- [ ] Tested with sandbox and a Play licence tester. The trial reading is unit tested; run once in Xcode with `storekit/Moonday.storekit` or in sandbox before submitting.

### 8. The build
- [ ] Xcode 26 and iOS 26 SDK: EAS image, not checked here.
- [ ] Android API 36: Expo SDK 58 default, not checked on a build.
- [x] Launch screen: Expo generates it.
- [x] Version 1.0.0 on both (one field in app.json); build numbers go up on EAS (remote, autoIncrement).
- [x] Every permission reason in every shipped language (notifications need none on iPhone; Face ID, Health read and write translated).
- [x] No debug screens or placeholder text.
- [x] Works offline (everything is on the phone; backup says kindly when it can't connect).
- [ ] Layout on Pixel Fold and tablets: Android not run.
- [x] First users QA in `qa/first-users/report.md`.
- [ ] Tried on Android.
- [ ] Uploaded to TestFlight and Play internal.

### 8b. Apple Watch
- [x] Watch bundle id com.philipnader.moonday.watch (apple-targets sets `WKCompanionAppBundleIdentifier`, version and build from the app).
- [x] Watch icon 1024 × 1024 from the app icon, no transparency.
- [ ] watchOS 26 SDK: EAS image, not checked here.
- [x] Main action on the wrist without the phone, synced when they meet.
- [x] Complication and Smart Stack widget (new bundle id com.philipnader.moonday.watch.widget, App Groups on).
- [x] Pro follows the phone; the complication is free.
- [x] Every Watch string translated.
- [ ] Watch screenshots.
- [ ] Tested on a watch simulator or real watch. The iPhone simulator build with the Watch app and its widget built cleanly on 6 Dec 2026 (types, lint and 98 tests pass too); not run on a simulator.

### 9. Release settings
- [ ] [P] Countries, price free, manual release, phased release: console.

### 10. Submit
- [ ] Everything above ticked.
- [ ] [P] Philip says yes, then Submit (attach the monthly and yearly subscriptions to the version).
