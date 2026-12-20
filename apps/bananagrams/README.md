# Bananagrams Solver

Finds a grid that uses every one of your tiles, and lets you watch it being built.

1. Go here: https://bracketdash.github.io/hatchlings/apps/bananagrams/
2. Type your tiles into **Your tiles**, such as `HATCHLINGSAREFUN`. Anything that isn't a letter is left out.
3. If your group won't count some words, type them into **Words not allowed**, with commas or spaces between them.
4. Tap **Solve**, or press Enter in either box. The board fills in as the solver works, and says "Solved!" once every tile is in. Any tiles it can't place stay in a row under the board. Press Escape to stop a long search.

If no grid can use every tile, it says so: wait for the next peel, or dump a hard letter and try again. The two boxes are saved in your browser, and a solved board comes back too (the solver finds it again in a blink).

## Words

Words come from the `bananagrams` list in [`words/`](../../words/README.md), the words allowed in Bananagrams.

## How it works

The word list is read into a compact letter tree. The solver lays down a word made from the tiles, then adds words that cross a letter already on the board, trying the ones that keep the board most compact first, and backs up when it gets stuck. It takes one step at a time and redraws the board between steps, starting slow so the search can be watched and speeding up as it goes; most hands are solved in well under a second.

Tests: `node tests/solver.test.js` checks that every board the solver finishes follows the rules, that every hand of two or three tiles gets the right answer, and that it solves most real hands quickly; `tests/run.html` (served over http) drives the page: no tiles, solving, words not allowed, no solution, stopping a long search, saving, and the big-screen layout.
