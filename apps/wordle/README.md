# Wordle Helper

1. Go here: https://bracketdash.github.io/hatchlings/apps/wordle/
2. Input your guesses so far and what colors the game gave them.
3. See AI suggestion below.

Tips:
- You can add a new row at the bottom with the plus button
- You can remove the last row with the minus button
- Click "Copy to above" when an AI suggestion is available to add it as a new row
- Lots of love was put into making keyboard navigation of the guesses intuitive; give it a try!

Tests: `node tests/solver.test.js` checks the colors (repeated letters included), the word filter, and solving sample answers; `tests/run.html` (served over http) drives the page.
