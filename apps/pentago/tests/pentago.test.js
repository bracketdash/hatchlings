// Run with: node tests/pentago.test.js   (FUZZ=n for more random games)
"use strict";
const P = require("../pentago.js");
const { seeded } = require("../../../logic/random.js");

const { check, eq, done } = require("../../../tests/check.js").suite();

/** A board from six rows like "bb.w..". */
const B = (...rows) => rows.join("");
const S = (...rows) => P.stateFor(B(...rows));
const EMPTY_ROW = "......";

/* ---------- MinnieMax on its own: the app's search, with no page ---------- */
const MinnieMax = require("../../../logic/minnie-max.js");
const timer = global.setTimeout;
global.setTimeout = (fn, ms, ...args) => (ms ? timer(fn, ms, ...args) : setImmediate(fn, ...args));
const rules = {
  getMoves: ({ state, player }) => P.getMoves(state, player),
  getNextState: ({ state, player, move }) => P.getNextState(state, player, move),
  getStateScore: ({ state, player, movesRemaining }) => P.getStateScore(state, player, movesRemaining),
  isGameOver: ({ state }) => P.isOver(state),
  getStateKey: ({ state, player }) => state.b + player,
};
function search(state, player, movesAhead, extra = {}) {
  // Exactly movesAhead moves ahead, with no time limit, unless extra gives the effort a time.
  return new MinnieMax({ ...rules, maxMovesAhead: movesAhead, efforts: { medium: Infinity }, ...extra }).getScoredMoves(state, player);
}
/** Plain minimax with no pruning or memory, scoring as MinnieMax does. */
function plain(state, toMove, asker, depth) {
  const score = () => P.getStateScore(state, asker, depth) - P.getStateScore(state, P.other(asker), depth);
  if (depth === 0 || P.isOver(state)) return score();
  const moves = P.getMoves(state, toMove);
  if (!moves.length) return score();
  let best = toMove === asker ? -Infinity : Infinity;
  for (const m of moves) {
    const n = P.getNextState(state, toMove, m);
    const v = plain(n.state, n.player, asker, depth - 1);
    best = toMove === asker ? Math.max(best, v) : Math.min(best, v);
  }
  return best;
}
/** Every board one move can lead to, with the move. */
const outcomes = (state, player) => P.getMoves(state, player).map((m) => ({ m, next: P.getNextState(state, player, m).state }));
const winsNext = (state, player) => outcomes(state, player).some(({ next }) => next.w === P.symbolOf(player));

/** Random positions from random games, still going. */
function randomPositions(count, seed, minPlies, maxPlies) {
  const rand = seeded(seed);
  const out = [];
  while (out.length < count) {
    let state = P.initialState(), player = 1;
    const plies = minPlies + Math.floor(rand() * (maxPlies - minPlies + 1));
    for (let k = 0; k < plies && !P.isOver(state); k++) {
      const moves = P.getMoves(state, player);
      ({ state, player } = P.getNextState(state, player, moves[Math.floor(rand() * moves.length)]));
    }
    if (!P.isOver(state)) out.push({ state, player });
  }
  return out;
}

