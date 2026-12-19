// Lights Out Solver checks. Run with: node tests/solver.test.js
// The solver is checked against a plain search written here from scratch: try
// every set of presses, and keep the smallest that turns every light off.
const { check, eq, section, done } = require("../../../tests/check.js").suite();
const S = require("../solver.js");
const HLRandom = require("../../../logic/random.js");

/** Press square i the plain way: it and the squares above, below, left and right. */
function plainPress(n, lights, i) {
  const r = Math.floor(i / n), c = i % n, out = lights.slice();
  for (const [y, x] of [[r, c], [r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]]) {
    if (y >= 0 && x >= 0 && y < n && x < n) out[y * n + x] ^= 1;
  }
  return out;
}

/** For each board (as a number), the fewest presses that clear it, and how many sets of presses do. */
function plainAll(n) {
  const N = n * n, fewest = new Array(2 ** N).fill(Infinity), ways = new Array(2 ** N).fill(0);
  for (let m = 0; m < 2 ** N; m++) {
    // The board these presses clear is the board they make from all off.
    let lights = new Array(N).fill(0), presses = 0;
    for (let i = 0; i < N; i++) if ((m >> i) & 1) { lights = plainPress(n, lights, i); presses++; }
    const key = lights.reduce((a, v, i) => a + v * 2 ** i, 0);
    fewest[key] = Math.min(fewest[key], presses);
    ways[key]++;
  }
  return { fewest, ways };
}

const toBoard = (n, key) => Array.from({ length: n * n }, (_, i) => Math.floor(key / 2 ** i) % 2);
const sum = (a) => a.reduce((x, y) => x + y, 0);

section("The rules", () => {
  eq("a press in the middle flips a plus sign", S.press(3, new Array(9).fill(0), 4), [0, 1, 0, 1, 1, 1, 0, 1, 0]);
  eq("a press in a corner flips three", S.press(3, new Array(9).fill(0), 0), [1, 1, 0, 1, 0, 0, 0, 0, 0]);
  const b = [1, 0, 1, 1, 1, 0, 0, 0, 1];
  eq("pressing twice undoes it", S.press(3, S.press(3, b, 5), 5), b);
  eq("pressing all at once is pressing one by one", S.pressAll(3, b, [1, 0, 0, 0, 1, 0, 0, 0, 1]), S.press(3, S.press(3, S.press(3, b, 0), 4), 8));
  eq("all off already: no presses", S.solve(4, new Array(16).fill(0)), new Array(16).fill(0));
});

section("Against every set of presses", () => {
  for (const n of [2, 3, 4]) {
    const { fewest, ways } = plainAll(n);
    let same = true, none = 0, some = 0;
    for (let key = 0; key < 2 ** (n * n) && same; key++) {
      const board = toBoard(n, key), mine = S.solve(n, board);
      const want = fewest[key];
      const got = mine ? sum(mine) : Infinity;
      const clears = mine ? S.pressAll(n, board, mine).every((v) => !v) : true;
      if (got !== want || !clears || S.count(n, board) !== ways[key]) {
        same = false;
        check(`${n} × ${n}: board ${board.join("")}`, false, `fewest ${want}, solver ${got}; ${ways[key]} ways, solver says ${S.count(n, board)}`);
      }
      if (want === Infinity) none++; else some++;
    }
    check(`${n} × ${n}: the fewest presses on all ${2 ** (n * n)} boards, and how many ways`, same);
    check(`${n} × ${n}: some boards can't be cleared, some can (${none}, ${some})`, n < 4 ? none === 0 : none > 0 && some > 0);
  }
  // 5 × 5 is too big to list every board, but every set of presses can be checked one at a time.
  const n = 5, rng = HLRandom.seeded(5);
  let ok = true;
  for (let t = 0; t < 300 && ok; t++) {
    const presses = Array.from({ length: 25 }, () => (rng() < 0.4 ? 1 : 0));
    const board = S.pressAll(n, new Array(25).fill(0), presses);
    const mine = S.solve(n, board);
    // 5 × 5 leaves two presses free, so there are four answers; the fewest is no more than the one used.
    ok = !!mine && S.pressAll(n, board, mine).every((v) => !v) && sum(mine) <= sum(presses) && S.count(n, board) === 4;
  }
  check("5 × 5: boards made by presses are cleared, in no more presses, four ways each", ok);
  const lone = new Array(25).fill(0);
  lone[0] = 1;
  eq("5 × 5: a lone corner light can't be cleared", [S.solve(5, lone), S.count(5, lone)], [null, 0]);
});

section("Every size", () => {
  const rng = HLRandom.seeded(9);
  for (const n of S.SIZES) {
    let ok = true;
    const t0 = Date.now();
    for (let t = 0; t < 40 && ok; t++) {
      const board = S.pressAll(n, new Array(n * n).fill(0), Array.from({ length: n * n }, () => (rng() < 0.5 ? 1 : 0)));
      const mine = S.solve(n, board);
      ok = !!mine && S.pressAll(n, board, mine).every((v) => !v);
    }
    check(`${n} × ${n}: 40 boards cleared, quickly`, ok && Date.now() - t0 < 1500, `${Date.now() - t0} ms`);
  }
  // Which sizes can light any board? Known: 2, 3, 6, 7 and 8 can; 4, 5 and 9 can't.
  const every = S.SIZES.filter((n) => S.count(n, new Array(n * n).fill(0)) === 1);
  eq("sizes where every board can be cleared", every, [3, 6, 7, 8]);
});

done();
