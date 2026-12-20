# Slitherlink Solver

Slitherlink (also called Loop the Loop or Fences) is a grid of dots with numbers in some of the squares. Draw one loop along the lines between the dots, with no branches or crossings, so that each number says how many of its square's four sides the loop runs along.

1. Go here: https://bracketdash.github.io/hatchlings/apps/slitherlink/
2. Pick the board size: 5 × 5, 7 × 7 or 10 × 10.
3. Tap a square, then its clue from 0 to 3 (× takes it away). On a keyboard, the arrow keys move and the digits give clues; Backspace, Delete or . clears.
4. Tap Solve to draw the loop. If no loop fits, the bar turns red. If more than one does, it shows one and says so.
5. Or fill in a random puzzle, one with exactly one answer.

Undo goes back a step, Clear empties the board, and the puzzle is saved in your browser. Changing size keeps the clues that still fit.

## How it works

The solver colors squares rather than drawing lines: each square is inside the loop or outside it, and everything off the board is outside. A line is on exactly where the squares on its two sides differ, so a clue counts how many of its neighbors differ from it, and around each dot the four squares can't go in, out, in, out (that would put four lines on one dot).

As it learns, it groups squares that must match or must differ (all of a 0's neighbors match it). Each clue and each dot tries every way of coloring the groups around it and keeps whatever all the ways that work agree on. The inside has to be able to join up and the outside has to reach the edge, or there'd be more than one loop. When that runs out, it tries each undecided group inside and then outside, and settles any that fail straight away; only then does it guess, coloring the biggest group left and carrying on. Looking for a second answer is how it knows there's more than one. A 10 × 10 puzzle takes a few hundredths of a second.

A board with only a few clues can have more loops to rule out than any search could finish, so the solver stops after four seconds and says so rather than freeze the page.

The random puzzles were made by drawing a random loop, writing in every clue, then taking clues away in a random order for as long as the answer stayed the only one.

Tests: `node tests/solver.test.js` checks the rules, and the solver against a plain search that tries every set of squares a loop could go around (on 3 × 3 and 4 × 4 boards with no answer, one, or several), that each random puzzle has exactly one answer and solves quickly, and that the time limit holds; `tests/run.html` (served over http) drives the page.
