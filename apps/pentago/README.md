# Pentago Helper

1. Go here: https://bracketdash.github.io/hatchlings/apps/pentago/
2. Play the game as normal: tap a square for your marble, then one of the arrows under the board to twist that block a quarter turn. The arrows sit in the same corners as the blocks they turn. Tap the marble again to take it back before you twist. Black goes first.
3. See the best next move: the square is ringed with a faint marble in it, and so are the block to twist and its arrow, with a forced win (and how soon) when MinnieMax can see one. Once your marble is down, the ringed arrow is the best twist for where you put it.
4. To match a game already in progress, tap Edit board, then tap squares to change them: empty, black, white. Tap Done when the board matches yours.
5. Switch whose turn it is at any time, adjust how far the AI looks ahead and undo moves.
6. Or play against MinnieMax: under "You play", choose Black or White, and MinnieMax plays the other side by itself, with no suggestions for you. Switch sides at any time, even mid-game, or choose Both to get the suggestions back. Undo Move takes back your last move and its reply. Choose Neither to watch MinnieMax play both sides, and pick how fast it moves: Slow, Normal or Fast.

The rules it plays by: five in a row wins, across, down or on a diagonal. A marble that makes five wins at once, with no twist. Otherwise the twist decides: five for one player wins for them, even when the other player made the twist; five for both is a draw, and so is a full board with no five.

The suggestions come from [MinnieMax](https://github.com/bracketdash/minnie-max), which assumes both players play their best, so the suggested move is the one that holds up against the strongest reply. Each turn has up to 288 moves (36 squares × 8 twists), so it looks 2 moves ahead by default: your move and every reply to it. Moves that leave the same board, such as twisting an empty block either way, are only thought about once. Beyond that it judges a board by the fives each player could still make, and how far along each one is. A suggestion comes within three seconds; ask it to look further and it shows the furthest it finished in that time.

Tests: `node tests/pentago.test.js` checks the twists, moves, wins, draws and twists that hand the other player the win, boards set by hand and old saves, checks every move's score against a plain search, takes wins and stops threats found in random games, and plays random games; `tests/run.html` (served over http) drives the page, including a game against MinnieMax and watching it play itself.
