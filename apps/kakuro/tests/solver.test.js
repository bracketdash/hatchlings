// Kakuro Solver checks. Run with: node tests/solver.test.js
// The solver is checked against a plain search written here from scratch: try
// digits square by square, keeping only the ones that differ from the rest of
// their runs and don't overshoot a sum, and count every answer.
const { check, eq, section, done } = require("../../../tests/check.js").suite();
const S = require("../solver.js");
const P = require("../puzzles.js");
const HLRandom = require("../../../logic/random.js");

/** The runs, worked out plainly: [cells, sum] for each line of 2 or more white squares. */
function plainRuns(n, white, across, down) {
  const out = [];
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    const i = r * n + c;
    if (white[i]) continue;
    // A run starts right after a black square...
    for (const [dr, dc, sums] of [[0, 1, across], [1, 0, down]]) {
      const cells = [];
      for (let rr = r + dr, cc = c + dc; rr < n && cc < n && white[rr * n + cc]; rr += dr, cc += dc) cells.push(rr * n + cc);
      if (cells.length >= 2) out.push([cells, sums[i]]);
    }
  }
  // ...or at the edge of the board, with no sum.
  for (let k = 0; k < n; k++) {
    for (const [start, step, along] of [[k * n, 1, true], [k, n, false]]) {
      if (!white[start]) continue;
      const cells = [];
      for (let j = 0, i = start; j < n && white[i]; j++, i += step) cells.push(i);
      if (cells.length >= 2) out.push([cells, 0]);
      void along;
    }
  }
  return out;
}

/** Every answer (up to cap), by plain search. */
function plainAll(n, white, across, down, cap) {
  const runs = plainRuns(n, white, across, down);
  const of = Array.from({ length: n * n }, () => []);
  runs.forEach((r) => r[0].forEach((i) => of[i].push(r)));
  const order = [...Array(n * n).keys()].filter((i) => white[i]);
  const g = new Array(n * n).fill(0), out = [];
  (function go(k) {
    if (out.length >= cap) return;
    if (k === order.length) { out.push(g.slice()); return; }
    const i = order[k];
    for (let v = 1; v <= 9; v++) {
      g[i] = v;
      const fine = of[i].every(([cells, sum]) => {
        const ds = cells.map((j) => g[j]).filter(Boolean);
        if (new Set(ds).size !== ds.length) return false;
        const total = ds.reduce((a, b) => a + b, 0);
        if (!sum) return true;
        return ds.length === cells.length ? total === sum : total < sum;
      });
      if (fine) go(k + 1);
    }
    g[i] = 0;
  })(0);
  return out;
}

/** A small random board: black top row and left column, a few more black squares, no lone white squares. */
function smallBoard(n, rng) {
  const white = new Array(n * n).fill(0);
  for (let r = 1; r < n; r++) for (let c = 1; c < n; c++) white[r * n + c] = rng() < 0.75 ? 1 : 0;
  for (let changed = true; changed;) {
    changed = false;
    for (let i = 0; i < n * n; i++) {
      if (!white[i]) continue;
      const r = Math.floor(i / n), c = i % n;
      const h = (c > 0 && white[i - 1]) || (c < n - 1 && white[i + 1]);
      const v = (r > 0 && white[i - n]) || (r < n - 1 && white[i + n]);
      if (!h || !v) { white[i] = 0; changed = true; }
    }
  }
  return white;
}

section("Digit sets", () => {
  eq("two squares making 3: only 1 and 2", S.COMBOS[2][3], [0b110]);
  eq("two squares making 17: only 8 and 9", S.COMBOS[2][17], [(1 << 8) | (1 << 9)]);
  eq("nine squares making 45: every digit", S.COMBOS[9][45].length, 1);
  eq("three squares making 15: eight ways", S.COMBOS[3][15].length, 8);
  eq("512 sets in all", S.COMBOS.reduce((t, bySum) => t + bySum.reduce((u, l) => u + l.length, 0), 0), 512);
  eq("the smallest and largest sums for 4 squares", S.range(4), [10, 30]);
});

section("The rules", () => {
  // 4 × 4: black top row and left column, a 3 × 3 white block.
  const p = S.parse("# 12\\ 15\\ 18\\ \\6 . . . \\15 . . . \\24 . . .");
  eq("reading a puzzle", [p.size, p.white.filter(Boolean).length, p.down[1], p.across[4]], [4, 9, 12, 6]);
  eq("and writing it back", S.write(p), "# 12\\ 15\\ 18\\ \\6 . . . \\15 . . . \\24 . . .");
  const runs = S.runs(4, p.white, p.across, p.down);
  eq("six runs, each 3 long", [runs.length, runs.every((r) => r.cells.length === 3)], [6, true]);
  eq("each with its sum", runs.map((r) => r.sum).sort((a, b) => a - b), [6, 12, 15, 15, 18, 24]);
  const grid = [0, 0, 0, 0, 0, 1, 2, 3, 0, 4, 5, 6, 0, 7, 8, 9];
  check("1-9 in order keeps every rule", S.check(4, p.white, p.across, p.down, grid));
  const twice = grid.slice(); twice[6] = 1;
  check("a digit twice in a run doesn't", !S.check(4, p.white, p.across, p.down, twice));
  const off = grid.slice(); off[5] = 2; off[6] = 1;
  check("nor does a wrong sum down", !S.check(4, p.white, p.across, p.down, off));
  eq("a lone white square isn't a run", S.runs(3, [0, 0, 0, 0, 1, 0, 0, 0, 0], new Array(9).fill(0), new Array(9).fill(0)).length, 0);
});

