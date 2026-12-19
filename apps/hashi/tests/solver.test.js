// Hashi Solver checks. Run with: node tests/solver.test.js
// The solver is checked against the rules, and against a plain search that
// tries every bridge count on every link, written here from scratch.
const { check, eq, section, done } = require("../../../tests/check.js").suite();
const S = require("../solver.js");
const PUZZLES = require("../puzzles.js");
const HLRandom = require("../../../logic/random.js");

const board = (text) => text.split("").map(Number);

/**
 * Count the answers (up to `cap`) by brute force: find every pair of islands
 * that see each other, try 0, 1 and 2 bridges on each in turn, and keep the
 * ways where nothing crosses, every island gets its number, and all are joined.
 * The only shortcut is dropping a way as soon as an island gets too many.
 */
function plainCount(size, cells, cap = 2) {
  const pairs = [];
  const rc = (i) => [Math.floor(i / size), i % size];
  for (let i = 0; i < cells.length; i++) {
    if (!cells[i]) continue;
    const [r, c] = rc(i);
    for (let k = c + 1; k < size; k++) if (cells[r * size + k]) { pairs.push([i, r * size + k]); break; }
    for (let k = r + 1; k < size; k++) if (cells[k * size + c]) { pairs.push([i, k * size + c]); break; }
  }
  const across = (p) => rc(p[0])[0] === rc(p[1])[0];
  // One across and one down, each passing between the other's ends.
  const crosses = (p, q) => {
    if (across(p) === across(q)) return false;
    const [h, v] = across(p) ? [p, q] : [q, p];
    const [hr, c1] = rc(h[0]), c2 = rc(h[1])[1], [r1, vc] = rc(v[0]), r2 = rc(v[1])[0];
    return vc > c1 && vc < c2 && hr > r1 && hr < r2;
  };
  const got = new Array(cells.length).fill(0);
  const n = new Array(pairs.length).fill(0);
  let found = 0;
  (function go(k) {
    if (found >= cap) return;
    if (k === pairs.length) {
      if (cells.some((v, i) => v !== got[i])) return;
      for (let x = 0; x < pairs.length; x++) for (let y = x + 1; y < pairs.length; y++) if (n[x] && n[y] && crosses(pairs[x], pairs[y])) return;
      const islands = cells.map((v, i) => (v ? i : -1)).filter((i) => i >= 0);
      const seen = new Set([islands[0]]);
      for (let grew = true; grew; ) {
        grew = false;
        pairs.forEach(([a, b], x) => {
          if (n[x] && seen.has(a) !== seen.has(b)) { seen.add(a); seen.add(b); grew = true; }
        });
      }
      if (seen.size === islands.length) found++;
      return;
    }
    const [a, b] = pairs[k];
    for (let v = 0; v <= 2; v++) {
      got[a] += v; got[b] += v; n[k] = v;
      if (got[a] <= cells[a] && got[b] <= cells[b]) go(k + 1);
      got[a] -= v; got[b] -= v; n[k] = 0;
    }
  })(0);
  return found;
}

section("The rules", () => {
  // 2 - 2 across the top, with a 1 under each joined to nothing else: two groups.
  const two = [2, 0, 2, 0, 0, 0, 0, 0, 0];
  eq("a pair of 2s joins with a double bridge", S.solve(3, two), [{ a: 0, b: 2, n: 2 }]);
  check("which the checker accepts", S.check(3, two, [{ a: 0, b: 2, n: 2 }]));
  check("a single bridge leaves them short", !S.check(3, two, [{ a: 0, b: 2, n: 1 }]));
  check("three bridges is too many", !S.check(3, two, [{ a: 0, b: 2, n: 3 }]));
  check("a bridge to water isn't one", !S.check(3, two, [{ a: 0, b: 4, n: 2 }]));
  // A plus: islands at the four edge middles of a 3 × 3, so the two bridges would cross.
  const plus = [0, 1, 0, 1, 0, 1, 0, 1, 0];
  eq("bridges across and down would cross, so a plus has no answer", S.solve(3, plus), null);
  check("the checker refuses crossed bridges", !S.check(3, plus, [{ a: 3, b: 5, n: 1 }, { a: 1, b: 7, n: 1 }]));
  // Two separate pairs: each pair is happy, but they aren't joined.
  const apart = board("1010000000000000101000000");
  check("two groups that never meet aren't an answer", !S.check(5, apart, [{ a: 0, b: 2, n: 1 }, { a: 15, b: 17, n: 1 }]));
  eq("so the solver finds none", S.solve(5, apart), null);
  eq("one island alone has no answer", S.solve(3, [0, 0, 0, 0, 3, 0, 0, 0, 0]), null);
  eq("an empty board has no answer", S.solve(3, new Array(9).fill(0)), null);
  // Islands next to each other may be joined.
  eq("neighbors can be joined", S.solve(3, [1, 1, 0, 0, 0, 0, 0, 0, 0]), [{ a: 0, b: 1, n: 1 }]);
});

