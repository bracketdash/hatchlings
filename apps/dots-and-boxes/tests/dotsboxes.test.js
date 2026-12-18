// Run with: node tests/dotsboxes.test.js   (FUZZ=n for more random games)
"use strict";
const D = require("../dotsboxes.js");
const { seeded } = require("../../../logic/random.js");

const { check, eq, done } = require("../../../tests/check.js").suite();

const FUZZ = Number(process.env.FUZZ) || 40;
/** Draw lines in order from the start, as the game would. */
function playLines(lines, state = D.initialState(), player = 1) {
  for (const line of lines) ({ state, player } = D.getNextState(state, player, line));
  return { state, player };
}
/** A board with these lines drawn and no owners worked out yet. */
const linesOn = (...lines) => { const l = Array(24).fill("0"); for (const i of lines) l[i] = "1"; return l.join(""); };

/* ---------- the board ---------- */
eq("24 lines and 9 boxes", [D.LINES, D.BOXES], [24, 9]);
eq("box 0's sides: the top two lines across, and the first two down", D.SIDES[0], [0, 3, 12, 13]);
eq("box 8's sides", D.SIDES[8], [8, 11, 22, 23]);
check("every line borders one or two boxes, and each box has four lines", D.BOXES_OF.every((b) => b.length === 1 || b.length === 2) && D.SIDES.every((s) => new Set(s).size === 4));
eq("an edge line borders one box, an inside line two", [D.BOXES_OF[0], D.BOXES_OF[4], D.BOXES_OF[13]], [[0], [1, 4], [0, 1]]);

/* ---------- moves ---------- */
const start = D.initialState();
eq("a new game: no lines, no owners", start, { l: "0".repeat(24), o: "........." });
eq("every line can be drawn", D.getMoves(start).slice().sort((a, b) => a - b), Array.from({ length: 24 }, (_, i) => i));
let s = playLines([0]);
eq("a line that finishes nothing passes the turn", [s.state.l[0], s.player], ["1", 2]);
s = playLines([0, 12, 3]);
eq("three sides of box 0 drawn", D.sidesDrawn(s.state.l, 0), 3);
eq("the fourth side is offered first", D.getMoves(s.state)[0], 13);
s = playLines([13], s.state, s.player);
eq("drawing it wins the box for the player who drew it: blue, after red, blue, red", s.state.o[0], "b");
eq("and they move again", s.player, 2);
const before = playLines([0, 12, 3]).state;
eq("drawing a line that's drawn does nothing", D.getNextState(before, 1, 0), { state: before, player: 1 });
// One line that finishes two boxes at once.
s = { state: D.stateFor(linesOn(0, 1, 3, 4, 12, 14, 15)), player: 2 };
eq("the middle line between two three-sided boxes finishes both", D.finishes(s.state.l, 13), 2);
s = playLines([13], s.state, s.player);
eq("both go to the player who drew it", [s.state.o.slice(0, 2), s.player], ["bb", 2]);
s = playLines([0, 12]);
check("a line that would leave a box with three sides comes after the safe ones", D.getMoves(s.state).indexOf(3) > D.getMoves(s.state).indexOf(23));

/* ---------- the end ---------- */
const full = D.stateFor("1".repeat(24), "rrrrrbbbb");
eq("every line drawn: the game is over, and it has no moves", [D.isOver(full), D.getMoves(full)], [true, []]);
eq("most boxes wins", [D.winner(full), D.winner(D.stateFor("1".repeat(24), "bbbbbrrrr"))], ["r", "b"]);
eq("no winner while lines are left", D.winner(start), "");
eq("a win scores WIN plus the moves left, for the winner only", [D.getStateScore(full, 1, 3), D.getStateScore(full, 2, 3)], [1003, 0]);
eq("before the end, the boxes each player has", D.getStateScore(D.stateFor(linesOn(0, 3, 12, 13), "r........"), 1, 0), 1);
eq("outcomes", [D.outcome(1001), D.outcome(-1001), D.outcome(3)], ["win", "lose", "even"]);

/* ---------- boards set by hand, and old saves ---------- */
eq("a finished box keeps the owner it was given", D.stateFor(linesOn(0, 3, 12, 13), "b........").o, "b........");
eq("one with no owner is red's", D.stateFor(linesOn(0, 3, 12, 13)).o, "r........");
eq("an unfinished box has no owner, whatever it was given", D.stateFor(linesOn(0, 3, 12), "b........").o, ".........");
eq("a broken save starts fresh", [D.normalize(null), D.normalize({ l: "2".repeat(24), o: "........." }), D.normalize({ l: "0".repeat(24) })], [start, start, start]);
const odd = { l: linesOn(0, 3, 12), o: "r........" };
eq("a save with an owner for an unfinished box is put right", D.normalize(odd).o, ".........");

