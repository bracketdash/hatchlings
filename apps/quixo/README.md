# Quixo Helper

1. Go here: https://bracketdash.github.io/hatchlings/apps/quixo/
2. Play the game as normal: tap a cube on the edge, then the arrow where it goes back in.
3. See the best next move highlighted: the cube to take and the arrow to push it in at.
4. To match a game already in progress, tap Edit board, tap cubes to cycle them between blank, X and O, then tap Done.
5. Switch whose turn it is at any time, adjust how long the AI thinks and undo moves.
6. Or play against MinnieMax: under "You play", choose X or O, and MinnieMax plays the other side by itself, with no suggestions for you. Switch sides at any time, even mid-game, or choose Both to get the suggestions back. Undo Move takes back your last move and its reply. Choose Neither to watch MinnieMax play both sides, and pick how fast it moves: Slow, Normal or Fast.

The suggestions come from [MinnieMax](https://github.com/bracketdash/minnie-max), which assumes both players play their best, so the suggested move is the one that holds up against the strongest reply. It looks 4 moves ahead by default. A suggestion comes within three seconds: if looking that far would take longer, it suggests the best move it found looking less far ahead, and says how far that was. If the search ever fails, it falls back to a quicker suggestion that still takes a win and avoids handing one over.

Tests: `node tests/quixo.test.js` checks the moves, wins and the look-ahead, and plays random games; `tests/run.html` (served over http) drives the page, including a game against MinnieMax and watching it play itself.
