# Yhatzee Companion

A helper for the classic dice game (usually spelled Yahtzee): tell it your roll and the boxes you've filled, and it says whether to roll again and which dice, or which box to score.

1. Go here: https://bracketdash.github.io/hatchlings/apps/yhatzee/
2. Type your five dice under *Current roll*. Each face moves you on to the next die; the arrow keys move around, and Backspace or Delete clears one.
3. Tap each combo on your score card once you've scored it, so it's struck through.
4. Read the suggestion: which dice to roll again and the chance it gets you a higher score, or which box to take. The table under it shows what each open box would score with this roll, beside the most it can ever score.

Your dice and the combos you've used are saved in your browser, so a reload keeps your card. Start over clears both for a new game.

## How it works

For each of the 30 ways to pick up one to four dice, it goes through every way they could land (`HLDice.outcomes` from `logic/dice.js`) and adds up the chance the new roll scores more in some open box than the best box does now. If the best choice gives better than an even chance, it suggests that reroll; otherwise it suggests the best box, or, when nothing scores, a zero in the box worth least. It doesn't know how many rolls you have left, so on your third roll, just take the box. The joker rule is followed: a second Yahtzee, once the Yahtzee box and its number's upper box are filled, scores full points as a Full House or either straight.

Tests: `node tests/scoring.test.js` checks the scoring against the standard score card, the joker rules and the advice; `tests/run.html` (served over http) drives the page: typing the dice (on a keyboard and a phone), the advice, ticking combos, saving and reloading, Start over, and a broken save.
