/* Lights Out: the rules and the solver. Works as a plain <script> (window.LightsOutSolver) and in Node.

   An n × n board of lights, each on or off. Pressing a light flips it and the
   lights beside it (above, below, left and right). The goal: every light off.

   Pressing a light twice undoes it, and the order of presses doesn't matter,
   so an answer is just which lights to press once. Each light ends up flipped
   by the presses on it and beside it, and it must flip exactly when it's on:
   that's n * n equations, one per light, in sums that wrap around at 2 (on
   plus on is off). The solver works them out the way you'd solve equations
   by hand, one unknown at a time. Some sizes leave a few presses free (5 × 5
   leaves 2): any choice of them works, so it tries them all and keeps the
   answer with the fewest presses. And some boards have no answer at all.

   lights: n * n numbers, row by row: 1 on, 0 off.
   presses: the same, 1 for a light to press. */
(function (root) {
  "use strict";

  const HLGrid = root.HLGrid || require("../../logic/grid.js");
  const SIZES = [3, 4, 5, 6, 7, 8, 9];

  /** The lights a press on each square flips: itself and the squares beside it. */
  const reach = (n) => HLGrid.neighbors(n, n).orth.map((near, i) => [i, ...near]);

  /** The board after pressing square i. */
  function press(n, lights, i) {
    const out = lights.slice();
    for (const j of reach(n)[i]) out[j] ^= 1;
    return out;
  }

  /** The board after a set of presses. */
  function pressAll(n, lights, presses) {
    const out = lights.slice(), r = reach(n);
    presses.forEach((p, i) => { if (p) for (const j of r[i]) out[j] ^= 1; });
    return out;
  }

  /**
   * Work out the equations. Returns { fixed, free, rows }: one way to press
   * (with every free press off), the free presses, and for each free press the
   * other presses that change along with it.
   */
  function reduce(n, lights) {
    const N = n * n, r = reach(n);
    // Row k: which presses flip light k, then whether light k is on.
    const rows = Array.from({ length: N }, (_, k) => {
      const row = new Uint8Array(N + 1);
      for (const j of r[k]) row[j] = 1; // the presses that reach k are the squares k reaches
      row[N] = lights[k] ? 1 : 0;
      return row;
    });
    const pivotOf = new Int32Array(N).fill(-1); // for each press, the row that settles it
    let top = 0;
    for (let col = 0; col < N && top < N; col++) {
      let pick = -1;
      for (let k = top; k < N; k++) if (rows[k][col]) { pick = k; break; }
      if (pick < 0) continue;
      [rows[top], rows[pick]] = [rows[pick], rows[top]];
      for (let k = 0; k < N; k++) {
        if (k !== top && rows[k][col]) for (let j = col; j <= N; j++) rows[k][j] ^= rows[top][j];
      }
      pivotOf[col] = top++;
    }
    // A row with no presses left but a light still on: no answer.
    for (let k = top; k < N; k++) if (rows[k][N]) return null;
    const free = [];
    for (let col = 0; col < N; col++) if (pivotOf[col] < 0) free.push(col);
    const fixed = new Uint8Array(N);
    for (let col = 0; col < N; col++) if (pivotOf[col] >= 0) fixed[col] = rows[pivotOf[col]][N];
    // For each free press: pressing it means these settled presses flip too.
    const along = free.map((f) => {
      const v = new Uint8Array(N);
      v[f] = 1;
      for (let col = 0; col < N; col++) if (pivotOf[col] >= 0 && rows[pivotOf[col]][f]) v[col] = 1;
      return v;
    });
    return { fixed, free, along };
  }

  /** How many different sets of presses turn this board off (0 if none). */
  function count(n, lights) {
    const r = reduce(n, lights);
    return r ? 2 ** r.free.length : 0;
  }

  /** The fewest presses that turn every light off, as n * n 0s and 1s, or null if it can't be done. */
  function solve(n, lights) {
    const r = reduce(n, lights);
    if (!r) return null;
    let best = null, bestCount = Infinity;
    for (let m = 0; m < 2 ** r.free.length; m++) {
      const v = r.fixed.slice();
      r.along.forEach((a, k) => { if ((m >> k) & 1) for (let j = 0; j < v.length; j++) v[j] ^= a[j]; });
      let c = 0;
      for (const x of v) c += x;
      if (c < bestCount) { bestCount = c; best = v; }
    }
    return Array.from(best);
  }

  const api = { SIZES, reach, press, pressAll, count, solve };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.LightsOutSolver = api;
})(typeof window !== "undefined" ? window : this);
