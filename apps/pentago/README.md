# Pentago Helper

1. Go here: https://bracketdash.github.io/hatchlings/apps/pentago/
2. Play the game as normal: tap a square for your marble, then one of the arrows under the board to twist that block a quarter turn. The arrows sit in the same corners as the blocks they turn. Tap the marble again to take it back before you twist. Black goes first.
3. See the best next move: the square is ringed with a faint marble in it, and so are the block to twist and its arrow, with a forced win (and how soon) when MinnieMax can see one. Once your marble is down, the ringed arrow is the best twist for where you put it.
4. To match a game already in progress, tap Edit board, then tap squares to change them: empty, black, white. Tap Done when the board matches yours.
5. Switch whose turn it is at any time, choose how hard the AI thinks (its effort) and undo moves.
6. Or play against MinnieMax: under "You play", choose P1 to play Black (who moves first) or P2 to play White, and MinnieMax plays the other side by itself, with no suggestions for you. Switch sides at any time, even mid-game, or choose Both to get the suggestions back. Undo Move takes back your last move and its reply. Choose Neither to watch MinnieMax play both sides.

The rules it plays by: five in a row wins, across, down or on a diagonal. A marble that makes five wins at once, with no twist. Otherwise the twist decides: five for one player wins for them, even when the other player made the twist; five for both is a draw, and so is a full board with no five.

The suggestions come from [MinnieMax](https://github.com/bracketdash/minnie-max), which assumes both players play their best, so the suggested move is the one that holds up against the strongest reply. Each turn has up to 288 moves (36 squares × 8 twists), so every move further ahead takes far longer, and it usually looks 2 or 3 moves ahead. Moves that leave the same board, such as twisting an empty block either way, are only thought about once. Beyond that it judges a board by the fives each player could still make, and how far along each one is. How far it looks is up to the effort you choose: Low, Medium (the default) or High gives it about half a second, 1 second or 4.6 seconds, and it looks as many moves ahead as it can in that time. Its own moves take that long too, so they're easy to follow.

Tests: `node tests/pentago.test.js` checks the twists, moves, wins, draws and twists that hand the other player the win, boards set by hand and old saves, checks every move's score against a plain search, takes wins and stops threats found in random games, and plays random games; `tests/run.html` (served over http) drives the page, including a game against MinnieMax and watching it play itself.
