# Gomoku Helper

1. Go here: https://bracketdash.github.io/hatchlings/apps/gomoku/
2. Play the game as normal: tap a point to place a stone there. Black goes first. The last stone played has a small mark.
3. See the best next move: it's the ringed point. The hint says how the game will go: a forced win (and how soon), or the move that holds out longest when the other player has one.
4. Five or more in a row wins (freestyle). Turn on *Only exactly five wins* to play standard Gomoku, where six or more doesn't count; switching starts a new game, and Undo brings the old one back.
5. To match a game already in progress, tap Edit board, tap points to change them (black, white, empty), then tap Done. Switch whose turn it is at any time and undo moves.
6. Or play against MinnieMax: the control bar has a row for each player: P1 for Black (who moves first) and P2 for White. Choose Low, Mid or High in one row and MinnieMax plays that side by itself, thinking that hard; Manual, the default, is you. *Highlight best move*, under the rows, shows you the best move on your turns; untick it to play on your own. Choose an effort in both rows to watch MinnieMax play itself.

## How it works

The board has 15 × 15 points, so a player has up to 225 places to go: far too many to look at each one several moves deep. So [MinnieMax](https://github.com/bracketdash/minnie-max) only looks at empty points within two of a stone, and only the dozen most promising of those, judged by every run of five points through them that either player could still fill. A point that wins, or stops a win, is always looked at, however many there are.

MinnieMax assumes both players play their best. It gets about 1 second to think over a suggestion; when it plays a side, Low, Mid or High gives it about half a second, 1 second or 4.6 seconds. That's usually 5 or 6 moves ahead: enough to see fours, open threes and most double threats coming. Beyond that it judges a board by the runs of five each player could still fill, by how many of their stones are already in each.

Tests: `node tests/gomoku.test.js` checks five in a row each way, gaps and edges, the exactly-five rule, which moves are looked at, old saves and the scoring, checks MinnieMax takes wins, blocks fours and open threes, and finds every win a full search finds within 3 moves, and plays random games to the end; `tests/run.html` (served over http) drives the page, including winning, the exactly-five switch, editing, a game against MinnieMax and watching it play itself.
