# Boggle Solver

Finds every word on a Boggle board, best first, and shows the path that spells each one.

1. Go here: https://bracketdash.github.io/hatchlings/apps/boggle/
2. Pick the board size: 4 × 4 (Boggle), 5 × 5 (Big Boggle) or 6 × 6 (Super Big Boggle).
3. Type the letters in, row by row. Each letter moves you on to the next square; Backspace goes back, and the arrow keys move around. Type Q for the Qu cube. You can also paste the whole board as one line of letters, such as `SERSPATGLINESERS`.
4. Once every square is filled, the words appear with their points and the total. Each word has a small picture of the board with its path in blue, the first letter outlined. Point at a word, or tap it, to light its path on the big board too.

**Shortest word** is 3 letters on a 4 × 4 board and 4 on the bigger ones, as in the official rules; change it to suit your house rules. Words can be listed best first, A to Z, or shortest first, 120 at a time. **Random board** shakes a new board with the real cubes (4 × 4 and 5 × 5) or by how often each letter is used in English (6 × 6). The board is saved in your browser.

## Words and points

Words come from the ENABLE word-game list (about 173,000 words, no names), shared by the Hatchlings apps in `words/`. Points follow the official tables: 1 for 3 or 4 letters, 2 for 5, 3 for 6, 5 for 7 and 11 for 8 or more. On a 6 × 6 board, words of 9 letters or more score 2 points a letter. The Qu cube counts as two letters.

## How it works

The word list is read into a compact letter tree once, the first time a board is full. The solver then walks out from every square to each touching square it hasn't used yet, following the tree, and stops as soon as no word starts with the letters so far. Even a 6 × 6 board takes a few milliseconds.

Tests: `node tests/solver.test.js` checks the solver against a plain brute-force search over the whole word list; `tests/run.html` (served over http) drives the page.
