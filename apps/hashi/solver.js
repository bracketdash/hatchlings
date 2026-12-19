/* Hashi Solver: the rules and the solver, with no page code, so the tests can load it.

   A board is `size` squares across and down, numbered row by row from the top
   left. `cells` holds 0 for water and 1 to 8 for an island that needs that many
   bridges. A bridge runs straight across or down between two islands, over
   water only; there are one or two between any pair; bridges never cross; and
   every island must be joined into one group.

   In a page:  <script src="solver.js"></script>  then HashiSolver.solve(7, cells)
   In Node:    const HashiSolver = require("./solver.js"); */
(function (root) {
  "use strict";

  /**
   * Every pair of islands a bridge could join: the next island to the right of
   * each one, and the next one below. Each is { a, b, across, cross }, with a
   * before b, and `cross` the pairs whose bridge would cross this one.
   */
  function links(size, cells) {
    const list = [];
    for (let i = 0; i < cells.length; i++) {
      if (!cells[i]) continue;
      const r = Math.floor(i / size), c = i % size;
      for (let k = c + 1; k < size; k++) {
        if (cells[r * size + k]) { list.push({ a: i, b: r * size + k, across: true }); break; }
      }
      for (let k = r + 1; k < size; k++) {
        if (cells[k * size + c]) { list.push({ a: i, b: k * size + c, across: false }); break; }
      }
    }
    list.forEach((l) => (l.cross = []));
    for (let x = 0; x < list.length; x++) {
      const h = list[x];
      if (!h.across) continue;
      const hr = Math.floor(h.a / size), c1 = h.a % size, c2 = h.b % size;
      for (let y = 0; y < list.length; y++) {
        const v = list[y];
        if (v.across) continue;
        const vc = v.a % size, r1 = Math.floor(v.a / size), r2 = Math.floor(v.b / size);
        if (vc > c1 && vc < c2 && hr > r1 && hr < r2) {
          h.cross.push(y);
          v.cross.push(x);
        }
      }
    }
    return list;
  }

  /** Is `bridges` ([{ a, b, n }]) an answer to the puzzle? Checks every rule. */
  function check(size, cells, bridges) {
    const all = links(size, cells);
    const n = new Array(all.length).fill(0);
    for (const br of bridges) {
      const k = all.findIndex((l) => (l.a === br.a && l.b === br.b) || (l.a === br.b && l.b === br.a));
      if (k < 0 || !(br.n === 1 || br.n === 2) || n[k]) return false;
      n[k] = br.n;
    }
    for (let k = 0; k < all.length; k++) {
      if (n[k] && all[k].cross.some((y) => n[y])) return false;
    }
    const got = new Array(cells.length).fill(0);
    all.forEach((l, k) => { got[l.a] += n[k]; got[l.b] += n[k]; });
    if (cells.some((v, i) => v && got[i] !== v)) return false;
    return joined(cells, all, (k) => n[k] > 0);
  }

  /** Are all the islands one group, using the links where use(k) is true? */
  function joined(cells, all, use) {
    const islands = [];
    cells.forEach((v, i) => v && islands.push(i));
    if (!islands.length) return false;
    const adj = new Map(islands.map((i) => [i, []]));
    all.forEach((l, k) => { if (use(k)) { adj.get(l.a).push(l.b); adj.get(l.b).push(l.a); } });
    const seen = new Set([islands[0]]);
    const todo = [islands[0]];
    while (todo.length) for (const j of adj.get(todo.pop())) if (!seen.has(j)) { seen.add(j); todo.push(j); }
    return seen.size === islands.length;
  }

  /**
   * Solve the puzzle. Returns { answers, links }: up to `limit` answers, each a
   * list of { a, b, n } bridges. Stop at 2 to learn whether the answer is the only one.
   *
   * Each link has a range of bridges it could still have (0 to 2). Before
   * guessing, the ranges are narrowed until nothing changes: an island can't get
   * more than it needs, or fewer than it could still reach; a bridge rules out
   * any that would cross it; the islands must still be able to join up; and a
   * group that is finished but isn't every island is a dead end. Then the search
   * tries each count for one undecided link and narrows again.
   */
  function solveAll(size, cells, limit = 1) {
    const all = links(size, cells);
    const L = all.length;
    const answers = [];
    const islands = [];
    cells.forEach((v, i) => v && islands.push(i));
    if (!islands.length) return { answers, links: all };
    const at = new Map(islands.map((i) => [i, []])); // the links at each island
    all.forEach((l, k) => { at.get(l.a).push(k); at.get(l.b).push(k); });

    const lo0 = new Int8Array(L);
    const hi0 = new Int8Array(L);
    all.forEach((l, k) => (hi0[k] = Math.min(2, cells[l.a], cells[l.b])));

    function narrow(lo, hi) {
      for (let changed = true; changed; ) {
        changed = false;
        for (let k = 0; k < L; k++) {
          if (lo[k] > 0) {
            for (const y of all[k].cross) {
              if (lo[y] > 0) return false;
              if (hi[y] > 0) { hi[y] = 0; changed = true; }
            }
          }
        }
        for (const i of islands) {
          const need = cells[i];
          let sLo = 0, sHi = 0;
          for (const k of at.get(i)) { sLo += lo[k]; sHi += hi[k]; }
          if (need < sLo || need > sHi) return false;
          for (const k of at.get(i)) {
            const nLo = Math.max(lo[k], need - (sHi - hi[k]));
            const nHi = Math.min(hi[k], need - (sLo - lo[k]));
            if (nLo > nHi) return false;
            if (nLo !== lo[k] || nHi !== hi[k]) { lo[k] = nLo; hi[k] = nHi; changed = true; }
          }
        }
      }
      if (!joined(cells, all, (k) => hi[k] > 0)) return false;
      // A finished group (every island in it has all it needs) must be the whole board.
      const done = (i) => at.get(i).every((k) => lo[k] === hi[k]);
      const seen = new Set();
      for (const s of islands) {
        if (seen.has(s)) continue;
        const group = [s];
        seen.add(s);
        let finished = true;
        for (let g = 0; g < group.length; g++) {
          const i = group[g];
          if (!done(i)) finished = false;
          for (const k of at.get(i)) {
            if (lo[k] === 0) continue;
            const j = all[k].a === i ? all[k].b : all[k].a;
            if (!seen.has(j)) { seen.add(j); group.push(j); }
          }
        }
        if (finished && group.length < islands.length) return false;
      }
      return true;
    }

    function search(lo, hi) {
      if (answers.length >= limit || !narrow(lo, hi)) return;
      // Guess at the island with the fewest undecided links: fewest ways to go wrong.
      let pick = -1, best = Infinity;
      for (const i of islands) {
        let open = 0, first = -1;
        for (const k of at.get(i)) if (lo[k] < hi[k]) { open++; if (first < 0) first = k; }
        if (open && open < best) { best = open; pick = first; }
      }
      if (pick < 0) {
        const bridges = [];
        all.forEach((l, k) => lo[k] && bridges.push({ a: l.a, b: l.b, n: lo[k] }));
        answers.push(bridges);
        return;
      }
      for (let n = hi[pick]; n >= lo[pick] && answers.length < limit; n--) {
        const l2 = lo.slice(), h2 = hi.slice();
        l2[pick] = h2[pick] = n;
        search(l2, h2);
      }
    }

    search(lo0, hi0);
    return { answers, links: all };
  }

  /** One answer as a list of { a, b, n } bridges, or null if none fits. */
  function solve(size, cells) {
    return solveAll(size, cells, 1).answers[0] || null;
  }

  /**
   * Islands that can never get what they need, even with two bridges to every
   * island they can see (an 8 at an edge, a 3 that sees one 1). Empty when none.
   */
  function hopeless(size, cells) {
    const most = new Array(cells.length).fill(0);
    for (const l of links(size, cells)) {
      const n = Math.min(2, cells[l.a], cells[l.b]);
      most[l.a] += n;
      most[l.b] += n;
    }
    const bad = [];
    cells.forEach((v, i) => v && v > most[i] && bad.push(i));
    return bad;
  }

  const api = { links, check, solve, solveAll, hopeless, SIZES: [7, 9, 11] };
  root.HashiSolver = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
