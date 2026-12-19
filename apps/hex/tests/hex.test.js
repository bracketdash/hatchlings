// Run with: node tests/hex.test.js   (FUZZ=n for more random games)
"use strict";
const H = require("../hex.js");
const { seeded } = require("../../../logic/random.js");

const { check, eq, section, done } = require("../../../tests/check.js").suite();

/** A board from its rows, top first, like "r..b.". Rows may be spaced for reading. */
const B = (...rows) => {
  const b = rows.join("").replace(/\s/g, "");
  return H.stateFor(b, Math.round(Math.sqrt(b.length)), true);
};
/** Any size, for the tests: the rules work on any n, though the page offers 5 to 11. */
const empty = (n, swap = true) => ({ n, b: ".".repeat(n * n), swap, w: "" });

/* ---------- MinnieMax on its own: the app's search, with no page ---------- */
const MinnieMax = require("../../../logic/minnie-max.js");
// Before each search MinnieMax waits one timer tick, so a page can show its thinking orb.
// Here a zero-delay timer runs right away instead, as this file runs many searches.
const timer = global.setTimeout;
global.setTimeout = (fn, ms, ...args) => (ms ? timer(fn, ms, ...args) : setImmediate(fn, ...args));
const rules = {
  getMoves: ({ state, player }) => H.getMoves(state, player),
  getNextState: ({ state, player, move }) => H.getNextState(state, player, move),
  getStateScore: ({ state, player, movesRemaining }) => H.getStateScore(state, player, movesRemaining),
  isGameOver: ({ state }) => H.isOver(state),
  getStateKey: ({ state, player }) => state.b + player + (state.swap ? "s" : ""),
};
function search(state, player, movesAhead) {
  return new MinnieMax({ ...rules, maxMovesAhead: movesAhead, efforts: { medium: Infinity } }).getScoredMoves(state, player);
}

/** Plain game-tree search with no pruning: the slow, obviously right answer. +1 win, -1 loss. */
function truth(state, player, memo) {
  const key = state.b + player;
  if (memo.has(key)) return memo.get(key);
  let v;
  if (state.w) v = state.w === H.symbolOf(player) ? 1 : -1;
  else {
    v = -Infinity;
    for (const m of H.getMoves(state, player)) {
      const nx = H.getNextState(state, player, m);
      const sub = truth(nx.state, nx.player, memo);
      v = Math.max(v, nx.player === player ? sub : -sub);
    }
  }
  memo.set(key, v);
  return v;
}

/** Joined edges, the slow way: flood from one edge over every stone of that color. */
function joinedSlow(n, b, s) {
  const start = [];
  for (let i = 0; i < n * n; i++) {
    const k = s === "r" ? Math.floor(i / n) : i % n;
    if (b[i] === s && k === 0) start.push(i);
  }
  const seen = new Set(start);
  const stack = start.slice();
  while (stack.length) {
    const i = stack.pop();
    const r = Math.floor(i / n), c = i % n;
    if ((s === "r" ? r : c) === n - 1) return true;
    for (const [dr, dc] of [[-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0]]) {
      const rr = r + dr, cc = c + dc;
      if (rr < 0 || cc < 0 || rr >= n || cc >= n) continue;
      const j = rr * n + cc;
      if (b[j] === s && !seen.has(j)) { seen.add(j); stack.push(j); }
    }
  }
  return false;
}

