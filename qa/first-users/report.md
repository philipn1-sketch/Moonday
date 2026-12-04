# Moonday: first users report

**Devices:** iPhone 17e (portrait and landscape), and iPhone Duo folded (466 × 678) and unfolded (951 × 669, double page). **Branch:** `qa/first-users-fixes`.

## Scoreboard: first success (Welcome, log a period, the dial predicts the next)
| Persona | Run 1 | Run 2 |
|---|---|---|
| Impatient | yes, 6 actions (17e) | |
| Skeptic | yes, 6 (Duo folded) | |
| Mobile | yes, 6 (17e) | |
| Non-native | yes, 7 (Duo unfolded) | |
| Breaker | yes, about 9 (Duo) | most checks passed; Undo fixed after and checked by hand |

## What changed
- **Duo and wide windows:** fills the unfolded Duo and turns sideways; the dial and today on the left page, the calendar on the right.
- **Dial:** during a period it also says "Next period around 2 Jan". Sideways it is smaller, so the button shows under it. Months late reads "Log your latest period".
- **Safer:** a quick double tap on Log period counts once. Once logged, the way back is a quiet "Remove today from period" with Undo. Undo stays 10 s and the snackbar no longer moves the page. A period can't be logged on a day still to come.
- **Clearer:** "How are you today?" sits under the button and says when something is logged. Insights waits for two cycles before saying "Nothing unusual". The last Welcome step says the reminder ask is coming. "Conceiving" fits; "They cannot change anything."
- All new lines in 9 languages.

## Needs a human (Philip)
1. **Privacy page:** on philipn1-sketch.github.io, naming QuickQuote Group and a quick-quote.com.au contact. For a period app this worried the skeptic.
2. **Free week:** Settings says "Free week of Moonday Plus: 7 days left." before anyone starts anything. Say whether a charge follows (it doesn't, if it's a free week with no subscription).
3. **Plus modes:** Welcome offers Conceiving and Pregnant with no hint they become Plus after the free week.
4. **Data:** no export or "delete all my data"; backup only comes with partner sharing.
5. **Reminders denied:** "Period coming" stays on in Settings with nothing saying reminders won't arrive.
6. **Rating prompt:** it came about 10 minutes after install, after logging a past period. Consider a later milestone.
7. **Cold launch:** a blank screen of 5 to 12 s in the simulator. Time it on a real iPhone.

## Minor, left open
- Skip on step 3 jumps past the reminder line.
- Insights draws one long bar for a gap between July and December.
- Sideways, the dial's text touches its ring.
- No weekday letters in the Welcome calendar.
- Cancel and the month arrows sit in the top corners.
