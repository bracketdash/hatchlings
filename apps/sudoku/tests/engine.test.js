// Sudoku Solver engine checks. Run with: node tests/engine.test.js
"use strict";
const S = require("../engine.js");
const HLRandom = require("../../../logic/random.js");

let passed = 0, failed = 0;
function check(name, ok, detail) {
  if (ok) passed++;
  else { failed++; console.log("FAIL " + name + (detail !== undefined ? ": " + JSON.stringify(detail) : "")); }
}
const eq = (name, got, want) => check(name, JSON.stringify(got) === JSON.stringify(want), { got, want });
const bit = (d) => 1 << d;
const at = (L, r, c) => (r - 1) * L.size + (c - 1);

/** True if every unit of the layout holds each number once. */
function valid(L, grid) {
  return grid.every((v) => v >= 1 && v <= L.size) &&
    L.units.every((u) => new Set(u.cells.map((c) => grid[c])).size === L.size);
}

const L9 = S.layout(9);
const EASY = S.parse("53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79", 9);
const EASY_ANSWER = S.parse("534678912672195348198342567859761423426853791713924856961537284287419635345286179", 9);
const HARD = S.parse("8..........36......7..9.2...5...7.......457.....1...3...1....68..85...1..9....4..", 9);

/* ---------- the board ---------- */
eq("units on a 9 × 9", L9.units.length, 27);
eq("with diagonals", S.layout(9, { diagonal: true }).units.length, 29);
eq("with extra boxes", S.layout(9, { windows: true }).units.length, 31);
eq("with both", S.layout(9, { diagonal: true, windows: true }).units.length, 33);
eq("extra boxes are 9 × 9 only", S.layout(6, { windows: true }).units.length, 18);
eq("a 4 × 4", S.layout(4).units.length, 12);
eq("an unknown size is 9 × 9", S.layout(7).size, 9);
check("layouts are cached", S.layout(9, {}) === L9);
eq("peers on a 9 × 9", L9.peers[0].length, 20);
eq("a corner square sees its diagonal too", S.layout(9, { diagonal: true }).peers[0].length, 26);
eq("the centre sees both diagonals", S.layout(9, { diagonal: true }).peers[40].length, 32);
{
  const L6 = S.layout(6);
  const boxes = L6.units.filter((u) => u.kind === "box");
  eq("6 × 6 boxes are 3 wide and 2 tall", boxes[0].cells, [0, 1, 2, 6, 7, 8]);
  eq("the second 6 × 6 box", boxes[1].cells, [3, 4, 5, 9, 10, 11]);
  eq("the last 6 × 6 box", boxes[5].cells, [27, 28, 29, 33, 34, 35]);
}
{
  const W = S.layout(9, { windows: true }).units.filter((u) => u.kind === "window");
  eq("the first extra box", W[0].cells, [10, 11, 12, 19, 20, 21, 28, 29, 30]);
  eq("the last extra box", W[3].cells, [50, 51, 52, 59, 60, 61, 68, 69, 70]);
}
check("boxes come first in scanning order", L9.units[L9.order[0]].kind === "box" && L9.units[L9.order[9]].kind === "row");

/* ---------- reading puzzles ---------- */
eq("dots for blanks", S.parse("1...2...3...4...", 4), [1, 0, 0, 0, 2, 0, 0, 0, 3, 0, 0, 0, 4, 0, 0, 0]);
eq("zeros, dashes and line breaks", S.parse("10-0\n0200\n00_3\n000*", 4), [1, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0, 3, 0, 0, 0, 0]);
eq("spaces as blanks when nothing else marks them", S.parse("1   2   3   4   ", 4), [1, 0, 0, 0, 2, 0, 0, 0, 3, 0, 0, 0, 4, 0, 0, 0]);
eq("spaces between marks are ignored", S.parse("1 . . . 2 . . . 3 . . . 4 . . .", 4), [1, 0, 0, 0, 2, 0, 0, 0, 3, 0, 0, 0, 4, 0, 0, 0]);
eq("a grid drawn with bars", S.parse("|1.|..|\n|..|2.|\n+--+--+\n|..|.3|\n|4.|..|", 4), [1, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 3, 4, 0, 0, 0]);
eq("the wrong length", S.parse("123", 4), null);
eq("a number too big for the board", S.parse("5...............", 4), null);

