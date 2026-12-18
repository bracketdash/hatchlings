# Connect Four Helper

1. Go here: https://bracketdash.github.io/hatchlings/apps/connect-four/
2. Play the game as normal: tap a column to drop the next piece into it. Red goes first.
3. See the best next move as a faint, ringed piece where it would land, with how the game will go: a forced win (and how soon), or which move holds out longest.
4. To match a game already in progress, tap Edit board, tap a column to add a piece and tap a piece to change it (red, yellow, gone), then tap Done. Pieces always rest on the ones below.
5. Switch whose turn it is at any time and undo moves.
6. Or play against MinnieMax: the control bar has a row for each player: P1 for Red (who moves first) and P2 for Yellow. Choose Low, Mid or High in one row and MinnieMax plays that side by itself, thinking that hard; Manual, the default, is you. Change either row at any time, even mid-game. *Highlight best move*, under the rows, shows you the best move on your turns; untick it to play on your own. It is grayed out while MinnieMax plays both sides. Undo Move takes back your last move and its reply. Choose an effort in both rows to watch MinnieMax play itself, each side at its own effort. The orb in each row lights while MinnieMax thinks for that side.

The suggestions come from [MinnieMax](https://github.com/bracketdash/minnie-max), which assumes both players play their best, so the suggested move is the one that holds up against the strongest reply. It gets about 1 second to think over a suggestion. When it plays a side, how far it looks is up to that row's effort: Low, Mid or High gives it about half a second, 1 second or 4.6 seconds, and it looks as many moves ahead as it can in that time. That's the most it takes: once it has seen all it can, it moves, after at least a third of a second so you can follow along. Beyond that it judges a board by the fours each player could still make, and by pieces in the middle column, which is part of the most fours.

Tests: `node tests/connectfour.test.js` checks the drops, every way to make four, boards set by hand and old saves, checks the look-ahead against a plain search to the end of the game, and plays random games; `tests/run.html` (served over http) drives the page, including a game against MinnieMax and watching it play itself.
