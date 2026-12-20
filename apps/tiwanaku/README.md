# Tiwanaku Solver

Tiwanaku is a board game about uncovering land and planting crops, and underneath it's a logic puzzle: each area of N touching tiles of one terrain holds the crops 1 to N, and two of the same crop never touch, not even at a corner. Copy your board in, and the solver works out the crops.

1. Go here: https://bracketdash.github.io/hatchlings/apps/tiwanaku/
2. Pick Short (5 × 5) or Long (5 × 9) to match your board.
3. Pick a terrain or a crop, then tap or drag across the tiles to paint the terrains and crops showing on your board, whether you've just started or are halfway through a game. *Hidden* turns a tile face down again, and *No crop* takes a crop off.
4. The line under the buttons says how it's going: a mistake turns it red and circles the tiles involved. Once the clues decide every open crop, Solve puzzle lights up; tap it to see them, ringed in green.
5. Turn on *Possible terrains* or *Possible crops* to pencil in what could still go on each tile.

Undo and Redo step through your changes, Example deals a random board to try (all its land uncovered, with a few crops in place), Clear starts a blank one (Undo brings the old one back), and everything is saved in your browser. On a keyboard, G, R, D, S and H pick a terrain, 1 to 5 and 0 a crop, T and C turn the pencil marks on and off, Enter solves, and Ctrl+Z and Ctrl+Y undo and redo.

## How it works

Every face-up tile without a crop is a question with five possible answers. The rules narrow them down: an area that can't grow any bigger must use each crop from 1 to its size once; tiles in one area all differ; and no crop may sit beside the same crop. Then an exhaustive search counts the layouts that fit, stopping at two, so it knows whether the answer is certain. Hidden tiles count as unknown, so the solver only claims what your uncovered land decides.

The examples are made by growing random areas of up to five tiles, giving them terrains so that no two areas of one terrain touch, filling in crops that fit, and then taking away clues one at a time while exactly one answer is left.

Tests: `node tests/engine.test.js` checks the rules, the solver and the puzzle maker; `tests/run.html` (served over http) drives the page.
