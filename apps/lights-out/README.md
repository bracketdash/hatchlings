# Lights Out Solver

Lights Out is a board of lights. Pressing one flips it and the lights beside it (above, below, left and right); the goal is to turn every light off.

1. Go here: https://bracketdash.github.io/hatchlings/apps/lights-out/
2. Pick the board size, from 3 × 3 to 9 × 9 (the classic game is 5 × 5).
3. With *Set up* picked, tap lights to turn them on or off one at a time, to copy your puzzle.
4. Turn on *Show the presses*. The lights to press get a ring and a dot, and the bar says how many. The order doesn't matter. If the board can't be cleared, the bar turns red.
5. Switch to *Play* to press lights the way the game does. The marks update after every press, so you can play along: press a marked light and its mark goes away. Press an unmarked one and the marks change to fit.
6. Or start from a random puzzle, made from random presses, so it can always be solved.

Undo goes back a step, All off turns every light off, and the board is saved in your browser.

## How it works

Pressing a light twice is the same as not pressing it, and the order of presses doesn't matter, so an answer is just which lights to press once. Each light ends up flipped once for every press on it or beside it, and it needs to flip an odd number of times if it's on and an even number if it's off. That's one equation per light, in sums where 1 + 1 makes 0, and the solver works them out the way you'd solve equations by hand: one unknown at a time, taking it out of all the others.

On some sizes that leaves a few presses free (two on 5 × 5, eight on 9 × 9): any choice of them gives an answer. The solver tries every choice and shows the answer with the fewest presses. On those same sizes, some boards can't be cleared at all (a lone corner light on 5 × 5, for one), and the solver says so. On 3 × 3, 6 × 6, 7 × 7 and 8 × 8 every board can be cleared, in exactly one way.

Tests: `node tests/solver.test.js` checks the presses, and the solver against trying every set of presses on 2 × 2, 3 × 3 and 4 × 4 (the fewest presses for every board, and how many sets of presses clear it), 300 boards on 5 × 5, and boards of every size; `tests/run.html` (served over http) drives the page.