/* ---------- random games, checked against a plain count ---------- */
const random = seeded(7);
let bad = [];
for (let game = 0; game < FUZZ; game++) {
  let state = D.initialState(), player = 1, moves = 0;
  while (!D.isOver(state)) {
    const moves_ = D.getMoves(state);
    const line = moves_[Math.floor(random() * moves_.length)];
    const was = state;
    ({ state, player } = D.getNextState(state, player, line));
    moves++;
    // Each finished box (all four sides drawn) has an owner, and every other box has none.
    for (let box = 0; box < 9; box++) {
      const finished = D.SIDES[box].every((i) => state.l[i] === "1");
      if (finished !== (state.o[box] !== ".")) bad.push(`game ${game}: box ${box}`);
      if (was.o[box] !== "." && was.o[box] !== state.o[box]) bad.push(`game ${game}: box ${box} changed hands`);
    }
  }
  if (moves !== 24) bad.push(`game ${game}: ${moves} moves`);
  if (D.count(state.o, "r") + D.count(state.o, "b") !== 9) bad.push(`game ${game}: not every box owned`);
}
eq(`${FUZZ} random games: every box is owned once it's finished, by whoever finished it, and never changes hands`, bad, []);

/* ---------- MinnieMax on its own: the app's search, with no page ---------- */
const MinnieMax = require("../../../logic/minnie-max.js");
// Before each search MinnieMax waits one timer tick, so a page can show its thinking orb.
// Here a zero-delay timer runs right away instead, as this file runs many searches.
const timer = global.setTimeout;
global.setTimeout = (fn, ms, ...args) => (ms ? timer(fn, ms, ...args) : setImmediate(fn, ...args));
const rules = {
  getMoves: ({ state }) => D.getMoves(state),
  getNextState: ({ state, player, move }) => D.getNextState(state, player, move),
  getStateScore: ({ state, player, movesRemaining }) => D.getStateScore(state, player, movesRemaining),
  isGameOver: ({ state }) => D.isOver(state),
  getStateKey: ({ state, player }) => state.l + state.o + player,
};
// Exactly movesAhead moves ahead, with no time limit.
const search = (state, player, movesAhead) => new MinnieMax({ ...rules, maxMovesAhead: movesAhead, efforts: { medium: Infinity } }).getScoredMoves(state, player);

/** A plain search to the end of the game: can `player` (to move) win from here? */
function canWin(state, player) {
  if (D.isOver(state)) return D.winner(state) === D.symbolOf(player);
  for (let line = 0; line < 24; line++) {
    if (state.l[line] === "1") continue;
    const next = D.getNextState(state, player, line);
    const wins = next.player === player ? canWin(next.state, player) : !canWin(next.state, next.player);
    if (wins) return true;
  }
  return false;
}

(async () => {
  // Endgames: random games played until 9 lines are left, then searched to the end.
  const endgames = seeded(11);
  const wrong = [];
  for (let game = 0; game < 30; game++) {
    let state = D.initialState(), player = 1;
    while (state.l.split("0").length - 1 > 9) {
      const moves = D.getMoves(state);
      ({ state, player } = D.getNextState(state, player, moves[Math.floor(endgames() * moves.length)]));
    }
    const best = (await search(state, player, 9))[0];
    const truth = canWin(state, player);
    if ((best.score >= D.WIN) !== truth) wrong.push({ game, l: state.l, o: state.o, player, score: best.score, truth });
    // And its best move really does keep the win (or a plain search finds no win either way).
    const next = D.getNextState(state, player, best.move);
    const keeps = next.player === player ? canWin(next.state, player) : !canWin(next.state, next.player);
    if (keeps !== truth) wrong.push({ game, move: best.move, keeps, truth });
  }
  eq("30 endgames: MinnieMax finds a win exactly when a plain search to the end does, and its best move keeps it", wrong, []);

  const first = await search(D.initialState(), 1, 4);
  check("from the start it suggests a line that gives nothing away", !D.givesAway(D.initialState().l, first[0].move), first[0]);
  const takeIt = playLines([0, 12, 3]);
  eq("with a box to take and nothing to lose by it, it takes the box", (await search(takeIt.state, takeIt.player, 4))[0].move, 13);

  done();
})();
