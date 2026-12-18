# Connect Four Helper

1. Go here: https://bracketdash.github.io/hatchlings/apps/connect-four/
2. Play the game as normal: tap a column to drop the next piece into it. Red goes first.
3. See the best next move as a faint, ringed piece where it would land, with how the game will go: a forced win (and how soon), or which move holds out longest.
4. To match a game already in progress, tap Edit board, tap a column to add a piece and tap a piece to change it (red, yellow, gone), then tap Done. Pieces always rest on the ones below.
5. Switch whose turn it is at any time, choose how hard the AI thinks (its effort) and undo moves.
6. Or play against MinnieMax: under "You play", choose P1 to play Red (who moves first) or P2 to play Yellow, and MinnieMax plays the other side by itself, with no suggestions for you. Switch sides at any time, even mid-game, or choose Both to get the suggestions back. Undo Move takes back your last move and its reply. Choose Neither to watch MinnieMax play both sides.

The suggestions come from [MinnieMax](https://github.com/bracketdash/minnie-max), which assumes both players play their best, so the suggested move is the one that holds up against the strongest reply. How far it looks is up to the effort you choose: Low, Medium (the default) or High gives it about half a second, 1 second or 4.6 seconds, and it looks as many moves ahead as it can in that time. Its own moves take that long too, so they're easy to follow. Beyond that it judges a board by the fours each player could still make, and by pieces in the middle column, which is part of the most fours.

Tests: `node tests/connectfour.test.js` checks the drops, every way to make four, boards set by hand and old saves, checks the look-ahead against a plain search to the end of the game, and plays random games; `tests/run.html` (served over http) drives the page, including a game against MinnieMax and watching it play itself.