/* ---------- candidates and clashes ---------- */
{
  const cand = S.candidates(L9, EASY);
  eq("a filled square has no candidates", cand[0], 0);
  eq("row 1, column 3 can be 1, 2 or 4", S.digitsOf(cand[2]), [1, 2, 4]);
  eq("no clashes in a good puzzle", S.conflicts(L9, EASY), []);
  const bad = EASY.slice();
  bad[2] = 5;
  const found = S.conflicts(L9, bad);
  check("a clash in a row and a box", found.some((f) => L9.units[f.unit].kind === "row" && f.digit === 5) &&
    found.some((f) => L9.units[f.unit].kind === "box"), found);
  eq("the clashing squares", found[0].cells, [0, 2]);
  const diag = S.emptyGrid(L9);
  diag[0] = 4; diag[80] = 4;
  eq("clashes on a diagonal only count with that rule", [S.conflicts(L9, diag).length, S.conflicts(S.layout(9, { diagonal: true }), diag).length], [0, 1]);
}

/* ---------- search ---------- */
{
  const r = S.solve(L9, EASY);
  eq("one answer", r.count, 1);
  eq("the right answer", r.solution, EASY_ANSWER);
  check("the hard one too", S.solve(L9, HARD).count === 1 && valid(L9, S.solve(L9, HARD).solution));
  eq("an empty board has many answers", S.solve(L9, S.emptyGrid(L9)).count, 2);
  eq("limit 1 stops at the first", S.solve(L9, S.emptyGrid(L9), { limit: 1 }).count, 1);
  const bad = EASY.slice();
  bad[2] = 5;
  eq("a clash has no answer", S.solve(L9, bad).count, 0);
  const stuck = EASY.slice();
  stuck[2] = 2; // fits its row, column and box, but leads nowhere
  eq("a wrong number with no clash has no answer", S.solve(L9, stuck).count, 0);
  check("a search can give up", S.solve(L9, S.emptyGrid(L9), { limit: 1000, maxNodes: 50 }).gaveUp);
  const X = S.layout(9, { diagonal: true, windows: true });
  check("search keeps the extra rules", valid(X, S.solve(X, S.emptyGrid(X), { limit: 1 }).solution));
  const r1 = S.solve(L9, S.emptyGrid(L9), { limit: 1, rng: HLRandom.seeded(5) }).solution;
  const r2 = S.solve(L9, S.emptyGrid(L9), { limit: 1, rng: HLRandom.seeded(5) }).solution;
  const r3 = S.solve(L9, S.emptyGrid(L9), { limit: 1, rng: HLRandom.seeded(6) }).solution;
  check("random fills repeat with a seed and differ without", JSON.stringify(r1) === JSON.stringify(r2) && JSON.stringify(r1) !== JSON.stringify(r3));
}

