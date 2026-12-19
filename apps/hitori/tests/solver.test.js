// Hitori Solver checks. Run with: node tests/solver.test.js
// The solver is checked against a plain search written here from scratch: try
// every shading of the squares that could be shaded, and keep the ones that
// keep the rules, checked here in their own plain way.
const { check, eq, section, done } = require("../../../tests/check.js").suite();
const S = require("../solver.js");
const P = require("../puzzles.js");
const HLRandom = require("../../../logic/random.js");

/** The rules, written plainly. */
function keeps(n, cells, shade) {
  const at = (r, c) => r * n + c;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const i = at(r, c);
      if (shade[i]) {
        // Shaded squares don't touch side by side.
        if ((r + 1 < n && shade[at(r + 1, c)]) || (c + 1 < n && shade[at(r, c + 1)])) return false;
        // And each is shaded for a reason: its number shows, unshaded, in its row or column.
        let reason = false;
        for (let k = 0; k < n; k++) {
          if (!shade[at(r, k)] && cells[at(r, k)] === cells[i]) reason = true;
          if (!shade[at(k, c)] && cells[at(k, c)] === cells[i]) reason = true;
        }
        if (!reason) return false;
      }
    }
  }
  // No number twice among the unshaded squares of a row or column.
  for (let k = 0; k < n; k++) {
    const row = [], col = [];
    for (let j = 0; j < n; j++) {
      if (!shade[at(k, j)]) row.push(cells[at(k, j)]);
      if (!shade[at(j, k)]) col.push(cells[at(j, k)]);
    }
    if (new Set(row).size !== row.length || new Set(col).size !== col.length) return false;
  }
  // The unshaded squares are all joined: flood from one and count.
  const open = [...Array(n * n).keys()].filter((i) => !shade[i]);
  const seen = new Set([open[0]]), todo = [open[0]];
  while (todo.length) {
    const i = todo.pop(), r = Math.floor(i / n), c = i % n;
    for (const [y, x] of [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]]) {
      if (y >= 0 && x >= 0 && y < n && x < n && !shade[at(y, x)] && !seen.has(at(y, x))) { seen.add(at(y, x)); todo.push(at(y, x)); }
    }
  }
  return seen.size === open.length;
}

/** Every shading that keeps the rules. Only squares whose number repeats in their row or column can be shaded. */
function plainAll(n, cells) {
  const could = [];
  for (let i = 0; i < n * n; i++) {
    const r = Math.floor(i / n), c = i % n;
    let repeats = false;
    for (let k = 0; k < n; k++) {
      if (k !== c && cells[r * n + k] === cells[i]) repeats = true;
      if (k !== r && cells[k * n + c] === cells[i]) repeats = true;
    }
    if (repeats) could.push(i);
  }
  const out = [];
  for (let m = 0; m < 1 << could.length; m++) {
    const shade = new Array(n * n).fill(0);
    could.forEach((i, k) => { if ((m >> k) & 1) shade[i] = 1; });
    if (keeps(n, cells, shade)) out.push(shade.join(""));
  }
  return out.sort();
}

section("The rules", () => {
  // 1 2 / 2 1 has no repeats: nothing shaded.
  check("nothing to shade", S.check(2, [1, 2, 2, 1], [0, 0, 0, 0]));
  check("shading for no reason breaks a rule", !S.check(2, [1, 2, 2, 1], [1, 0, 0, 0]));
  // 1 1 2 / 2 3 1 / 3 2 1: shade the top-left 1 and the bottom-right 1.
  const cells = [1, 1, 2, 2, 3, 1, 3, 2, 1];
  check("a good answer", S.check(3, cells, [1, 0, 0, 0, 0, 0, 0, 0, 1]) && keeps(3, cells, [1, 0, 0, 0, 0, 0, 0, 0, 1]));
  check("a repeat left showing breaks a rule", !S.check(3, cells, [1, 0, 0, 0, 0, 0, 0, 0, 0]));
  check("shaded squares side by side break a rule", !S.check(3, [1, 1, 3, 1, 2, 3, 3, 3, 1], [1, 0, 0, 1, 0, 0, 0, 0, 0]));
  check("so do unshaded squares cut off", !S.check(3, [1, 2, 1, 2, 3, 1, 1, 1, 2], [0, 1, 0, 1, 0, 0, 0, 0, 0]));
  eq("twins: the same number in the row or column", S.twins(3, cells)[0], [1]);
  eq("puzzle text both ways", S.write(S.parse(" 1 1 2  2 3 1 3 2 1 ")), "1 1 2 2 3 1 3 2 1");
  eq("a square not filled in means no answer", S.solveAll(2, [1, 0, 2, 1]).length, 0);
});

