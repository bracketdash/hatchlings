/* Slitherlink Solver: the rules and the solver, with no page code, so the tests can load it.

   A board is `size` squares across and down, numbered row by row from the top
   left. `cells` holds -1 for a square with no clue, or 0 to 3: how many of its
   four sides the loop runs along. The loop runs along the lines between the
   dots, never branches or crosses itself, and is one closed loop.

   Lines are numbered: first the ones across, row of dots by row of dots
   ((size + 1) rows of `size`), then the ones down ((size) rows of size + 1).
   An answer is the list of line numbers the loop uses.

   In a page:  <script src="solver.js"></script>  then SlitherlinkSolver.solve(5, cells)
   In Node:    const SlitherlinkSolver = require("./solver.js"); */
(function (root) {
  "use strict";

  const shapes = new Map();

  /**
   * The lines of a board: each line's two dots (`ends`) and the two squares on
   * either side (`beside`, -1 off the board), each square's four sides, and the
   * lines at each dot. Worked out once per size, then kept, so don't change them.
   */
  function shape(size) {
    if (shapes.has(size)) return shapes.get(size);
    const n = size, across = (n + 1) * n, lines = across + n * (n + 1);
    const dot = (r, c) => r * (n + 1) + c;
    const sq = (r, c) => (r < 0 || c < 0 || r >= n || c >= n ? -1 : r * n + c);
    const ends = [], beside = [];
    for (let r = 0; r <= n; r++) for (let c = 0; c < n; c++) { ends.push([dot(r, c), dot(r, c + 1)]); beside.push([sq(r - 1, c), sq(r, c)]); }
    for (let r = 0; r < n; r++) for (let c = 0; c <= n; c++) { ends.push([dot(r, c), dot(r + 1, c)]); beside.push([sq(r, c - 1), sq(r, c)]); }
    const sides = [];
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        sides.push([r * n + c, (r + 1) * n + c, across + r * (n + 1) + c, across + r * (n + 1) + c + 1]);
      }
    }
    const at = Array.from({ length: (n + 1) * (n + 1) }, () => []);
    ends.forEach(([a, b], k) => { at[a].push(k); at[b].push(k); });
    const s = { size: n, lines, across, ends, beside, sides, at };
    shapes.set(size, s);
    return s;
  }

  /** Is `loop` (a list of line numbers) an answer? Checks every rule. */
  function check(size, cells, loop) {
    const s = shape(size);
    const on = new Uint8Array(s.lines);
    for (const k of loop) {
      if (!Number.isInteger(k) || k < 0 || k >= s.lines || on[k]) return false;
      on[k] = 1;
    }
    if (!loop.length) return false;
    for (let i = 0; i < cells.length; i++) {
      if (cells[i] >= 0 && s.sides[i].reduce((t, k) => t + on[k], 0) !== cells[i]) return false;
    }
    if (s.at.some((list) => { const d = list.reduce((t, k) => t + on[k], 0); return d !== 0 && d !== 2; })) return false;
    // One loop: walking from any line reaches them all.
    const seen = new Set([loop[0]]), todo = [loop[0]];
    while (todo.length) {
      const k = todo.pop();
      for (const d of s.ends[k]) for (const j of s.at[d]) if (on[j] && !seen.has(j)) { seen.add(j); todo.push(j); }
    }
    return seen.size === loop.length;
  }

  /**
   * Solve the puzzle. Returns up to `limit` answers, each a sorted list of line
   * numbers, as a list with a `gaveUp` flag: true if it stopped after `maxMs`
   * milliseconds without finishing, so the list may be short. Stop at 2 to
   * learn whether the answer is the only one.
   *
   * The solver colors the squares instead of the lines: each square is inside
   * the loop or outside it, and so is everything off the board. A line is on
   * exactly where the squares on its two sides differ, so a clue counts the
   * neighbors that differ from its square, and around each dot the four squares
   * can't alternate in, out, in, out (that would put four lines on one dot).
   *
   * Squares are grouped by what's known about them, as "same as" and "opposite
   * of" (a 0's neighbors are all the same as it). Before guessing, every clue and
   * every dot looks at the groups of its squares, tries each way of coloring
   * them, and keeps whatever all the ways that work agree on. The inside must
   * stay able to join up, and the outside able to reach the edge, or there'd be
   * more than one loop. Then the search colors one more square and narrows again.
   */
  function solveAll(size, cells, limit = 1, maxMs = Infinity) {
    const s = shape(size);
    const n = size, N = n * n, OUT = N;
    const answers = Object.assign([], { gaveUp: false });
    const until = Date.now() + maxMs;
    const late = () => answers.gaveUp || (Date.now() > until && (answers.gaveUp = true));
    if (!cells.some((v) => v >= 0)) return answers; // no clues: any loop would do
    const sq = (r, c) => (r < 0 || c < 0 || r >= n || c >= n ? OUT : r * n + c);
    const near = []; // each square's 4 neighbors, OUT off the board
    for (let i = 0; i < N; i++) {
      const r = Math.floor(i / n), c = i % n;
      near.push([sq(r - 1, c), sq(r + 1, c), sq(r, c - 1), sq(r, c + 1)]);
    }
    // Each clue: its square, then its neighbors, and how many must differ.
    const clues = [];
    cells.forEach((v, i) => v >= 0 && clues.push({ nodes: [i, ...near[i]], need: v }));
    // Each dot: the four squares around it, clockwise.
    const dots = [];
    for (let r = 0; r <= n; r++) {
      for (let c = 0; c <= n; c++) {
        const four = [sq(r - 1, c - 1), sq(r - 1, c), sq(r, c), sq(r, c - 1)];
        if (four.some((x) => x !== OUT)) dots.push(four);
      }
    }
    const clueOk = (col, need) => {
      let d = 0;
      for (let k = 1; k < col.length; k++) if (col[k] !== col[0]) d++;
      return d === need;
    };
    const dotOk = (col) => !(col[0] === col[2] && col[1] === col[3] && col[0] !== col[1]);

    // Groups with parity: up[x] is x's parent, flip[x] is 1 when x is the opposite of it.
    function find(g, x) {
      let p = 0;
      while (g.up[x] !== x) { p ^= g.flip[x]; x = g.up[x]; }
      return [x, p];
    }
    /** Say a and b differ (p = 1) or match (p = 0). False if that contradicts what's known. */
    function join(g, a, b, p) {
      const [ra, pa] = find(g, a), [rb, pb] = find(g, b);
      if (ra === rb) return (pa ^ pb) === p;
      g.up[rb] = ra;
      g.flip[rb] = pa ^ pb ^ p;
      g.changed = true;
      return true;
    }

    /** Try every coloring of the groups `nodes` belong to; keep what all the good ones agree on. */
    function local(g, nodes, ok) {
      const roots = [], at = [], par = [];
      for (const x of nodes) {
        const [r, p] = find(g, x);
        let k = roots.indexOf(r);
        if (k < 0) { k = roots.length; roots.push(r); }
        at.push(k);
        par.push(p);
      }
      const R = roots.length;
      const col = new Array(nodes.length);
      const good = [];
      // Only how the groups compare matters, so the first group is always 0.
      for (let m = 0; m < 1 << R; m += 2) {
        for (let i = 0; i < nodes.length; i++) col[i] = ((m >> at[i]) & 1) ^ par[i];
        if (ok(col)) good.push(m);
      }
      if (!good.length) return false;
      for (let a = 0; a < R; a++) {
        for (let b = a + 1; b < R; b++) {
          const rel = ((good[0] >> a) ^ (good[0] >> b)) & 1;
          if (good.every((m) => (((m >> a) ^ (m >> b)) & 1) === rel) && !join(g, roots[a], roots[b], rel)) return false;
        }
      }
      return true;
    }

    /** Each square: 0 outside, 1 inside, -1 not known yet. */
    function colors(g) {
      const [ro, po] = find(g, OUT);
      const out = new Int8Array(N);
      for (let i = 0; i < N; i++) {
        const [r, p] = find(g, i);
        out[i] = r === ro ? p ^ po : -1;
      }
      return out;
    }

    /** The inside must be able to join up, and every outside square must be able to reach the edge. */
    function canJoin(col) {
      const reach = (starts, through) => {
        const seen = new Uint8Array(N);
        const todo = [];
        for (const i of starts) if (!seen[i]) { seen[i] = 1; todo.push(i); }
        while (todo.length) {
          const i = todo.pop();
          for (const j of near[i]) if (j !== OUT && !seen[j] && through(j)) { seen[j] = 1; todo.push(j); }
        }
        return seen;
      };
      const ins = [], edge = [];
      for (let i = 0; i < N; i++) {
        if (col[i] === 1) ins.push(i);
        else if (near[i].includes(OUT)) edge.push(i);
      }
      if (ins.length) {
        const seen = reach([ins[0]], (j) => col[j] !== 0);
        if (ins.some((i) => !seen[i])) return false;
      }
      const seen = reach(edge, (j) => col[j] !== 1);
      for (let i = 0; i < N; i++) if (col[i] === 0 && !seen[i]) return false;
      return true;
    }

    function narrow(g) {
      do {
        g.changed = false;
        for (const c of clues) if (!local(g, c.nodes, (col) => clueOk(col, c.need))) return false;
        for (const d of dots) if (!local(g, d, dotOk)) return false;
      } while (g.changed);
      return canJoin(colors(g));
    }

    const copy = (g) => ({ up: g.up.slice(), flip: g.flip.slice(), changed: false });

    /**
     * Look one step ahead: color each group not known yet inside, then outside,
     * and narrow. If one way fails at once, the group must be the other way.
     */
    function probe(g) {
      for (let again = true; again; ) {
        again = false;
        const col = colors(g), tried = new Set();
        for (let i = 0; i < N; i++) {
          if (col[i] !== -1) continue;
          const r = find(g, i)[0];
          if (tried.has(r)) continue;
          tried.add(r);
          if (late()) return false;
          for (const inside of [1, 0]) {
            const t = copy(g);
            if (join(t, OUT, r, inside) && narrow(t)) continue;
            if (!join(g, OUT, r, 1 - inside) || !narrow(g)) return false;
            again = true;
            break;
          }
          if (again) break;
        }
      }
      return true;
    }

    function search(g) {
      if (answers.length >= limit || late() || !narrow(g) || !probe(g)) return;
      const col = colors(g);
      // Color next the biggest group not known yet: one guess settles the most squares.
      const count = new Map();
      let pick = -1, best = 0;
      for (let i = 0; i < N; i++) {
        if (col[i] !== -1) continue;
        const r = find(g, i)[0];
        const c = (count.get(r) || 0) + 1;
        count.set(r, c);
        if (c > best) { best = c; pick = i; }
      }
      if (pick < 0) {
        const loop = [];
        s.beside.forEach(([a, b], k) => {
          if ((a < 0 ? 0 : col[a]) !== (b < 0 ? 0 : col[b])) loop.push(k);
        });
        if (loop.length && check(size, cells, loop)) answers.push(loop);
        return;
      }
      for (const inside of [1, 0]) {
        if (answers.length >= limit || answers.gaveUp) return;
        const next = copy(g);
        if (join(next, OUT, pick, inside)) search(next);
      }
    }

    const up = new Int16Array(N + 1).map((_, i) => i);
    search({ up, flip: new Uint8Array(N + 1), changed: false });
    return answers;
  }

  /** One answer as a list of line numbers, or null if none fits (or it ran out of time). */
  function solve(size, cells) {
    return solveAll(size, cells, 1)[0] || null;
  }

  const api = { shape, check, solve, solveAll, SIZES: [5, 7, 10] };
  root.SlitherlinkSolver = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