/* ---------- techniques, one at a time ---------- */
{
  const T = S.techniques;
  const blank = () => ({ g: S.emptyGrid(L9), cand: new Array(81).fill(L9.all) });

  // Box 1 has its 3 only in row 1: no other square in row 1 can be 3.
  let { g, cand } = blank();
  for (const c of [9, 10, 11, 18, 19, 20]) cand[c] &= ~bit(3);
  let e = T.locked(L9, g, cand);
  check("locked: found", e && e.kind === "locked" && e.digit === 3, e);
  eq("locked: from the box into the row", [L9.units[e.unit].kind, L9.units[e.other].kind], ["box", "row"]);
  eq("locked: ruled out", e.elims.map(([c]) => c), [3, 4, 5, 6, 7, 8]);
  eq("locked: in words", S.explain(L9, { cell: 3, digit: 1, kind: "naked", steps: [e] }).steps[0],
    "The top-left box has to have its 3 where it overlaps row 1, so nowhere else in row 1 can be 3.");

  // Two squares that can only be 4 or 7.
  ({ g, cand } = blank());
  cand[0] = cand[1] = bit(4) | bit(7);
  e = T.nakedSubset(L9, g, cand, 2);
  check("naked pair: found in the box first", e && e.kind === "nakedPair" && L9.units[e.unit].kind === "box", e);
  eq("naked pair: ruled out", e.elims.map(([c]) => c), [2, 9, 10, 11, 18, 19, 20]);
  check("naked pair: only those numbers", e.elims.every(([, m]) => m === (bit(4) | bit(7))));
  eq("naked pair: in words", S.explain(L9, { cell: 2, digit: 1, kind: "naked", steps: [e] }).steps[0],
    "The two marked squares in the top-left box can only be 4 or 7, so no other square there can be either.");

  // Three squares that hold 1, 2 and 3 between them.
  ({ g, cand } = blank());
  cand[0] = bit(1) | bit(2); cand[4] = bit(2) | bit(3); cand[8] = bit(1) | bit(3);
  e = T.nakedSubset(L9, g, cand, 3);
  check("naked triple: found in the row", e && e.kind === "nakedTriple" && e.unit === 0, e);
  eq("naked triple: the numbers", e.digits, [1, 2, 3]);

  // 4 and 7 can only go in two squares of row 1.
  ({ g, cand } = blank());
  for (const c of [1, 2, 4, 5, 6, 7, 8]) cand[c] &= ~(bit(4) | bit(7));
  e = T.hiddenSubset(L9, g, cand, 2);
  check("hidden pair: found", e && e.kind === "hiddenPair" && e.unit === 0, e);
  eq("hidden pair: the squares", e.cells, [0, 3]);
  check("hidden pair: everything else goes", e.elims.every(([, m]) => m === (L9.all & ~(bit(4) | bit(7)))));
  eq("hidden pair: in words", S.explain(L9, { cell: 0, digit: 4, kind: "naked", steps: [e] }).steps[0],
    "In row 1, 4 and 7 can only go in the two marked squares, so those squares can't be anything else.");

  // 5 has two places in rows 1 and 5, both in columns 2 and 8.
  ({ g, cand } = blank());
  for (const r of [0, 4]) for (let c = 0; c < 9; c++) if (c !== 1 && c !== 7) cand[r * 9 + c] &= ~bit(5);
  e = T.xwing(L9, g, cand);
  check("x-wing: found", e && e.kind === "xwing" && e.digit === 5, e);
  eq("x-wing: ruled out", e.elims.length, 14);
  check("x-wing: only in those columns", e.elims.every(([c]) => c % 9 === 1 || c % 9 === 7));
  eq("x-wing: in words", S.explain(L9, { cell: 0, digit: 1, kind: "naked", steps: [e] }).steps[0],
    "In rows 1 and 5, the 5 can only be in columns 2 and 8, so no other square in those columns can be 5.");

  ({ g, cand } = blank());
  cand[30] = bit(6);
  eq("naked single", T.nakedSingle(L9, g, cand).cell, 30);
  ({ g, cand } = blank());
  for (let c = 1; c < 9; c++) cand[c] &= ~bit(9);
  const hs = T.hiddenSingle(L9, g, cand, false);
  eq("hidden single in a row", [hs.cell, hs.digit, hs.unit], [0, 9, 0]);
}

