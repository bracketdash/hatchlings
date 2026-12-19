/* Hitori: the rules and the solver. Works as a plain <script> (window.HitoriSolver) and in Node.

   An n × n board of numbers. Shade some squares so that:
   - no number shows twice in a row or column among the unshaded squares;
   - no two shaded squares touch side by side;
   - the unshaded squares are all joined, side by side, into one area.
   As in every published Hitori, a square is only shaded to remove a repeat: a
   shaded square's number must show, unshaded, elsewhere in its row or column.
   (Without that, almost any puzzle could have extra squares shaded for no reason.)

   cells: n * n numbers, row by row (0 for a square not filled in yet).
   An answer is n * n numbers: 1 shaded, 0 not. */
(function (root) {
  "use strict";

  const SIZES = [5, 6, 7, 8, 9, 10, 12];
  const UNKNOWN = 0, SHADED = 1, WHITE = 2;

  /** The squares beside each one, across and down (from logic/grid.js). */
  const HLGrid = root.HLGrid || require("../../logic/grid.js");
  const neighbors = (n) => HLGrid.neighbors(n, n).orth;

  /** For each square, the other squares in its row and column with the same number. */
  function twins(n, cells) {
    return cells.map((v, i) => {
      const r = Math.floor(i / n), c = i % n, out = [];
      for (let k = 0; k < n; k++) {
        const a = r * n + k, b = k * n + c;
        if (a !== i && cells[a] === v) out.push(a);
        if (b !== i && cells[b] === v) out.push(b);
      }
      return out;
    });
  }

  /** Are the squares not shaded (by `isOpen`) all joined? */
  function joined(n, isOpen, near = neighbors(n)) {
    let start = -1, count = 0;
    for (let i = 0; i < n * n; i++) if (isOpen(i)) { count++; if (start < 0) start = i; }
    if (count === 0) return true;
    const seen = new Uint8Array(n * n), todo = [start];
    seen[start] = 1;
    let reached = 1;
    while (todo.length) {
      const i = todo.pop();
      for (const j of near[i]) if (!seen[j] && isOpen(j)) { seen[j] = 1; reached++; todo.push(j); }
    }
    return reached === count;
  }

  /** Does a shading keep every rule? */
  function check(n, cells, shade) {
    if (!shade || shade.length !== n * n) return false;
    const near = neighbors(n), tw = twins(n, cells);
    for (let i = 0; i < n * n; i++) {
      if (shade[i]) {
        if (near[i].some((j) => shade[j])) return false;
        if (!tw[i].some((j) => !shade[j])) return false; // shaded for no reason
      } else if (tw[i].some((j) => !shade[j])) return false; // a repeat left showing
    }
    return joined(n, (i) => !shade[i], near);
  }

  /**
   * Up to `limit` answers, as a list with a `gaveUp` flag. Each square is
   * shaded, white or not known yet. What's settled spreads: a shaded square's
   * neighbors are white; a white square's twins in its row and column are
   * shaded; a square with no twins is white; a square whose twins are all shaded
   * must be white (it has no reason to be shaded). A square whose shading would
   * cut the white and unknown squares in two must be white. When that stalls,
   * each unknown square is tried both ways, and if neither settles it, the
   * search guesses.
   */
  function solveAll(n, cells, limit = 2, maxMs = Infinity) {
    const N = n * n;
    const answers = Object.assign([], { gaveUp: false });
    if (cells.length !== N || cells.some((v) => !(v >= 1))) return answers;
    const near = neighbors(n), tw = twins(n, cells);

    /** Spread what's known. False if a rule is broken. */
    function spread(g) {
      for (let changed = true; changed;) {
        changed = false;
        for (let i = 0; i < N; i++) {
          if (g[i] === SHADED) {
            for (const j of near[i]) {
              if (g[j] === SHADED) return false;
              if (g[j] === UNKNOWN) { g[j] = WHITE; changed = true; }
            }
            if (tw[i].every((j) => g[j] === SHADED)) return false;
          } else if (g[i] === WHITE) {
            for (const j of tw[i]) {
              if (g[j] === WHITE) return false;
              if (g[j] === UNKNOWN) { g[j] = SHADED; changed = true; }
            }
          } else if (!tw[i].length || tw[i].every((j) => g[j] === SHADED)) {
            g[i] = WHITE; changed = true;
          }
        }
        if (changed) continue;
        if (!joined(n, (i) => g[i] !== SHADED, near)) return false;
        // A square whose shading would cut the rest in two must be white.
        for (let i = 0; i < N; i++) {
          if (g[i] !== UNKNOWN) continue;
          if (!joined(n, (j) => j !== i && g[j] !== SHADED, near)) { g[i] = WHITE; changed = true; }
        }
      }
      return true;
    }

    const until = Date.now() + maxMs;
    let nodes = 0;
    (function go(g) {
      if (answers.gaveUp || answers.length >= limit) return;
      if ((++nodes & 15) === 0 && Date.now() > until) { answers.gaveUp = true; return; }
      if (!spread(g)) return;
      // Try each unknown square both ways; a way that breaks a rule forces the other.
      for (let again = true; again;) {
        again = false;
        for (let i = 0; i < N; i++) {
          if (g[i] !== UNKNOWN) continue;
          const a = g.slice(); a[i] = SHADED;
          const okA = spread(a);
          const b = g.slice(); b[i] = WHITE;
          const okB = spread(b);
          if (!okA && !okB) return;
          if (okA !== okB) { g.set(okA ? a : b); again = true; }
        }
        if ((++nodes & 15) === 0 && Date.now() > until) { answers.gaveUp = true; return; }
      }
      const pick = g.indexOf(UNKNOWN);
      if (pick < 0) {
        const shade = Array.from(g, (v) => (v === SHADED ? 1 : 0));
        if (check(n, cells, shade)) answers.push(shade);
        return;
      }
      for (const v of [SHADED, WHITE]) {
        if (answers.gaveUp || answers.length >= limit) return;
        const next = g.slice();
        next[pick] = v;
        go(next);
      }
    })(new Uint8Array(N));
    return answers;
  }

  function solve(n, cells) {
    return solveAll(n, cells, 1)[0] || null;
  }

  /** Puzzles as text: the numbers row by row, split by spaces. */
  function parse(text) {
    const cells = text.trim().split(/\s+/).map(Number);
    return { size: Math.round(Math.sqrt(cells.length)), cells };
  }

  const write = (p) => p.cells.join(" ");

  const api = { SIZES, neighbors, twins, joined, check, solveAll, solve, parse, write };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.HitoriSolver = api;
})(typeof window !== "undefined" ? window : this);