(async () => {
  /* ---------- twisting ---------- */
  const corner = P.place(P.initialState().b, 0, "b");
  eq("clockwise, the top left corner goes to the top right", P.twist(corner, 0, 1).indexOf("b"), 2);
  eq("counterclockwise, to the bottom left", P.twist(corner, 0, -1).indexOf("b"), 12);
  eq("the bottom right block turns too", P.twist(P.place(P.initialState().b, 21, "w"), 3, 1).indexOf("w"), 23);
  const busy = randomPositions(1, 9, 12, 12)[0].state.b;
  check("four quarter turns come back round", [0, 1, 2, 3].every((q) => P.twist(P.twist(P.twist(P.twist(busy, q, 1), q, 1), q, 1), q, 1) === busy));
  check("a turn and back changes nothing", [0, 1, 2, 3].every((q) => P.twist(P.twist(busy, q, 1), q, -1) === busy));
  check("only the twisted block moves", [0, 1, 2, 3].every((q) => {
    const t = P.twist(busy, q, 1);
    return [...busy].every((c, i) => P.blockOf(i) === q || t[i] === c);
  }));
  eq("the middle of a block stays put", P.twist(P.place(P.initialState().b, 7, "b"), 0, 1).indexOf("b"), 7);

  /* ---------- moves ---------- */
  eq("36 first moves: every twist of an empty block is the same", P.getMoves(P.initialState(), 1).length, 36);
  check("the middles of the blocks first", P.getMoves(P.initialState(), 1).slice(0, 4).map((m) => m.i).sort((a, b) => a - b).join() === "7,10,25,28");
  const one = P.getNextState(P.initialState(), 1, { i: 0, q: 0, d: 1 });
  eq("a move puts the marble down, then twists", [one.state.b.indexOf("b"), one.player], [2, 2]);
  check("a twist is needed when the marble doesn't win", !P.isLegal(P.initialState(), 1, { i: 0, q: -1, d: 0 }));
  check("and no square that's taken", !P.isLegal(one.state, 2, { i: 2, q: 0, d: 1 }));
  eq("and illegal moves change nothing", P.getNextState(one.state, 2, { i: 2, q: 0, d: 1 }).state, one.state);

  /* ---------- how a game ends ---------- */
  const four = S("bbbb..", "www...", EMPTY_ROW, EMPTY_ROW, EMPTY_ROW, EMPTY_ROW);
  const fifth = P.getMoves(four, 1).filter((m) => m.q === -1);
  eq("five as soon as the marble is down wins at once, with no twist", fifth.map((m) => m.i), [4]);
  eq("so it's the first move listed", P.getMoves(four, 1)[0], { i: 4, q: -1, d: 0 });
  eq("and wins", P.getNextState(four, 1, fifth[0]).state.w, "b");
  check("such a marble can't be twisted after", !P.isLegal(four, 1, { i: 4, q: 1, d: 1 }));
  eq("five down a column", S("b.....", "b.....", "b.....", "b.....", "b.....", "......").w, "b");
  eq("five on a diagonal", S("w.....", ".w....", "..w...", "...w..", "....w.", "......").w, "w");
  eq("four isn't enough", S("bbbb..", EMPTY_ROW, EMPTY_ROW, EMPTY_ROW, EMPTY_ROW, EMPTY_ROW).w, "");
  // White has three across the top; turning the top right block counterclockwise brings two more alongside.
  const handed = S("www..w", ".....w", "......", "......", "......", "......");
  const gift = outcomes(handed, 1).find(({ m, next }) => m.q === 1 && m.d === -1 && next.w === "w");
  check("a twist that makes five for the other player hands them the win", !!gift, gift);
  eq("five for both after a twist is a draw", P.resultOf(B("bbbbb.", "wwwww.", EMPTY_ROW, EMPTY_ROW, EMPTY_ROW, EMPTY_ROW)), "draw");
  const full = B("bbwwbb", "wwbbww", "bbwwbb", "wwbbww", "bbwwbb", "wwbbww");
  eq("a full board with no five is a draw", [P.hasFive(full, "b"), P.hasFive(full, "w"), P.resultOf(full)], [false, false, "draw"]);
  eq("no moves once the game is over", P.getMoves(P.stateFor(full), 1), []);

  /* ---------- boards set by hand, and saves ---------- */
  eq("garbage becomes a new board", P.normalize({ b: "nope" }), P.initialState());
  eq("null", P.normalize(null), P.initialState());
  eq("the result is worked out again", P.normalize({ b: B("bbbbb.", "......", "......", "......", "......", "......"), w: "" }).w, "b");
  eq("whose turn a board looks like", [P.playerToMove(P.initialState().b), P.playerToMove(one.state.b)], [1, 2]);

  /* ---------- the scorer ---------- */
  check("four in a line is worth more than three", P.promise(B("bbbb..", "", "", "", "", "").padEnd(36, "."), "b") > P.promise(B("bbb...", "", "", "", "", "").padEnd(36, "."), "b"));
  check("a line the other player is in is worth nothing", P.promise(B("bbbw..").padEnd(36, "."), "b") < P.promise(B("bbb...").padEnd(36, "."), "b"));
  eq("a win scores WIN plus the moves left", P.getStateScore({ b: full, w: "b" }, 1, 2), P.WIN + 2);
  eq("a draw scores nothing", P.getStateScore({ b: full, w: "draw" }, 1, 2), 0);

  /* ---------- MinnieMax against a plain search ---------- */
  let wrong = 0, firstWrong = null;
  const sample = randomPositions(8, 21, 4, 14);
  for (const { state, player } of sample) {
    const scored = await search(state, player, 2);
    const ok = scored.length === P.getMoves(state, player).length && scored.every(({ move, score }) => {
      const n = P.getNextState(state, player, move);
      return score === plain(n.state, n.player, player, 1);
    });
    if (!ok) { wrong++; firstWrong = firstWrong || { b: state.b, player }; }
  }
  eq("every move of " + sample.length + " random positions scored as a plain search does, 2 moves ahead", wrong, 0);
  if (firstWrong) console.log(firstWrong);

  /* ---------- tactics, from positions found in random games ---------- */
  // Wins that need a twist: no marble wins on its own, but some marble and twist do.
  const twistWins = randomPositions(400, 33, 10, 22).filter(({ state, player }) => {
    const all = outcomes(state, player);
    return !all.some(({ m }) => m.q === -1) && all.some(({ next }) => next.w === P.symbolOf(player));
  }).slice(0, 8);
  check("found positions where only a twist wins", twistWins.length >= 3, twistWins.length);
  let missed = 0;
  for (const { state, player } of twistWins) {
    const best = (await search(state, player, 2))[0];
    if (P.getNextState(state, player, best.move).state.w !== P.symbolOf(player) || P.outcome(best.score) !== "win") missed++;
  }
  eq("takes every win that needs a twist", missed, 0);
  // Threats: the other player could win next turn, and some move stops it.
  const threats = randomPositions(400, 44, 10, 22).filter(({ state, player }) => {
    const all = outcomes(state, player);
    if (all.some(({ next }) => next.w === P.symbolOf(player))) return false; // it could just win instead
    return winsNext(state, P.other(player)) && all.some(({ next }) => !next.w && !winsNext(next, P.other(player)));
  }).slice(0, 6);
  check("found positions with a threat to stop", threats.length >= 3, threats.length);
  let leaked = 0;
  for (const { state, player } of threats) {
    const best = (await search(state, player, 2))[0];
    const next = P.getNextState(state, player, best.move).state;
    if (next.w || winsNext(next, P.other(player))) leaked++;
  }
  eq("stops every threat it can", leaked, 0);

  /* ---------- the app's settings ---------- */
  let slowest = 0;
  for (const { state, player } of [{ state: P.initialState(), player: 1 }, ...randomPositions(4, 55, 6, 16)]) {
    const started = Date.now();
    await search(state, player, 2, { efforts: { medium: 3000 } });
    slowest = Math.max(slowest, Date.now() - started);
  }
  check("2 moves ahead is quick, from the start and mid-game", slowest < 3000, slowest);
  const started = Date.now();
  const deep = await search(randomPositions(1, 66, 8, 8)[0].state, 1, 4, { efforts: { medium: 300 } });
  check("asked to look further than there's time for, it answers in time with what it finished", Date.now() - started < 1500 && deep[0].depth >= 1 && deep[0].depth < 4, [Date.now() - started, deep[0].depth]);

  /* ---------- games ---------- */
  const rand = seeded(77);
  const games = Number(process.env.FUZZ) || 8;
  let lost = 0;
  for (let n = 0; n < games; n++) {
    const solverPlays = (n % 2) + 1;
    let state = P.initialState(), player = 1;
    while (!P.isOver(state)) {
      const moves = P.getMoves(state, player);
      const m = player === solverPlays ? (await search(state, player, 2))[0].move : moves[Math.floor(rand() * moves.length)];
      ({ state, player } = P.getNextState(state, player, m));
    }
    if (state.w !== P.symbolOf(solverPlays)) lost++;
  }
  eq("2 moves ahead, MinnieMax beats random play every time (" + games + " games)", lost, 0);

  done();
})();
