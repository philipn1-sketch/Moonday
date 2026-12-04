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
