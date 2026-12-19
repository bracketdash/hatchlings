# Kakuro Solver

Kakuro is a crossword made of sums: each run of white squares, across or down, holds different digits from 1 to 9 that add up to the sum on the black square before it.

1. Go here: https://bracketdash.github.io/hatchlings/apps/kakuro/
2. Pick the board size, from 6 × 6 to 12 × 12 (counting the black row and column along the top and left).
3. With *Paint squares* picked, tap squares to switch them between white and black until the board matches your puzzle.
4. Switch to *Enter sums*, tap a black square that starts a run, and fill in its Across and Down sums. Only the fields for the runs it starts are on, each showing the sums a run that long can have; a sum no run that long can make turns red.
5. Tap Solve. If the sums can't all work, the bar turns red. If some sums are missing, or the puzzle has more than one answer, it shows one answer and says so.
6. Or fill in a random puzzle, one with exactly one answer.

Undo goes back a step, Clear starts the size over, and the puzzle is saved in your browser. Changing size keeps what still fits.

## How it works

Each white square keeps the digits it could still be, and each run the sets of digits that make its sum (for two squares making 3, only 1 and 2). The rules narrow those over and over: a set stays only if it holds every digit already settled in the run and every square can still take one of its digits; squares keep only digits some set has; and a digit every set needs, with one square left that can take it, goes there. When that stalls, an exact check goes through each run square by square, keeping only the digits a square can take in some complete filling of its run. Then the search guesses in the square with the fewest digits left (of those, the one in the tightest runs), and narrows again. Looking for a second answer is how it knows there's more than one.

Real puzzles take milliseconds. A made-up board with long runs and loose sums can have more possibilities than any search could finish, so the solver stops after four seconds and says so rather than freeze the page.

The random puzzles (12 of each size, in `puzzles.js`) were made by drawing a symmetric layout, filling it with random digits, and writing in the sums; while that gave more than one answer, a digit where two answers differ was changed and the sums written in again, until only one answer was left.

Tests: `node tests/solver.test.js` checks the digit sets, the rules, sums that can't work, the solver against a plain search on hundreds of small boards (every answer and only those), that each puzzle in `puzzles.js` has exactly one answer, and that the time limit stops a search that can't finish; `tests/run.html` (served over http) drives the page.
