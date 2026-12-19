# Futoshiki Solver

Futoshiki is a Latin square with signs: on an n × n board, every row and every column holds 1 to n once each, and wherever there's a sign between two squares, the number on its open side is the bigger one.

1. Go here: https://bracketdash.github.io/hatchlings/apps/futoshiki/
2. Pick the board size, from 4 × 4 to 9 × 9.
3. Tap a square, then the number it's given; × empties it. Tap the gap between two squares to set its sign: once for "smaller first" (< across, ∧ between rows), again for "bigger first" (> or ∨), and a third time to take it away. On a keyboard, the arrow keys move, digits fill in, Backspace empties, `<` and `>` set the sign to the right of the square, and `^` and `v` the one below it (typing the same sign again takes it away).
4. Tap Solve. The numbers it finds appear in a different color from the ones you gave. If the puzzle has more than one answer, it shows one and says so; if it has none, the bar turns red. Numbers that clash on sight (twice in a row, say, or a 5 that must be smaller than something on a 5 × 5) turn red as you enter them.
5. Or fill in a random puzzle, one with exactly one answer.

Undo goes back a step, Clear empties the board, and the puzzle is saved in your browser. Changing size keeps the numbers and signs that still fit.

## How it works

Each square keeps the set of numbers it could still be. The rules narrow those sets over and over until nothing changes: a settled number leaves the rest of its row and column, a number with only one place left in a row or column goes there, and each sign keeps its smaller square below the bigger one's largest choice and the bigger square above the smaller one's smallest. Then the search tries each number in the square with the fewest choices, and narrows again. Looking for a second answer is how it knows whether there's more than one. Even a sparse 9 × 9 takes a few milliseconds.

The random puzzles (12 of each size, in `puzzles.js`) were made by filling a board at random, starting with every number and every sign, and taking clues away one at a time, in random order and numbers first, for as long as the answer stayed the only one.

Tests: `node tests/solver.test.js` checks the rules, the clashes shown on sight, the solver against a plain search through every 4 × 4 and 5 × 5 Latin square (every answer and only those, on 420 puzzles), that each puzzle in `puzzles.js` has exactly one answer, and that sparse boards up to 9 × 9 are quick; `tests/run.html` (served over http) drives the page.
