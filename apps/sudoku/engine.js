/* Sudoku Solver: the rules, the solver and the step-by-step hints, shared by the page and the tests.
 *
 * A board is `size` × `size` squares (4, 6 or 9), numbered row by row from 0.
 * A grid is an array of numbers, 0 for an empty square. The rules can add
 * the two long diagonals (X-Sudoku) and, on 9 × 9, four shaded extra boxes
 * (Windoku); each of those must hold every number once, like a row.
 *
 * Hints work the way a person would: rule numbers out of squares with a few
 * well-known techniques until some square has only one place or one number
 * left, then name that square and the reasons that led to it. Each technique
 * is sound, so a puzzle the hints can finish has exactly one answer. When the
 * techniques run dry, the hint comes from the solution found by search.
 */
(function (root) {
  "use strict";

  const HLRandom = root.HLRandom || require("../../logic/random.js");

  const SIZES = { 4: { boxW: 2, boxH: 2 }, 6: { boxW: 3, boxH: 2 }, 9: { boxW: 3, boxH: 3 } };
  const KIND_ORDER = { box: 0, row: 1, column: 2, diagonal: 3, window: 4 };

  const bit = (d) => 1 << d;
  function popcount(m) { let n = 0; while (m) { m &= m - 1; n++; } return n; }
  function digitsOf(m) { const out = []; for (let d = 1; m >> d; d++) if (m & bit(d)) out.push(d); return out; }

  /* ---------- the board ---------- */

  const layouts = new Map();

  /** Everything about a board's shape: its units (rows, columns, boxes and any extras) and each square's peers. */
  function layout(size = 9, rules = {}) {
    if (!SIZES[size]) size = 9;
    const diagonal = !!rules.diagonal;
    const windows = !!rules.windows && size === 9;
    const key = size + (diagonal ? "d" : "") + (windows ? "w" : "");
    if (layouts.has(key)) return layouts.get(key);

    const n = size, cells = n * n;
    const { boxW, boxH } = SIZES[n];
    const units = [];
    const add = (kind, index, list) => units.push({ kind, index, cells: list });
    const range = (k) => Array.from({ length: k }, (_, i) => i);
    for (const r of range(n)) add("row", r, range(n).map((c) => r * n + c));
    for (const c of range(n)) add("column", c, range(n).map((r) => r * n + c));
    const across = n / boxW;
    for (const b of range(n)) {
      const r0 = Math.floor(b / across) * boxH, c0 = (b % across) * boxW;
      add("box", b, range(n).map((i) => (r0 + Math.floor(i / boxW)) * n + c0 + (i % boxW)));
    }
    if (diagonal) {
      add("diagonal", 0, range(n).map((r) => r * n + r));
      add("diagonal", 1, range(n).map((r) => r * n + n - 1 - r));
    }
    if (windows) {
      [[1, 1], [1, 5], [5, 1], [5, 5]].forEach(([r0, c0], i) =>
        add("window", i, range(9).map((k) => (r0 + Math.floor(k / 3)) * 9 + c0 + (k % 3))));
    }

    const unitsOf = Array.from({ length: cells }, () => []);
    units.forEach((u, i) => u.cells.forEach((c) => unitsOf[c].push(i)));
    const member = units.map((u) => { const m = new Uint8Array(cells); u.cells.forEach((c) => { m[c] = 1; }); return m; });
    const peers = unitsOf.map((list, c) => {
      const s = new Set();
      list.forEach((u) => units[u].cells.forEach((p) => { if (p !== c) s.add(p); }));
      return [...s];
    });
    // Boxes first, then rows and columns: the order a person tends to scan in.
    const order = range(units.length).sort((a, b) => KIND_ORDER[units[a].kind] - KIND_ORDER[units[b].kind] || a - b);

    const L = { key, size: n, boxW, boxH, cells, diagonal, windows, units, unitsOf, member, peers, order, all: ((1 << n) - 1) << 1 };
    layouts.set(key, L);
    return L;
  }

  function emptyGrid(L) { return new Array(L.cells).fill(0); }

  /** What each empty square could still be, from the numbers its row, column, box (and extras) already hold. */
  function candidates(L, grid) {
    const cand = new Array(L.cells).fill(0);
    for (let c = 0; c < L.cells; c++) {
      if (grid[c]) continue;
      let m = L.all;
      for (const p of L.peers[c]) if (grid[p]) m &= ~bit(grid[p]);
      cand[c] = m;
    }
    return cand;
  }

  /** Numbers that appear twice in a unit: [{ unit, digit, cells }]. */
  function conflicts(L, grid) {
    const out = [];
    L.order.forEach((u) => {
      const seen = {};
      for (const c of L.units[u].cells) if (grid[c]) (seen[grid[c]] = seen[grid[c]] || []).push(c);
      for (const d in seen) if (seen[d].length > 1) out.push({ unit: u, digit: Number(d), cells: seen[d] });
    });
    return out;
  }

  /* ---------- search ---------- */

  /**
   * Count the answers (up to `limit`) by search, keeping the first one found.
   * Returns { count, solution, gaveUp }: gaveUp is true if the search ran past `maxNodes`.
   */
  function solve(L, grid, { limit = 2, rng = null, maxNodes = 200000 } = {}) {
    const g = grid.slice();
    const used = new Array(L.units.length).fill(0);
    for (let c = 0; c < L.cells; c++) {
      const d = g[c];
      if (!d) continue;
      for (const u of L.unitsOf[c]) {
        if (used[u] & bit(d)) return { count: 0, solution: null, gaveUp: false };
        used[u] |= bit(d);
      }
    }
    const empties = [];
    for (let c = 0; c < L.cells; c++) if (!g[c]) empties.push(c);
    let count = 0, solution = null, nodes = 0, gaveUp = false;

    (function search() {
      if (++nodes > maxNodes) { gaveUp = true; return; }
      let best = -1, bestMask = 0, bestCount = 99;
      for (const c of empties) {
        if (g[c]) continue;
        let m = L.all;
        for (const u of L.unitsOf[c]) m &= ~used[u];
        const k = popcount(m);
        if (k === 0) return;
        if (k < bestCount) { best = c; bestMask = m; bestCount = k; if (k === 1) break; }
      }
      if (best < 0) { count++; if (!solution) solution = g.slice(); return; }
      const ds = digitsOf(bestMask);
      if (rng) HLRandom.shuffle(ds, rng);
      for (const d of ds) {
        g[best] = d;
        for (const u of L.unitsOf[best]) used[u] |= bit(d);
        search();
        for (const u of L.unitsOf[best]) used[u] &= ~bit(d);
        g[best] = 0;
        if (count >= limit || gaveUp) return;
      }
    })();
    return { count, solution, gaveUp };
  }

  /* ---------- techniques ---------- */
  // Each returns a placement { type: "place", ... } or an elimination { type: "elim", elims: [[cell, mask]], ... },
  // with `uses`: the squares and numbers whose candidates it relied on, for trimming the hint's reasons.

  const RANK = { hidden: 1, naked: 1, locked: 2, nakedPair: 3, hiddenPair: 3, nakedTriple: 4, hiddenTriple: 4, xwing: 5 };

  function hiddenSingle(L, g, cand, boxes) {
    for (const u of L.order) {
      const U = L.units[u];
      if ((U.kind === "box") !== boxes) continue;
      for (let d = 1; d <= L.size; d++) {
        let pos = -1, count = 0;
        for (const c of U.cells) {
          if (g[c] === d) { count = -1; break; }
          if (!g[c] && cand[c] & bit(d)) { count++; pos = c; }
        }
        if (count === 1) return { type: "place", kind: "hidden", cell: pos, digit: d, unit: u, uses: [{ cells: U.cells, mask: bit(d) }] };
      }
    }
    return null;
  }

  function nakedSingle(L, g, cand) {
    for (let c = 0; c < L.cells; c++) {
      if (!g[c] && cand[c] && popcount(cand[c]) === 1) {
        return { type: "place", kind: "naked", cell: c, digit: digitsOf(cand[c])[0], uses: [{ cells: [c], mask: L.all }] };
      }
    }
    return null;
  }

  function placement(L, g, cand) {
    return hiddenSingle(L, g, cand, true) || nakedSingle(L, g, cand) || hiddenSingle(L, g, cand, false);
  }

  /** A number confined to where two units overlap can't be anywhere else in the second unit. */
  function locked(L, g, cand) {
    for (const a of L.order) {
      const A = L.units[a];
      for (let d = 1; d <= L.size; d++) {
        const b = bit(d);
        const P = A.cells.filter((c) => !g[c] && cand[c] & b);
        if (P.length < 2) continue;
        for (const o of L.unitsOf[P[0]]) {
          if (o === a || !P.every((c) => L.member[o][c])) continue;
          const removed = L.units[o].cells.filter((c) => !L.member[a][c] && !g[c] && cand[c] & b);
          if (removed.length) {
            return { type: "elim", kind: "locked", digit: d, unit: a, other: o, cells: P, elims: removed.map((c) => [c, b]), uses: [{ cells: A.cells, mask: b }] };
          }
        }
      }
    }
    return null;
  }

  function combos(list, k, start = 0, pick = [], out = []) {
    if (pick.length === k) { out.push(pick.slice()); return out; }
    for (let i = start; i < list.length; i++) { pick.push(list[i]); combos(list, k, i + 1, pick, out); pick.pop(); }
    return out;
  }

  /** k squares in a unit that can only hold k numbers between them: no other square there can hold those. */
  function nakedSubset(L, g, cand, k) {
    for (const u of L.order) {
      const U = L.units[u];
      const open = U.cells.filter((c) => !g[c] && popcount(cand[c]) >= 2 && popcount(cand[c]) <= k);
      if (open.length < k) continue;
      for (const set of combos(open, k)) {
        const union = set.reduce((m, c) => m | cand[c], 0);
        if (popcount(union) !== k) continue;
        const removed = U.cells.filter((c) => !g[c] && !set.includes(c) && cand[c] & union);
        if (removed.length) {
          return { type: "elim", kind: k === 2 ? "nakedPair" : "nakedTriple", unit: u, cells: set, digits: digitsOf(union),
            elims: removed.map((c) => [c, cand[c] & union]), uses: [{ cells: set, mask: L.all }] };
        }
      }
    }
    return null;
  }

  /** k numbers that can only go in the same k squares of a unit: those squares can't hold anything else. */
  function hiddenSubset(L, g, cand, k) {
    for (const u of L.order) {
      const U = L.units[u];
      const where = {};
      const ds = [];
      for (let d = 1; d <= L.size; d++) {
        if (U.cells.some((c) => g[c] === d)) continue;
        const P = U.cells.filter((c) => !g[c] && cand[c] & bit(d));
        if (P.length >= 2 && P.length <= k) { where[d] = P; ds.push(d); }
      }
      if (ds.length < k) continue;
      for (const set of combos(ds, k)) {
        const squares = [...new Set(set.flatMap((d) => where[d]))];
        if (squares.length !== k) continue;
        const mask = set.reduce((m, d) => m | bit(d), 0);
        const elims = squares.filter((c) => cand[c] & ~mask).map((c) => [c, cand[c] & ~mask]);
        if (elims.length) {
          return { type: "elim", kind: k === 2 ? "hiddenPair" : "hiddenTriple", unit: u, cells: squares.sort((a, b) => a - b), digits: set,
            elims, uses: [{ cells: U.cells, mask }] };
        }
      }
    }
    return null;
  }

  /** A number with exactly two places in each of two rows, in the same two columns (or the other way round). */
  function xwing(L, g, cand) {
    const n = L.size;
    for (const lineKind of ["row", "column"]) {
      const crossOf = (c) => (lineKind === "row" ? n + (c % n) : Math.floor(c / n));
      for (let d = 1; d <= n; d++) {
        const b = bit(d);
        const lines = [];
        for (let i = 0; i < n; i++) {
          const li = lineKind === "row" ? i : n + i;
          const P = L.units[li].cells.filter((c) => !g[c] && cand[c] & b);
          if (P.length === 2) lines.push({ li, P, crosses: P.map(crossOf) });
        }
        for (let i = 0; i < lines.length; i++) {
          for (let j = i + 1; j < lines.length; j++) {
            const A = lines[i], B = lines[j];
            if (A.crosses[0] !== B.crosses[0] || A.crosses[1] !== B.crosses[1]) continue;
            const removed = [];
            for (const x of A.crosses) {
              for (const c of L.units[x].cells) {
                if (L.member[A.li][c] || L.member[B.li][c]) continue;
                if (!g[c] && cand[c] & b) removed.push(c);
              }
            }
            if (removed.length) {
              return { type: "elim", kind: "xwing", digit: d, lines: [A.li, B.li], crosses: A.crosses.slice(),
                cells: [...A.P, ...B.P], elims: removed.map((c) => [c, b]),
                uses: [{ cells: [...L.units[A.li].cells, ...L.units[B.li].cells], mask: b }] };
            }
          }
        }
      }
    }
    return null;
  }

  const ELIMINATIONS = [
    locked,
    (L, g, c) => nakedSubset(L, g, c, 2),
    (L, g, c) => hiddenSubset(L, g, c, 2),
    (L, g, c) => nakedSubset(L, g, c, 3),
    (L, g, c) => hiddenSubset(L, g, c, 3),
    xwing,
  ];

  function elimination(L, g, cand, maxRank = 99) {
    for (const t of ELIMINATIONS) {
      const e = t(L, g, cand);
      if (e && RANK[e.kind] <= maxRank) return e;
      if (e) return null;
    }
    return null;
  }

  /** Keep only the steps the placement depends on, following what each step relied on back through the earlier ones. */
  function trim(place, steps) {
    const needs = place.uses.slice();
    const kept = [];
    for (let i = steps.length - 1; i >= 0; i--) {
      const s = steps[i];
      const matters = s.elims.some(([c, m]) => needs.some((n) => m & n.mask && n.cells.includes(c)));
      if (matters) { kept.unshift(s); needs.push(...s.uses); }
    }
    return kept;
  }

  /**
   * The next square a person could fill, and why: { cell, digit, kind, unit, steps, guess }.
   * `steps` are the ruling-out steps it needs, in order. `guess` is true when no technique
   * reaches a square and the answer comes from the solution. Null if the board has no answer.
   */
  function hint(L, grid) {
    const g = grid.slice();
    const cand = candidates(L, g);
    for (let c = 0; c < L.cells; c++) if (!g[c] && !cand[c]) return null;
    const steps = [];
    for (let i = 0; i < 1000; i++) {
      const p = placement(L, g, cand);
      if (p) return { cell: p.cell, digit: p.digit, kind: p.kind, unit: p.unit === undefined ? null : p.unit, steps: trim(p, steps), guess: false };
      const e = elimination(L, g, cand);
      if (!e) break;
      for (const [c, m] of e.elims) cand[c] &= ~m;
      steps.push(e);
    }
    // No technique gets further: take the open square with the fewest options from the solution.
    const { count, solution } = solve(L, grid, { limit: 1 });
    if (!count) return null;
    const fresh = candidates(L, grid);
    let best = -1;
    for (let c = 0; c < L.cells; c++) {
      if (!grid[c] && (best < 0 || popcount(fresh[c]) < popcount(fresh[best]))) best = c;
    }
    return best < 0 ? null : { cell: best, digit: solution[best], kind: "guess", unit: null, steps: [], guess: true };
  }

  /**
   * Fill in as much as the techniques allow (up to `maxRank`, see RANK).
   * Returns { solved, grid, hardest }: hardest is the highest rank used.
   */
  function logicSolve(L, grid, maxRank = 99) {
    const g = grid.slice();
    const cand = candidates(L, g);
    let hardest = 0;
    for (let i = 0; i < 5000; i++) {
      const p = placement(L, g, cand);
      if (p) {
        g[p.cell] = p.digit;
        cand[p.cell] = 0;
        for (const q of L.peers[p.cell]) cand[q] &= ~bit(p.digit);
        hardest = Math.max(hardest, RANK[p.kind]);
        continue;
      }
      const e = elimination(L, g, cand, maxRank);
      if (!e) break;
      for (const [c, m] of e.elims) cand[c] &= ~m;
      hardest = Math.max(hardest, RANK[e.kind]);
    }
    return { solved: g.every((v) => v), grid: g, hardest };
  }

  /**
   * A fresh puzzle with one answer, solvable with techniques up to `maxRank`.
   * Clues are taken away in mirrored pairs (the usual look) for as long as the puzzle stays solvable.
   */
  function generate(size = 9, rules = {}, { rng = Math.random, maxRank = 2 } = {}) {
    const L = layout(size, rules);
    let full = null;
    for (let tries = 0; !full && tries < 20; tries++) full = solve(L, emptyGrid(L), { limit: 1, rng }).solution;
    if (!full) return emptyGrid(L);
    const puzzle = full.slice();
    const cells = HLRandom.shuffle(Array.from({ length: L.cells }, (_, i) => i), rng);
    for (const c of cells) {
      const pair = [...new Set([c, L.cells - 1 - c])];
      if (!puzzle[c]) continue;
      const kept = pair.map((p) => puzzle[p]);
      pair.forEach((p) => { puzzle[p] = 0; });
      if (!logicSolve(L, puzzle, maxRank).solved) pair.forEach((p, i) => { puzzle[p] = kept[i]; });
    }
    return puzzle;
  }

  /* ---------- in words ---------- */

  function cellName(L, c) { return `row ${Math.floor(c / L.size) + 1}, column ${(c % L.size) + 1}`; }

  function boxPlace(L, i) {
    const across = L.size / L.boxW, down = L.size / L.boxH;
    const v = down === 3 ? ["top", "middle", "bottom"][Math.floor(i / across)] : ["top", "bottom"][Math.floor(i / across)];
    const h = across === 3 ? ["left", "middle", "right"][i % across] : ["left", "right"][i % across];
    return v === "middle" && h === "middle" ? "centre" : `${v}-${h}`;
  }

  function unitName(L, u) {
    const U = L.units[u];
    switch (U.kind) {
      case "row": return `row ${U.index + 1}`;
      case "column": return `column ${U.index + 1}`;
      case "box": return `the ${boxPlace(L, U.index)} box`;
      case "diagonal": return U.index === 0 ? "the diagonal from the top left" : "the diagonal from the top right";
      default: return `the ${["top-left", "top-right", "bottom-left", "bottom-right"][U.index]} shaded box`;
    }
  }

  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  const an = (d) => (d === 8 ? `an ${d}` : `a ${d}`);
  const NUMBER_WORDS = ["", "one", "two", "three"];
  function list(items, joiner) {
    return items.length < 3 ? items.join(` ${joiner} `) : `${items.slice(0, -1).join(", ")} ${joiner} ${items[items.length - 1]}`;
  }

  /** Where a square's numbers come from, in words: "row, column or box", plus any extras it sits in. */
  function homes(L, c) {
    const kinds = [];
    for (const u of L.unitsOf[c]) {
      const k = L.units[u].kind === "window" ? "shaded box" : L.units[u].kind;
      if (!kinds.includes(k)) kinds.push(k);
    }
    return list(kinds, "or");
  }

  function stepText(L, s) {
    switch (s.kind) {
      case "locked":
        return `${cap(unitName(L, s.unit))} has to have its ${s.digit} where it overlaps ${unitName(L, s.other)}, so nowhere else in ${unitName(L, s.other)} can be ${s.digit}.`;
      case "nakedPair":
      case "nakedTriple":
        return `The ${NUMBER_WORDS[s.cells.length]} marked squares in ${unitName(L, s.unit)} can only be ${list(s.digits, "or")}, so no other square there can be ${s.cells.length === 2 ? "either" : "any of those"}.`;
      case "hiddenPair":
      case "hiddenTriple":
        return `In ${unitName(L, s.unit)}, ${list(s.digits, "and")} can only go in the ${NUMBER_WORDS[s.cells.length]} marked squares, so those squares can't be anything else.`;
      case "xwing": {
        const line = L.units[s.lines[0]].kind;
        const cross = line === "row" ? "column" : "row";
        const lines = s.lines.map((u) => L.units[u].index + 1).sort((a, b) => a - b);
        const crosses = s.crosses.map((u) => L.units[u].index + 1).sort((a, b) => a - b);
        return `In ${line}s ${lines[0]} and ${lines[1]}, the ${s.digit} can only be in ${cross}s ${crosses[0]} and ${crosses[1]}, so no other square in those ${cross}s can be ${s.digit}.`;
      }
      default: return "";
    }
  }

  /** A hint in words: { answer, why, steps } for the page. */
  function explain(L, h) {
    const answer = `${h.digit} goes in ${cellName(L, h.cell)}`;
    let why;
    if (h.guess) why = "There's no simple step left here, so this one comes straight from the solution.";
    else if (h.kind === "hidden") why = `It's the only square in ${unitName(L, h.unit)} where ${an(h.digit)} can go.`;
    else if (h.steps.length) why = `With those ruled out, ${h.digit} is the only number left for it.`;
    else why = `Every other number is already in its ${homes(L, h.cell)}.`;
    return { answer, why, steps: h.steps.map((s) => stepText(L, s)) };
  }

  /* ---------- the advice ---------- */

  /**
   * The filled squares that are probably wrong when a board has no answer: each one,
   * taken out on its own, lets the rest be solved. Empty if no single square does it.
   */
  function suspects(L, grid, by) {
    const out = [];
    const g = grid.slice();
    for (let c = 0; c < L.cells; c++) {
      if (!g[c] || (by && by[c])) continue;
      const keep = g[c];
      g[c] = 0;
      if (solve(L, g, { limit: 1, maxNodes: 20000 }).count) out.push(c);
      g[c] = keep;
    }
    return out;
  }

  /**
   * Everything the page shows about a board state ({ size, diagonal, windows, grid, by }):
   *   mode "empty"   nothing typed in yet
   *   mode "clash"   a number twice in a unit: clashes [{ unit, digit, cells }], plus the first in words
   *   mode "none"    no answer fits: suspects, the squares most likely to be wrong
   *   mode "open"    more than one answer fits (still typing the puzzle in)
   *   mode "unknown" too open to check quickly
   *   mode "solved"  every square filled, no clashes
   *   mode "hint"    the next step: hint, words, and the solution
   */
  function analyse(state) {
    const L = layout(state.size, state);
    const grid = state.grid;
    const filled = grid.filter(Boolean).length;
    const base = { layout: L, filled };
    if (!filled) return { ...base, mode: "empty" };
    const clashes = conflicts(L, grid);
    if (clashes.length) {
      const first = clashes[0];
      return { ...base, mode: "clash", clashes, title: `Two ${first.digit}s in ${unitName(L, first.unit)}` };
    }
    if (filled === L.cells) {
      const kinds = [...new Set(L.units.map((u) => (u.kind === "window" ? "shaded box" : u.kind)))];
      return { ...base, mode: "solved", title: `Every ${list(kinds, "and")} is complete.` };
    }
    const r = solve(L, grid, { limit: 2 });
    if (r.gaveUp) return { ...base, mode: "unknown" };
    if (!r.count) {
      const s = suspects(L, grid, state.by);
      return { ...base, mode: "none", suspects: s.length <= 6 ? s : [] };
    }
    if (r.count > 1) return { ...base, mode: "open" };
    const h = hint(L, grid);
    return { ...base, mode: "hint", hint: h, words: explain(L, h), solution: r.solution };
  }

  /* ---------- saving ---------- */

  /** A clean board state from saved data: { size, diagonal, windows, grid, by }, `by` marking squares the helper filled. */
  function normalize(saved) {
    const s = saved && typeof saved === "object" ? saved : {};
    const size = SIZES[s.size] ? s.size : 9;
    const L = layout(size, s);
    const grid = emptyGrid(L), by = emptyGrid(L);
    if (Array.isArray(s.grid) && s.grid.length === L.cells) {
      s.grid.forEach((v, i) => { if (Number.isInteger(v) && v >= 1 && v <= size) { grid[i] = v; by[i] = Array.isArray(s.by) && s.by[i] ? 1 : 0; } });
    }
    return { size, diagonal: L.diagonal, windows: L.windows, grid, by };
  }

  /** Read a puzzle typed or pasted as text: digits for numbers, and 0 . - _ * or spaces between them for blanks. */
  function parse(text, size) {
    // Drop divider lines such as +---+---+, then the bars between boxes.
    const rows = String(text).split(/\r?\n/).filter((line) => /[0-9]/.test(line) || !/^[\s\-+|=]+$/.test(line));
    const chars = rows.join("").replace(/[\t|+]/g, "").split("").filter((ch) => /[0-9.\-_*xX ]/.test(ch));
    // Spaces only count as blanks when nothing else marks them.
    const marks = chars.some((ch) => /[0.\-_*xX]/.test(ch)) ? chars.filter((ch) => ch !== " ") : chars;
    if (marks.length !== size * size) return null;
    const grid = marks.map((ch) => (/[1-9]/.test(ch) ? Number(ch) : 0));
    return grid.every((v) => v <= size) ? grid : null;
  }

  const api = {
    SIZES, RANK,
    techniques: { hiddenSingle, nakedSingle, locked, nakedSubset, hiddenSubset, xwing },
    layout, emptyGrid, candidates, conflicts, solve, hint, logicSolve, generate,
    cellName, unitName, explain, suspects, analyse, normalize, parse, digitsOf, popcount,
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Sudoku = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