section("Against a plain search", () => {
  for (const [n, trials, kinds] of [[3, 200, 3], [4, 200, 3], [5, 80, 4]]) {
    const rng = HLRandom.seeded(n * 17);
    let same = true, none = 0, one = 0, many = 0, tried = 0;
    while (tried < trials && same) {
      // A Latin square (no repeats), then some squares given the number of another in their row or column.
      const shift = HLRandom.shuffle([...Array(n).keys()], rng), sym = HLRandom.shuffle([...Array(n).keys()], rng);
      const cells = Array.from({ length: n * n }, (_, i) => 1 + sym[(shift[Math.floor(i / n)] + (i % n)) % n]);
      for (let k = 1 + Math.floor(rng() * kinds * 2); k > 0; k--) {
        const i = Math.floor(rng() * n * n), r = Math.floor(i / n), c = i % n, j = Math.floor(rng() * n);
        cells[i] = rng() < 0.5 ? cells[r * n + j] : cells[j * n + c];
      }
      // Keep the plain search quick: at most 18 squares that could be shaded.
      const t = S.twins(n, cells).filter((x) => x.length).length;
      if (t > 18) continue;
      tried++;
      const plain = plainAll(n, cells);
      const mine = S.solveAll(n, cells, 1e9).map((s) => s.join("")).sort();
      if (plain.join("|") !== mine.join("|")) {
        same = false;
        check(`${n} × ${n}: ${cells.join(" ")}`, false, `${plain.length} answers, solver found ${mine.length}`);
      }
      if (!plain.length) none++; else if (plain.length === 1) one++; else many++;
    }
    check(`${n} × ${n}: every answer, and only those, on ${tried} boards`, same);
    check(`${n} × ${n}: some with no answer, one, and many (${none}, ${one}, ${many})`, none > 3 && one > 3 && many > 3);
  }
});

section("The puzzles", () => {
  for (const n of S.SIZES) {
    const list = P[n] || [];
    let ok = true;
    for (const text of list) {
      const p = S.parse(text);
      const answers = S.solveAll(n, p.cells, 2);
      if (p.size !== n || answers.length !== 1 || !keeps(n, p.cells, answers[0]) || p.cells.some((v) => v < 1 || v > n)) {
        ok = false;
        check(`${n} × ${n}: ${text}`, false, `${answers.length} answers`);
      }
    }
    check(`${n} × ${n}: ${list.length} puzzles, each with exactly one answer`, ok && list.length >= 10);
    check(`${n} × ${n}: all different`, new Set(list).size === list.length);
  }
});

section("Hard cases", () => {
  // Every number the same: no answer, found at once.
  const t0 = Date.now();
  eq("a 12 × 12 of all 1s has no answer", S.solveAll(12, new Array(144).fill(1), 2, 4000).length, 0);
  // A 12 × 12 puzzle with a few numbers changed: answered fast, whatever the answer.
  const p = S.parse(P[12][0]);
  const rng = HLRandom.seeded(2);
  for (let k = 0; k < 20; k++) {
    const cells = p.cells.slice();
    for (let j = 0; j < 3; j++) cells[Math.floor(rng() * 144)] = 1 + Math.floor(rng() * 12);
    S.solveAll(12, cells, 2, 4000);
  }
  check("21 hard 12 × 12 boards in under 2 seconds", Date.now() - t0 < 2000, `${Date.now() - t0} ms`);
});

done();