section("Sums that can't work", () => {
  const p = S.parse("# 6\\ 15\\ 24\\ \\5 . . . \\15 . . . \\25 . . .");
  eq("5 in 3 squares, or 25: too small and too big", S.clashes(4, p.white, p.across, p.down).sort((a, b) => a - b), [4, 12]);
  eq("and no answer", S.solveAll(4, p.white, p.across, p.down, 2).length, 0);
  // A run of 10 can't be filled with different digits.
  const n = 11, white = new Array(n * n).fill(0);
  for (let c = 1; c < n; c++) { white[n + c] = 1; white[2 * n + c] = 1; }
  check("a run over 9 squares is flagged", S.clashes(n, white, new Array(n * n).fill(0), new Array(n * n).fill(0)).includes(n));
});

section("Against a plain search", () => {
  const rng = HLRandom.seeded(3);
  let same = true, none = 0, one = 0, many = 0, tried = 0;
  for (let t = 0; t < 1500 && same; t++) {
    const n = 4 + (t % 3);
    const white = smallBoard(n, rng);
    const whites = white.filter(Boolean).length;
    if (whites < 4 || whites > 14) continue;
    // Sums from a real filling (so there's an answer), now and then one changed or left out.
    const fill = plainAll(n, white, new Array(n * n).fill(0), new Array(n * n).fill(0), 1)[0];
    if (!fill) continue;
    const across = new Array(n * n).fill(0), down = new Array(n * n).fill(0);
    for (const r of S.runs(n, white, across, down)) {
      if (r.head < 0 || rng() < 0.1) continue;
      (r.dir === "across" ? across : down)[r.head] = r.cells.reduce((s, i) => s + fill[i], 0) + (rng() < 0.08 ? 1 : 0);
    }
    tried++;
    // Past 500 answers both stop, each at its own first 500, so then only the count can match.
    const plain = plainAll(n, white, across, down, 500).map((g) => g.join()).sort();
    const mine = S.solveAll(n, white, across, down, 500).map((g) => g.join()).sort();
    if (plain.length < 500 ? plain.join("|") !== mine.join("|") : mine.length !== 500) {
      same = false;
      check(`${n} × ${n}: ${S.write({ white, across, down })}`, false, `${plain.length} answers, solver found ${mine.length}`);
    }
    if (!plain.length) none++; else if (plain.length === 1) one++; else many++;
  }
  check(`every answer, and only those, on ${tried} boards`, same && tried > 200, tried);
  // Boards with exactly one answer are rare at random; the puzzle list below checks many of those.
  check(`some with no answer, and many (${none}, ${one}, ${many})`, none > 3 && many > 10);
});

section("The puzzles", () => {
  for (const n of S.SIZES) {
    const list = P[n] || [];
    let ok = true;
    for (const text of list) {
      const p = S.parse(text);
      const answers = S.solveAll(n, p.white, p.across, p.down, 2);
      const runs = S.runs(n, p.white, p.across, p.down);
      if (p.size !== n || answers.length !== 1 || !S.check(n, p.white, p.across, p.down, answers[0]) || runs.some((r) => !r.sum)) {
        ok = false;
        check(`${n} × ${n}: ${text}`, false, `${answers.length} answers`);
      }
    }
    check(`${n} × ${n}: ${list.length} puzzles, each with exactly one answer and every sum given`, ok && list.length >= 10);
    check(`${n} × ${n}: all different`, new Set(list).size === list.length);
  }
});

section("Too hard to finish", () => {
  // A wide open 12 × 12 with no sums at all has more answers than could be counted.
  const n = 12, white = new Array(n * n).fill(0);
  for (let r = 1; r < n; r++) for (let c = 1; c < n; c++) if ((r + c) % 8 !== 0) white[r * n + c] = 1;
  const t0 = Date.now();
  const got = S.solveAll(n, white, new Array(n * n).fill(0), new Array(n * n).fill(0), 1e9, 300);
  const ms = Date.now() - t0;
  check("given a time limit, it stops", got.gaveUp && ms < 1500, `${ms} ms`);
  check("and the answers it found keep the rules", got.length > 0 && got.every((g) => S.check(n, white, new Array(n * n).fill(0), new Array(n * n).fill(0), g)));
  check("a quick one finishes and says so", S.solveAll(4, ...(({ white: w, across: a, down: d }) => [w, a, d])(S.parse("# 12\\ 15\\ 18\\ \\6 . . . \\15 . . . \\24 . . .")), 2, 300).gaveUp === false);
});

done();
