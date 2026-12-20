# Dice Sandbox

A tray of six-sided dice in four colors that you can roll, nudge up or down, and take away. It was made for playing One Deck Dungeon without physical dice, but it works for any game played with six-sided dice.

1. Go here: https://bracketdash.github.io/hatchlings/apps/dice-sandbox/
2. Tap the dashed + at the start of a row to roll a die of that color (yellow, blue, pink or black).
3. Use the small round buttons on a die: + raises it by one, − lowers it by one, and × takes it away. A 6 has no +, and a 1 has no −.
4. Undo takes back the last change (a roll, a nudge or a die taken away), and Clear empties the tray (Undo brings it back).

The tray is saved in your browser, Undo and all, so a reload keeps your dice.

## How it works

Each roll is `HLDice.roll()` from `logic/dice.js`, a fair 1 to 6. A new die is added to the end of its row, so a die that's still fading out after × isn't brought back. The save is just the faces in each row, so a die that's fading out is already gone from it; Undo keeps up to 200 earlier trays.

Tests: there's no logic of its own to test in Node (rolling is `HLDice.roll`, tested in `tests/logic/`); `tests/run.html` (served over http) drives the page, with the rolls chosen: rolling, nudging, taking dice away, Undo and Clear, saving and reloading, and a broken save.