section("Islands that can never be happy", () => {
  eq("an 8 in a corner", S.hopeless(3, [8, 0, 1, 0, 0, 0, 1, 0, 0]), [0]);
  eq("a 3 that sees only a 1", S.hopeless(3, [3, 0, 1, 0, 0, 0, 0, 0, 0]), [0]);
  eq("an island that sees nothing", S.hopeless(3, [1, 0, 0, 0, 0, 0, 0, 0, 0]), [0]);
  eq("none on a good puzzle", S.hopeless(7, board(PUZZLES[7][0])), []);
});

section("Against a plain search", () => {
  // Small random boards: the solver's count (up to 2) matches the plain search,
  // and any answer it gives keeps every rule.
  const rng = HLRandom.seeded(7);
  let tried = 0, solvable = 0;
  for (let t = 0; t < 400; t++) {
    const size = 4 + Math.floor(rng() * 2);
    let cells = Array.from({ length: size * size }, () => (rng() < 0.35 ? 1 + Math.floor(rng() * 4) : 0));
    if (t % 2) {
      // Every other board: random bridges that don't cross, numbered to match,
      // so many of these have an answer.
      const sums = new Array(size * size).fill(0);
      const built = [];
      S.links(size, cells.map((v) => (v ? 1 : 0))).forEach((l, k) => {
        const n = Math.floor(rng() * 3);
        if (!n || l.cross.some((y) => built.includes(y))) return;
        built.push(k);
        sums[l.a] += n;
        sums[l.b] += n;
      });
      cells = sums;
    }
    if (!cells.some(Boolean)) continue;
    tried++;
    const mine = S.solveAll(size, cells, 2).answers;
    const plain = plainCount(size, cells, 2);
    if (mine.length !== plain || !mine.every((a) => S.check(size, cells, a))) {
      check(`random board ${t} (${cells.join("")})`, false, `solver ${mine.length}, plain ${plain}`);
      return;
    }
    if (plain) solvable++;
  }
  check(`the solver agrees on ${tried} random boards`, tried > 300, tried);
  check("and some of them had answers", solvable >= 20, solvable);
});

section("The random puzzles", () => {
  for (const size of S.SIZES) {
    const list = PUZZLES[size];
    check(`plenty of ${size} × ${size} puzzles`, list && list.length >= 10, list && list.length);
    check(`${size} × ${size}: all different`, new Set(list).size === list.length);
    list.forEach((text, n) => {
      const name = `${size} × ${size} puzzle ${n + 1}`;
      const cells = board(text);
      check(`${name}: ${size * size} squares of 0 to 8`, cells.length === size * size && /^[0-8]+$/.test(text));
      const t0 = Date.now();
      const answer = S.solve(size, cells);
      const ms = Date.now() - t0;
      check(`${name}: solved, keeping every rule`, answer && S.check(size, cells, answer));
      check(`${name}: quickly`, ms < 500, ms);
      if (size === 7) eq(`${name}: exactly one answer (plain search)`, plainCount(size, cells, 2), 1);
      else eq(`${name}: exactly one answer`, S.solveAll(size, cells, 2).answers.length, 1);
    });
  }
});

done();
