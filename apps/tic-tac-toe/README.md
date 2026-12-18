# Tic-Tac-Toe Helper

1. Go here: https://bracketdash.github.io/hatchlings/apps/tic-tac-toe/
2. Play the game as normal: tap a square to place the next mark.
3. See the best next move ringed, with how the game will go from here: a forced win (and how soon), a draw, or which move holds out longest.
4. Pick a variant:
   - **3 × 3** (three in a row) or **4 × 4** (four in a row).
   - **Making three (or four) in a row loses** (misère): whoever completes a line loses instead.
5. Each open square is labeled Win, Draw or Lose, showing how the game turns out from there. Untick *Highlight best move*, under the control bar's rows, to hide the ring and the labels.
6. To match a game already in progress, tap Edit board, tap squares to cycle them between blank, X and O, then tap Done.
7. Switch whose turn it is at any time and undo moves.
8. Or play against MinnieMax: the control bar has a row for each player: P1 for X (who moves first) and P2 for O. Choose Low, Mid or High in one row and MinnieMax plays that side by itself, thinking that hard; Manual, the default, is you. Change either row at any time, even mid-game. *Highlight best move*, under the rows, shows you the best move on your turns; untick it to play on your own. It is grayed out while MinnieMax plays both sides. Undo Move takes back your last move and its reply. Choose an effort in both rows to watch MinnieMax play itself, each side at its own effort. The orb in each row lights while MinnieMax thinks for that side.

The suggestions come from [MinnieMax](https://github.com/bracketdash/minnie-max), which assumes both players play their best. Looking 9 moves ahead on 3 × 3 sees every game to its end, so the advice is perfect. On 4 × 4 it looks as far as it can in its time; playing a side at High, it plays its strongest. It gets about 1 second to think over a suggestion. When it plays a side, how far it looks is up to that row's effort: Low, Mid or High gives it about half a second, 1 second or 4.6 seconds, and it looks as many moves ahead as it can in that time. That's the most it takes: once it has seen all it can, it moves, after at least a third of a second so you can follow along.

Tests: `node tests/tictactoe.test.js` checks the rules on 3 × 3 and 4 × 4 and in misère, old saves, and that the look-ahead draws every classic opening; `tests/run.html` (served over http) drives the page, including a game against MinnieMax and watching it play itself.
