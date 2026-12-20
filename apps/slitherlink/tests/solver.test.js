// Slitherlink Solver checks. Run with: node tests/solver.test.js
// The solver is checked against the rules, and against a plain search written
// here from scratch: a single loop is the edge of some set of squares, so on a
// small board it tries every set of squares and keeps the ones whose edge is
// one loop that fits the clues.
const { check, eq, section, done } = require("../../../tests/check.js").suite();
const S = require("../solver.js");
const PUZZLES = require("../puzzles.js");
const HLRandom = require("../../../logic/random.js");

const board = (text) => [...text].map((x) => (x === "." ? -1 : Number(x)));

/** The lines around a set of squares (a bit mask), as line numbers in the solver's order. */
function edgeOf(size, mask) {
  const inside = (r, c) => (r >= 0 && c >= 0 && r < size && c < size && (mask >> (r * size + c)) & 1 ? 1 : 0);
  const lines = [];
  let k = 0;
  for (let r = 0; r <= size; r++) for (let c = 0; c < size; c++, k++) if (inside(r - 1, c) !== inside(r, c)) lines.push(k);
  for (let r = 0; r < size; r++) for (let c = 0; c <= size; c++, k++) if (inside(r, c - 1) !== inside(r, c)) lines.push(k);
  return lines;
}

/** Is a set of lines one loop? Every dot has 0 or 2, and walking along it reaches every line. */
function isOneLoop(size, lines) {
  if (!lines.length) return false;
  const across = (size + 1) * size;
  const dotsOf = (k) => {
    if (k < across) { const r = Math.floor(k / size), c = k % size; return [r * (size + 1) + c, r * (size + 1) + c + 1]; }
    const j = k - across, r = Math.floor(j / (size + 1)), c = j % (size + 1);
    return [r * (size + 1) + c, (r + 1) * (size + 1) + c];
  };
  const byDot = new Map();
  for (const k of lines) for (const d of dotsOf(k)) byDot.set(d, [...(byDot.get(d) || []), k]);
  if ([...byDot.values()].some((list) => list.length !== 2)) return false;
  const seen = new Set([lines[0]]), todo = [lines[0]];
  while (todo.length) for (const d of dotsOf(todo.pop())) for (const k of byDot.get(d)) if (!seen.has(k)) { seen.add(k); todo.push(k); }
  return seen.size === lines.length;
}

/** The clue each square would have for this loop. */
function cluesFor(size, lines) {
  const on = new Set(lines), across = (size + 1) * size;
  return Array.from({ length: size * size }, (_, i) => {
    const r = Math.floor(i / size), c = i % size;
    return [r * size + c, (r + 1) * size + c, across + r * (size + 1) + c, across + r * (size + 1) + c + 1].filter((k) => on.has(k)).length;
  });
}

/** Every single loop on a board this size (tries every set of squares). */
const loopsCache = new Map();
function everyLoop(size) {
  if (!loopsCache.has(size)) {
    const list = [];
    for (let mask = 1; mask < 1 << (size * size); mask++) {
      const lines = edgeOf(size, mask);
      if (isOneLoop(size, lines)) list.push({ lines, clues: cluesFor(size, lines) });
    }
    loopsCache.set(size, list);
  }
  return loopsCache.get(size);
}

/** How many loops fit the clues (up to `cap`), by the plain search. */
function plainCount(size, cells, cap = 2) {
  let n = 0;
  for (const loop of everyLoop(size)) {
    if (cells.every((v, i) => v < 0 || v === loop.clues[i]) && ++n >= cap) break;
  }
  return n;
}

