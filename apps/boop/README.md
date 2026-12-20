# Boop Helper

1. Go here: https://bracketdash.github.io/hatchlings/apps/boop/
2. Play the game as normal: tap a kitten or cat in your hand, then an empty square to put it there. Lime goes first. The line above the bed says whose turn it is, and who won.
3. See the best next move: the piece to play and the square to put it on are ringed, and the hint under the bed says when a player can force a win.
4. To match a game already in progress, tap Edit board, tap squares to change them (lime kitten, lime cat, orange kitten, orange cat, empty) and tap a piece in hand to swap kitten and cat, then tap Done. Switch whose turn it is at any time and undo moves.
5. Or play against MinnieMax: the control bar has a row for each player: P1 for Lime (who moves first) and P2 for Orange. Choose Low, Mid or High in one row and MinnieMax plays that side by itself, thinking that hard; Manual, the default, is you. *Highlight best move*, under the rows, shows you the best move on your turns; untick it to play on your own. Choose an effort in both rows to watch MinnieMax play itself.

## How it works

The suggestions come from [MinnieMax](https://github.com/bracketdash/minnie-max), which assumes both players play their best, so the suggested move is the one that holds up against the strongest reply. It gets about 1 second to think over a suggestion; when it plays a side, Low, Mid or High gives it about half a second, 1 second or 4.6 seconds, and it looks as many moves ahead as it can in that time. Beyond that it judges a board by each player's cats (on the bed or in hand) and kittens on the bed.

Each player always has eight pieces, on the bed or in hand, so while you edit, the hands hold whatever isn't on the bed; you only choose how many of them are cats. A bed set up with three cats in a row (or all eight of a player's cats) is a finished game, and a player with every piece on the bed graduates a kitten before moving, as in play.

Pieces get booped back and forth, so a game could go round in circles: if the same position comes up three times, the game is a draw.

Tests: `node tests/rules.test.js` checks the booping, graduating and winning rules in `boop.js`, saved steps, and editing the bed by hand; `tests/run.html` (served over http) drives the page, including switching turns, editing the bed, a game against MinnieMax, watching it play itself and a draw by repetition.
