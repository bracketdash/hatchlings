# Dice Sandbox

A tray of six-sided dice in four colors that you can roll, nudge up or down, and take away. It was made for playing One Deck Dungeon without physical dice, but it works for any game played with six-sided dice.

1. Go here: https://bracketdash.github.io/hatchlings/apps/dice-sandbox/
2. Tap the dashed + at the start of a row to roll a die of that color (yellow, blue, pink or black).
3. Use the small round buttons on a die: + raises it by one, − lowers it by one, and × takes it away. A 6 has no +, and a 1 has no −.

Nothing is saved: a reload starts with an empty tray.

## How it works

Each roll is `HLDice.roll()` from `logic/dice.js`, a fair 1 to 6. A new die is added to the end of its row, so a die that's still fading out after × isn't brought back.

Tests: there's no logic of its own to test in Node (rolling is `HLDice.roll`, tested in `tests/logic/`); `tests/run.html` (served over http) drives the page, with the rolls chosen.
