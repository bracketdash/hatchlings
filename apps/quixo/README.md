# Quixo Helper

1. Go here: https://bracketdash.github.io/hatchlings/apps/quixo/
2. Play the game as normal: tap a cube on the edge, then the arrow where it goes back in.
3. See the best next move highlighted: the cube to take and the arrow to push it in at.
4. To match a game already in progress, tap Edit board, tap cubes to cycle them between blank, X and O, then tap Done.
5. Switch whose turn it is at any time, adjust how long the AI thinks and undo moves.
6. Or play against MinnieMax: under "You play", choose P1 to play X (who moves first) or P2 to play O, and MinnieMax plays the other side by itself, with no suggestions for you. Switch sides at any time, even mid-game, or choose Both to get the suggestions back. Undo Move takes back your last move and its reply. Choose Neither to watch MinnieMax play both sides.

The suggestions come from [MinnieMax](https://github.com/bracketdash/minnie-max), which assumes both players play their best, so the suggested move is the one that holds up against the strongest reply. How far it looks is up to the effort you choose: Low, Medium (the default) or High gives it about half a second, 1 second or 4.6 seconds, and it looks as many moves ahead as it can in that time. Its own moves take that long too, so they're easy to follow. If the search ever fails, it falls back to a quicker suggestion that still takes a win and avoids handing one over.

Tests: `node tests/quixo.test.js` checks the moves, wins and the look-ahead, and plays random games; `tests/run.html` (served over http) drives the page, including a game against MinnieMax and watching it play itself.
