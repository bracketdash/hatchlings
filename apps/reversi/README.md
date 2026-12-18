# Reversi Helper

1. Go here: https://bracketdash.github.io/hatchlings/apps/reversi/
2. Play the game as normal: tap a square to put a disc down there. Small dots mark the squares you can play, the ones that close in a line of the other color. Black goes first, and the count of each color shows under the board.
3. See the best next move: a faint, ringed disc shows where, with a forced win (and how soon) when MinnieMax can see one.
4. When a player has nowhere to play, a Pass button appears; tap it and the other player moves again. The game ends when neither can move, and most discs wins.
5. To match a game already in progress, tap Edit board, then tap squares to change them: empty, black, white. Tap Done when the board matches yours.
6. Switch whose turn it is at any time, adjust how far the AI looks ahead and undo moves.
7. Or play against MinnieMax: under "You play", choose Black or White, and MinnieMax plays the other side by itself, with no suggestions for you. Switch sides at any time, even mid-game, or choose Both to get the suggestions back. Undo Move takes back your last move and its reply. Choose Neither to watch MinnieMax play both sides, and pick how fast it moves: Slow, Normal or Fast.

Also called Othello, which is the same game with a fixed start: the four middle discs crossed, as here.

The suggestions come from [MinnieMax](https://github.com/bracketdash/minnie-max), which assumes both players play their best, so the suggested move is the one that holds up against the strongest reply. It looks 6 moves ahead by default, and near the end of a game that's often enough to see it all the way through. Short of the end it judges a board by where each player's discs are and how many moves they have: corners can never be flipped, so they're worth the most, and the squares next to an empty corner the least, since they tend to give it away. A suggestion comes within three seconds, looking as far as it can in that time.

Tests: `node tests/reversi.test.js` checks the start, flips in every direction, every move of random games against a plain copy of the rules, passing, the end and draws, boards set by hand and old saves, the scorer, every move's score against a plain search, and endgames against perfect play, and plays random games; `tests/run.html` (served over http) drives the page, including a game against MinnieMax and watching it play itself.