section("The rules", () => {
  // A loop round the middle square of a 3 × 3: each square beside it has one side on the loop.
  const ring = board(".1.1.1.1.");
  const middle = edgeOf(3, 1 << 4);
  check("a loop round one square fits a 1 on each side of it", S.check(3, ring, middle));
  check("the same loop doesn't fit a 2 beside it", !S.check(3, board(".2.1.1.1."), middle));
  check("two separate loops aren't one", !S.check(3, board("..."), [...edgeOf(3, 1), ...edgeOf(3, 1 << 8)].sort((a, b) => a - b)));
  check("a figure eight (two squares touching at a corner) isn't one loop", !S.check(3, board("........."), edgeOf(3, 1 | (1 << 4))));
  check("no lines at all isn't a loop", !S.check(3, ring, []));
  check("a line that isn't on the board", !S.check(3, ring, [999]));
  // The loop round the whole board fits those clues too: two answers.
  eq("the solver finds both answers, as the plain search does", [S.solveAll(3, ring, 5).length, plainCount(3, ring, 5)], [2, 2]);
  eq("four 3s on a 2 × 2 can't all be met", S.solveAll(2, board("3333"), 2).length, 0);
  eq("a 2 × 2 of 2s: the loop round the whole board", S.solve(2, board("2222")), edgeOf(2, 15));
  eq("an empty board has no single answer to give", S.solve(5, new Array(25).fill(-1)), null);
  eq("all 0s: no loop fits", S.solve(3, new Array(9).fill(0)), null);
});

section("Against a plain search", () => {
  // Boards with a few clues taken from a real loop (so some answer fits), and
  // fully random clues (which mostly have none). The solver must agree with the
  // plain search on how many answers there are (0, 1, or more), and any answer
  // it gives must keep every rule.
  const rng = HLRandom.seeded(11);
  let tried = 0, one = 0, none = 0, many = 0;
  for (const size of [3, 4]) {
    const loops = everyLoop(size);
    for (let t = 0; t < 250; t++) {
      let cells;
      if (t % 3) {
        const loop = loops[Math.floor(rng() * loops.length)];
        cells = loop.clues.map((v) => (rng() < 0.45 ? v : -1));
      } else {
        cells = Array.from({ length: size * size }, () => (rng() < 0.4 ? Math.floor(rng() * 4) : -1));
      }
      if (!cells.some((v) => v >= 0)) continue;
      tried++;
      const mine = S.solveAll(size, cells, 2);
      const plain = plainCount(size, cells, 2);
      if (mine.length !== plain || !mine.every((a) => S.check(size, cells, a))) {
        check(`board ${cells.join(",")}`, false, `solver ${mine.length}, plain ${plain}`);
        return;
      }
      if (plain === 0) none++; else if (plain === 1) one++; else many++;
    }
  }
  check(`the solver agrees on ${tried} boards`, tried > 400, tried);
  check("with some of each: no answer, one, and more than one", none > 20 && one > 20 && many > 20, `${none} ${one} ${many}`);
  eq("there are 2,000+ single loops on a 4 × 4 board", everyLoop(4).length > 2000, true);
});

section("The random puzzles", () => {
  for (const size of S.SIZES) {
    const list = PUZZLES[size];
    check(`plenty of ${size} × ${size} puzzles`, list && list.length >= 10, list && list.length);
    check(`${size} × ${size}: all different`, new Set(list).size === list.length);
    list.forEach((text, n) => {
      const name = `${size} × ${size} puzzle ${n + 1}`;
      const cells = board(text);
      check(`${name}: ${size * size} squares of . or 0 to 3`, cells.length === size * size && /^[.0-3]+$/.test(text));
      const t0 = Date.now();
      const answers = S.solveAll(size, cells, 2);
      const ms = Date.now() - t0;
      check(`${name}: solved, keeping every rule`, answers.length && S.check(size, cells, answers[0]) && isOneLoop(size, answers[0]));
      eq(`${name}: exactly one answer`, answers.length, 1);
      check(`${name}: quickly`, ms < 1000, ms);
    });
  }
});

section("The time limit", () => {
  // Seven 3s scattered on a 10 × 10: with no time limit the search runs on for minutes.
  const sparse = new Array(100).fill(-1);
  for (const i of [4, 33, 38, 52, 67, 76, 85]) sparse[i] = 3;
  const t0 = Date.now();
  const got = S.solveAll(10, sparse, 2, 500);
  const ms = Date.now() - t0;
  check("given a time limit, it stops and says so", got.gaveUp === true && ms < 1500, `${ms} ms`);
  eq("a quick one finishes and says so", S.solveAll(5, board(PUZZLES[5][0]), 2, 2000).gaveUp, false);
});

done();