(async () => {
  section("The board", () => {
    eq("sizes offered", H.SIZES, [5, 7, 9, 11]);
    const s = H.initialState();
    eq("a new game: 7 × 7, empty, swap rule on, nobody winning", [s.n, s.b, s.swap, s.w], [7, ".".repeat(49), true, ""]);
    eq("any size offered", H.SIZES.map((n) => H.initialState(n).b.length), [25, 49, 81, 121]);
    eq("a size not offered falls back to 7", H.initialState(6).n, 7);
    eq("the swap rule can start off", H.initialState(5, false).swap, false);
    eq("a middle hex has six neighbors", H.neighbors(5, 12).slice().sort((a, b) => a - b), [7, 8, 11, 13, 16, 17]);
    eq("the obtuse corners have three, the sharp ones two", [0, 4, 20, 24].map((i) => H.neighbors(5, i).length), [2, 3, 3, 2]);
    check("neighbors go both ways", H.SIZES.every((n) => Array.from({ length: n * n }, (_, i) => i).every((i) => H.neighbors(n, i).every((j) => H.neighbors(n, j).includes(i)))));
    eq("moves start in the middle", H.getMoves(H.initialState(5), 1).slice(0, 7), [12, 7, 8, 11, 13, 16, 17]);
    eq("every empty hex is a move", H.getMoves(H.initialState(9), 1).length, 81);
  });

  section("Joining the edges", () => {
    const red = B("..r..", ".r...", ".r...", "r....", "r....");
    eq("red joins top to bottom", [red.w, H.winningPath(5, red.b, "r")], ["r", [2, 6, 11, 15, 20]]);
    const blue = B(".....", ".....", "bbbbb", ".....", ".....");
    eq("blue joins left to right", blue.w, "b");
    eq("a straight row doesn't join red's edges", H.winningPath(5, blue.b, "r"), null);
    const bend = B("....b", "...b.", "..b..", ".b...", "b....");
    eq("blue's anti-diagonal is a chain: each step touches the next", bend.w, "b");
    const gap = B("r....", "r....", ".....", "r....", "r....");
    eq("a gap breaks the chain", gap.w, "");
    const zig = B("r....", ".r...", "..r..", "...r.", "....r");
    eq("red's main diagonal is not a chain: those hexes don't touch", zig.w, "");
    const play = H.getNextState(B("r....", "r....", ".....", "r....", "r...."), 1, 10);
    eq("filling the gap wins on the move", [play.state.w, play.player], ["r", 2]);
    check("after a win, nothing more can be played", H.getMoves(play.state, 2).length === 0 && H.getNextState(play.state, 2, 11).state === play.state);
  });

  section("Moves", () => {
    const s = H.getNextState(H.initialState(5), 1, 6);
    eq("a stone goes where it's played, and the turn passes", [s.state.b[6], s.player], ["r", 2]);
    eq("a taken hex can't be played", H.getNextState(s.state, 2, 6).state, s.state);
    eq("nor one off the board", H.getNextState(s.state, 2, 25).state, s.state);
  });

  section("The swap rule", () => {
    const one = H.getNextState(H.initialState(5), 1, 3).state;
    check("blue may swap red's first stone", H.canSwap(one, 2) && H.getMoves(one, 2)[0] === H.SWAP);
    const swapped = H.getNextState(one, 2, H.SWAP);
    eq("it becomes a blue stone at its mirror image, and red moves", [swapped.state.b.indexOf("b"), H.stones(swapped.state.b), swapped.player], [15, 1, 1]);
    check("red can't swap back", !H.canSwap(swapped.state, 1) && !H.getMoves(swapped.state, 1).includes(H.SWAP));
    const later = H.getNextState(swapped.state, 1, 12).state;
    check("nor can blue swap later on", !H.canSwap(later, 2));
    check("not with the rule off", !H.canSwap(H.getNextState(H.initialState(5, false), 1, 3).state, 2));
    check("not on red's turn", !H.canSwap(one, 1));
    eq("a swap that isn't allowed changes nothing", H.getNextState(H.initialState(5), 1, H.SWAP).state.b, ".".repeat(25));
    eq("a stone on the long diagonal stays put, turning blue", H.getNextState(H.getNextState(H.initialState(5), 1, 12).state, 2, H.SWAP).state.b.indexOf("b"), 12);
  });

  section("Saved games", () => {
    eq("nothing saved: a new game", H.normalize(null), H.initialState());
    eq("a broken board: a new game of that size", H.normalize({ n: 5, b: "zz", swap: false }), H.initialState(5, false));
    eq("an unknown size: 7 × 7", H.normalize({ n: 4, b: ".".repeat(16) }).n, 7);
    eq("a good save keeps its board, with the winner worked out again", H.normalize({ n: 5, b: "..r...r....r...r....r....", swap: true, w: "" }).w, "r");
  });

  section("Scoring", () => {
    const s = H.initialState(7);
    eq("an empty board: each side needs a stone in every row", [H.routes(s, "r").need, H.routes(s, "b").need], [7, 7]);
    const mid = H.getNextState(s, 1, 24).state;
    check("a stone in the middle helps red and hinders blue", H.routes(mid, "r").need === 6 && H.promise(mid, "r") > H.promise(mid, "b"));
    const cut = B("bbbb.", ".....", ".....", ".....", ".....");
    eq("a wall still leaves red a way round", H.routes(cut, "r").need, 5);
    const sealed = B("bbbbb", ".....", ".....", ".....", ".....");
    eq("blue has won, and red has no route", [sealed.w, H.routes(sealed, "r").need], ["b", Infinity]);
    eq("a win scores WIN plus the moves left", H.getStateScore(sealed, 2, 3), H.WIN + 3);
    eq("a loss scores nothing", H.getStateScore(sealed, 1, 3), 0);
    check("short of a win, scores stay well below WIN", H.promise(H.initialState(11), "r") < H.WIN);
    eq("outcomes", [H.outcome(H.WIN + 2), H.outcome(-H.WIN - 1), H.outcome(500)], ["win", "lose", "even"]);
  });

  await section("MinnieMax against a plain search", async () => {
    // 3 × 3 to the end of the game: every move's true result.
    for (const swap of [false, true]) {
      const start = empty(3, swap);
      const memo = new Map();
      const scored = await search(start, 1, 10);
      const truths = scored.map((m) => {
        const nx = H.getNextState(start, 1, m.move);
        return -truth(nx.state, nx.player, memo);
      });
      eq(`3 × 3${swap ? " with the swap rule" : ""}: each move's result matches`, scored.map((m) => H.outcome(m.score) === "win" ? 1 : -1), truths);
    }
    eq("without the swap rule, red wins from the middle of 3 × 3", (await search(empty(3, false), 1, 10))[0].move, 4);
    // Random 4 × 4 positions near the end.
    const rnd = seeded(7);
    let tried = 0, agree = 0;
    for (let k = 0; k < 40; k++) {
      let state = empty(4, false), player = 1;
      for (let m = 0; m < 9 && !state.w; m++) {
        const moves = H.getMoves(state, player);
        ({ state, player } = H.getNextState(state, player, moves[Math.floor(rnd() * moves.length)]));
      }
      if (state.w) continue;
      tried++;
      const best = (await search(state, player, 16))[0];
      const memo = new Map();
      const want = truth(state, player, memo);
      if ((H.outcome(best.score) === "win") === (want === 1)) agree++;
    }
    check(`4 × 4 endgames: the right result every time (${tried} positions)`, tried > 20 && agree === tried, [agree, tried]);
    const threat = B("r....", "r....", ".....", "r....", "r....");
    const answer = (await search({ ...threat, swap: false }, 2, 2))[0];
    eq("blue blocks the one gap in red's chain", answer.move, 10);
  });

  section("Random games", () => {
    const fuzz = Number(process.env.FUZZ) || 300;
    const rnd = seeded(11);
    let ok = 0, both = 0;
    for (let g = 0; g < fuzz; g++) {
      const n = H.SIZES[g % 4];
      let state = H.initialState(n, g % 2 === 0), player = 1;
      let moves = 0;
      while (!state.w && moves < n * n + 2) {
        const list = H.getMoves(state, player);
        ({ state, player } = H.getNextState(state, player, list[Math.floor(rnd() * list.length)]));
        moves++;
      }
      // Fill what's left: a full board always has exactly one winner.
      const full = state.b.replace(/\./g, () => (rnd() < 0.5 ? "r" : "b"));
      const r = joinedSlow(n, full, "r"), b = joinedSlow(n, full, "b");
      if (r !== b) ok++;
      else both++;
      if (state.w && joinedSlow(n, state.b, state.w) && H.winningPath(n, state.b, state.w)) ok++;
    }
    check(`every game ends with a winner, and every full board has exactly one (${fuzz} games)`, ok === fuzz * 2 && both === 0, [ok, both]);
  });

  done();
})();
