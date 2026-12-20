# Pathfinder Solver

Pathfinder (much like Numbrix) is a 6 × 6 grid where the numbers 1 to 36 make one path, each number touching the next by a side. A few numbers are given; this app fills in the rest.

1. Go here: https://bracketdash.github.io/hatchlings/apps/pathfinder/
2. Type the numbers you know into their squares, or tap *random puzzle* to fill in one.
3. Tap **Complete the grid**. The numbers it found are shown in blue, and the bar under the grid turns green. If no path fits your numbers, the bar turns red.

Change any number and tap Complete again: the blue numbers from last time don't count as clues. Undo goes back a step (typing a number counts as one, until you move to another square), Clear empties the grid, and the grid is saved in your browser.

## How it works

Before searching, it checks the clues can work at all: each number from 1 to 36 at most once, and two clues k apart no more than k steps apart on the board (and, as on a chessboard, on the same color only when k is even). Then it starts from the lowest clue, fills in the numbers below it back to 1, then the numbers above it up to 36, one square at a time. It backs up at a dead end, or when the next number is already on the board but not next door.

The random puzzles (in `puzzles.js`) each have exactly one answer.

Tests: `node tests/solver.test.js` checks the solver on random paths with some numbers hidden, impossible clues, and that each puzzle in `puzzles.js` has exactly one answer; `tests/run.html` (served over http) drives the page: completing, clues that can't work, random puzzles, Clear, Undo, saving and reloading, and a broken save.
