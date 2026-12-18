# Tic-Tac-Toe Helper

1. Go here: https://bracketdash.github.io/hatchlings/apps/tic-tac-toe/
2. Play the game as normal: tap a square to place the next mark.
3. See the best next move ringed, with how the game will go from here: a forced win (and how soon), a draw, or which move holds out longest.
4. Pick a variant:
   - **3 × 3** (three in a row) or **4 × 4** (four in a row).
   - **Making three (or four) in a row loses** (misère): whoever completes a line loses instead.
5. Turn on *Show how every move turns out* to label each open square Win, Draw or Lose.
6. To match a game already in progress, tap Edit board, tap squares to cycle them between blank, X and O, then tap Done.
7. Switch whose turn it is at any time, adjust how far the AI looks ahead and undo moves.
8. Or play against MinnieMax: under "You play", choose X or O, and MinnieMax plays the other side by itself, with no suggestions for you. Switch sides at any time, even mid-game, or choose Both to get the suggestions back. Undo Move takes back your last move and its reply. Choose Neither to watch MinnieMax play both sides, and pick how fast it moves: Slow, Normal or Fast.

The suggestions come from [MinnieMax](https://github.com/bracketdash/minnie-max), which assumes both players play their best. Looking 9 moves ahead on 3 × 3 sees every game to its end, so the advice is perfect. On 4 × 4 it looks 6 moves ahead by default; raise it for stronger advice. A suggestion always comes within three seconds, looking as far as it can in that time.

Tests: `node tests/tictactoe.test.js` checks the rules on 3 × 3 and 4 × 4 and in misère, old saves, and that the look-ahead draws every classic opening; `tests/run.html` (served over http) drives the page, including a game against MinnieMax and watching it play itself.
