# Quixo Helper

1. Go here: https://bracketdash.github.io/hatchlings/apps/quixo/
2. Play the game as normal: tap a cube on the edge, then the arrow where it goes back in.
3. See the best next move highlighted: the cube to take and the arrow to push it in at.
4. To match a game already in progress, tap Edit board, tap cubes to cycle them between blank, X and O, then tap Done.
5. Switch whose turn it is at any time and undo moves.
6. Or play against MinnieMax: the control bar has a row for each player: P1 for X (who moves first) and P2 for O. Choose Low, Mid or High in one row and MinnieMax plays that side by itself, thinking that hard; Manual, the default, is you. Change either row at any time, even mid-game. *Highlight best move*, under the rows, shows you the best move on your turns; untick it to play on your own. It is grayed out while MinnieMax plays both sides. Undo Move takes back your last move and its reply. Choose an effort in both rows to watch MinnieMax play itself, each side at its own effort. The orb in each row lights while MinnieMax thinks for that side. If the same position comes up three times, the game is a draw, so it never goes round in circles.

The suggestions come from [MinnieMax](https://github.com/bracketdash/minnie-max), which assumes both players play their best, so the suggested move is the one that holds up against the strongest reply. It gets about 1 second to think over a suggestion. When it plays a side, how far it looks is up to that row's effort: Low, Mid or High gives it about half a second, 1 second or 4.6 seconds, and it looks as many moves ahead as it can in that time. That's the most it takes: once it has seen all it can, it moves, after at least a third of a second so you can follow along. If the search ever fails, it falls back to a quicker suggestion that still takes a win and avoids handing one over.

Tests: `node tests/quixo.test.js` checks the moves, wins and the look-ahead, and plays random games; `tests/run.html` (served over http) drives the page, including a game against MinnieMax, watching it play itself and a draw by repetition.
