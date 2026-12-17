# Battleship Helper

1. Go here: https://bracketdash.github.io/hatchlings/apps/battleship/
2. Fire at the ringed square in your game, then tap what happened: **Miss**, **Hit** or **Sunk**.
3. The helper works out where the rest of the fleet can still be and rings the next best shot, with the chance that it hits.
4. To fire somewhere else, or to fix a square you marked wrongly, tap that square first, then tap the result (or **Clear** to unmark it).
5. When a shot sinks a ship and more than one ship could be the one, pick which ship from the list.
6. Pick the rules you play by:
   - **Classic, 5 ships**: Carrier (5), Battleship (4), Cruiser (3), Submarine (3) and Destroyer (2). Ships may touch.
   - **Sea battle, 10 ships**: one of 4, two of 3, three of 2 and four of 1. Ships may not touch, not even at the corners.
   - **Ships may touch** changes that rule for either fleet, keeping the shots you've marked.
7. Turn on *Show the odds on every square* to see the chance of a hit on every open square.
8. Undo goes back a step; the game is saved in your browser until you start a new one.

On a keyboard, the arrow keys move between squares, and **M**, **H** and **S** mark a miss, a hit or a sunk ship.

## How the odds work

The helper builds thousands of random fleet layouts that fit everything you've marked: no ship on a miss, every hit covered, each sunk ship lying on hits that end at the shot that sank it. The odds on a square are the share of those layouts with a ship there. Hits that belong to a ship still afloat pull the odds toward the squares around them, so the advice switches from hunting to finishing off a wounded ship on its own.

Against random fleets it sinks the classic fleet in about 46 shots on average; firing at random takes about 95. The same marks always give the same advice.

Tests: `node tests/engine.test.js` checks the layouts against the marks and plays whole simulated games; `tests/run.html` (served over http) drives the page.