/* ---------- hints ---------- */
{
  const h = S.hint(L9, EASY);
  eq("the first hint", [h.cell, h.digit, h.kind], [5, 8, "hidden"]);
  eq("in words", S.explain(L9, h), {
    answer: "8 goes in row 1, column 6",
    why: "It's the only square in the top-middle box where an 8 can go.",
    steps: [],
  });
  const single = EASY_ANSWER.slice();
  single[40] = 0;
  const n = S.hint(L9, single);
  eq("one gap left", [n.cell, n.digit], [40, 5]);
  {
    // Row 1 is full but for one square, and the 6 that square needs is also missing from its column and box.
    const g = S.emptyGrid(L9);
    [1, 2, 3, 4, 5, 7, 8, 9].forEach((d, i) => { g[i + 1] = d; });
    const ns = S.hint(L9, g);
    eq("a naked single has no unit", [ns.kind, ns.cell, ns.digit, ns.unit], ["naked", 0, 6, null]);
  }
  eq("a naked single names where the numbers come from", S.explain(L9, { cell: 40, digit: 5, kind: "naked", steps: [] }).why,
    "Every other number is already in its row, column or box.");
  const X = S.layout(9, { diagonal: true, windows: true });
  eq("with the extras it sits in", S.explain(X, { cell: 10, digit: 5, kind: "naked", steps: [] }).why,
    "Every other number is already in its row, column, box, diagonal or shaded box.");
  eq("after ruling numbers out", S.explain(L9, { cell: 40, digit: 5, kind: "naked", steps: [{ kind: "locked", digit: 1, unit: 18, other: 0, cells: [], elims: [] }] }).why,
    "With those ruled out, 5 is the only number left for it.");
  eq("a fall-back hint says so", S.explain(L9, { cell: 40, digit: 5, kind: "guess", steps: [], guess: true }).why,
    "There's no simple step left here, so this one comes straight from the solution.");
  const bad = EASY.slice();
  bad[2] = 2;
  check("no hint for a board with no answer", S.hint(L9, bad) === null || S.solve(L9, bad).count === 0);

  // Follow the hints all the way through: every one is right, and the hard puzzle needs the harder techniques.
  function walk(L, puzzle) {
    const answer = S.solve(L, puzzle).solution;
    const g = puzzle.slice();
    const kinds = {};
    let wrong = 0, guesses = 0, hints = 0, longest = 0;
    while (g.some((v) => !v) && hints < 100) {
      const h = S.hint(L, g);
      if (!h) break;
      hints++;
      if (answer[h.cell] !== h.digit || g[h.cell]) wrong++;
      if (h.guess) guesses++;
      h.steps.forEach((s) => { kinds[s.kind] = (kinds[s.kind] || 0) + 1; });
      longest = Math.max(longest, h.steps.length);
      const words = S.explain(L, h);
      if (!words.answer || !words.why || words.steps.some((t) => !t)) wrong++;
      g[h.cell] = h.digit;
    }
    return { done: g.every((v) => v), wrong, guesses, kinds, longest };
  }
  const easy = walk(L9, EASY);
  check("hints finish the easy puzzle with no guesses", easy.done && !easy.wrong && !easy.guesses, easy);
  const hard = walk(L9, HARD);
  check("hints finish the hard puzzle, every one right", hard.done && !hard.wrong, hard);
  check("the hard puzzle uses pairs and locked numbers", hard.kinds.locked && hard.kinds.nakedPair, hard.kinds);
  check("and falls back to the solution when stuck", hard.guesses > 0);
  check("reasons are trimmed to what matters", hard.longest <= 6, hard.longest);

  for (const [size, rules] of [[9, { diagonal: true }], [9, { windows: true }], [6, {}], [4, { diagonal: true }]]) {
    const L = S.layout(size, rules);
    const p = S.generate(size, rules, { rng: HLRandom.seeded(11) });
    const w = walk(L, p);
    check(`hints finish a ${size} × ${size} ${JSON.stringify(rules)}`, w.done && !w.wrong && !w.guesses, w);
  }
}

/* ---------- names ---------- */
{
  const boxes = (L) => L.units.filter((u) => u.kind === "box").map((u) => S.unitName(L, L.units.indexOf(u)));
  eq("9 × 9 box names", boxes(L9), ["the top-left box", "the top-middle box", "the top-right box", "the middle-left box", "the centre box",
    "the middle-right box", "the bottom-left box", "the bottom-middle box", "the bottom-right box"]);
  eq("6 × 6 box names", boxes(S.layout(6)), ["the top-left box", "the top-right box", "the middle-left box", "the middle-right box",
    "the bottom-left box", "the bottom-right box"]);
  eq("4 × 4 box names", boxes(S.layout(4)), ["the top-left box", "the top-right box", "the bottom-left box", "the bottom-right box"]);
  const X = S.layout(9, { diagonal: true, windows: true });
  eq("extras", X.units.slice(27).map((u, i) => S.unitName(X, 27 + i)), ["the diagonal from the top left", "the diagonal from the top right",
    "the top-left shaded box", "the top-right shaded box", "the bottom-left shaded box", "the bottom-right shaded box"]);
  eq("square names", [S.cellName(L9, 0), S.cellName(L9, 80), S.cellName(S.layout(6), 7)], ["row 1, column 1", "row 9, column 9", "row 2, column 2"]);
}

