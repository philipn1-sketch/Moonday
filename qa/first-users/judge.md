# Judge: first users, run 1

**Verdict: needs round 2**

## First success
All five personas got there, in 6 to 9 actions: non-native 7, breaker 9, skeptic 6, impatient 6, mobile 6. The reports and screenshots back this up.

## Fixes (code read against the ledger)
- **Double tap guard:** sound. A tap within 800 ms of the last accepted one is ignored. The impatient persona confirmed it on the 17e after fix pass 1.
- **Next period line:** sound. It shows only when `inPeriod && nextPeriod`. Confirmed in impatient 08 ("Next period around 2 Jan").
- **Months late:** sound. More than 60 days late reads "Log your latest period". The dial still shows "Cycle day 144" and the late card, which is acceptable.
- **No period on future days:** sound. DayKey is zero padded YYYY-MM-DD, so `day <= todayKey` compares correctly. Welcome is capped at today and Siri/Watch log today, so nothing else writes a future period. One edge: a future day that already has a period can no longer be cleared, because the section is hidden.
- **Insights, reminder line, "cannot", Conceiving fit:** sound. The i18n test passes (38/38), so no keys are unused or missing.
- **Quiet remove button and card order:** sound.
- **Dial on a phone on its side:** small bug. `Math.min(200, area - 40)` gives -40 on the first render, before `area` is measured. It needs a floor, as the old `Math.max(220, …)` had.

## Severity 3 or 4 left open
None. Both severity 3 issues are fixed in code. Part of the breaker's one is still open: "Removed today from your period." has no Undo (severity 2).

## Claims without evidence
The evidence folder is empty. None of these were re-checked on a device: fix pass 2 (all of it), future days, months late, Insights, the reminder line and the Conceiving fit. bb7ceb4 also changes layout under a double tap, because the big button turns into a shorter quiet one.

## Severity 2 still open (not blockers)
- The privacy page says "QuickQuote Group".
- Settings shows a trial ("Free week of Moonday Plus: 7 days left") that was never started.
- Welcome doesn't say Conceiving and Pregnant become Plus.
- There is no export or "delete all my data".
- "Period coming" stays on although notifications were denied.
- Cold launch shows a blank screen for 5 to 9 s.
- Removing a period day has no Undo.

## Round 2 checks
1. 17e: double and triple tap Log period. It should log once, and the second tap must not open "How are you today?" when the button shrinks.
2. 17e: after logging, "How are you today?" shows without scrolling. Save a symptom, and the card should say "Logged for today. Tap to see or change."
3. 17e on its side: open Today and rotate. The dial is small with Log period under it, with no flash of a broken dial.
4. Duo unfolded: tap a day three weeks ahead on the right page; it has no Period section, while today does. Then fold and check again.
5. Duo folded: log a period last July and see "Log your latest period". Insights with one period says "After two cycles…". Settings shows "Conceiving" on one line.
6. 17e Welcome last step: the reminder line fits above Start with no scroll, then the iOS prompt appears.
