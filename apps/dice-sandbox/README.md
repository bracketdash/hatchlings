# Dice Sandbox

This was made for playing One Deck Dungeon without physical dice, but can be useful in a number of different situations.

https://bracketdash.github.io/hatchlings/apps/dice-sandbox/

- Click the `+` die to roll a die of that color.
- Click the `+` control on a die to increase it by one.
- Click the `-` control on a die to decrease it by one.
- Click the `x` control on a die to remove it.

Tests: there's no logic of its own to test in Node (rolling is `HLDice.roll`, tested in `tests/logic/`); `tests/run.html` (served over http) drives the page, with the rolls chosen.