/* ---------- making puzzles ---------- */
for (const [size, rules] of [[9, {}], [9, { diagonal: true }], [9, { windows: true }], [9, { diagonal: true, windows: true }], [6, {}], [6, { diagonal: true }], [4, {}]]) {
  const L = S.layout(size, rules);
  const rng = HLRandom.seeded(3);
  const t = Date.now();
  let unique = true, easy = true, mirrored = true, clues = 0;
  for (let i = 0; i < 5; i++) {
    const p = S.generate(size, rules, { rng });
    clues += p.filter(Boolean).length;
    if (S.solve(L, p).count !== 1) unique = false;
    if (!S.logicSolve(L, p, 2).solved) easy = false;
    if (p.some((v, c) => !v !== !p[L.cells - 1 - c])) mirrored = false;
  }
  const name = `${size} × ${size} ${JSON.stringify(rules)}`;
  check(`generated ${name} puzzles have one answer`, unique);
  check(`and need nothing harder than locked numbers`, easy);
  check(`and are mirrored`, mirrored);
  check(`and leave plenty to do`, clues / 5 < L.cells / 2, clues / 5);
  check(`and are quick to make`, (Date.now() - t) / 5 < 250, (Date.now() - t) / 5);
}
eq("puzzles repeat with a seed", S.generate(9, {}, { rng: HLRandom.seeded(9) }), S.generate(9, {}, { rng: HLRandom.seeded(9) }));
check("logicSolve reports the hardest technique", S.logicSolve(L9, EASY).hardest === 1 && S.logicSolve(L9, EASY, 1).solved);
check("and stops where the techniques run out", !S.logicSolve(L9, HARD).solved && S.logicSolve(L9, HARD).grid.join() === HARD.join());

/* ---------- the advice ---------- */
{
  const state = (grid, extra = {}) => ({ size: 9, diagonal: false, windows: false, grid, by: S.emptyGrid(L9), ...extra });
  eq("an empty board", S.analyse(state(S.emptyGrid(L9))).mode, "empty");
  const clash = EASY.slice();
  clash[2] = 5;
  const a = S.analyse(state(clash));
  eq("a clash", [a.mode, a.title], ["clash", "Two 5s in the top-left box"]);
  const wrong = EASY.slice();
  wrong[2] = 2;
  const w = S.analyse(state(wrong));
  check("no answer, with the wrong square among the suspects", w.mode === "none" && w.suspects.includes(2) && w.suspects.length <= 6, w.suspects);
  const byHelper = S.emptyGrid(L9);
  byHelper[2] = 1;
  check("squares the helper filled aren't suspects", !S.suspects(L9, wrong, byHelper).includes(2));
  eq("a few numbers in: more than one answer", S.analyse(state(EASY.map((v, i) => (i < 20 ? v : 0)))).mode, "open");
  const h = S.analyse(state(EASY));
  check("a hint", h.mode === "hint" && h.words.answer === "8 goes in row 1, column 6" && JSON.stringify(h.solution) === JSON.stringify(EASY_ANSWER), h.words);
  eq("solved", S.analyse(state(EASY_ANSWER)).title, "Every row, column and box is complete.");
  const X = S.solve(S.layout(9, { diagonal: true, windows: true }), S.emptyGrid(L9), { limit: 1 }).solution;
  eq("solved with every rule", S.analyse(state(X, { diagonal: true, windows: true })).title,
    "Every row, column, box, diagonal and shaded box is complete.");
  const t = Date.now();
  S.analyse(state(HARD));
  check("advice for a hard puzzle is quick", Date.now() - t < 500, Date.now() - t);
}

/* ---------- saving ---------- */
{
  eq("nothing saved", S.normalize(null), { size: 9, diagonal: false, windows: false, grid: S.emptyGrid(L9), by: S.emptyGrid(L9) });
  const n = S.normalize({ size: 4, diagonal: 1, windows: true, grid: [1, 5, "2", 3.5, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2], by: [0, 0, 0, 0, 1] });
  eq("a 4 × 4 save, with bad numbers dropped", n.grid, [1, 0, 0, 0, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2]);
  eq("helper marks kept only on numbers", n.by, [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  eq("extra boxes dropped off 9 × 9", [n.diagonal, n.windows], [true, false]);
  eq("a grid of the wrong length is dropped", S.normalize({ size: 9, grid: [1, 2, 3] }).grid, S.emptyGrid(L9));
  eq("an unknown size", S.normalize({ size: 5 }).size, 9);
}

console.log(passed + " passed, " + failed + " failed");
process.exit(failed ? 1 : 0);
