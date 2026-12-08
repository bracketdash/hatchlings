'use strict';

/*
 * Tiwanaku puzzle engine: board model, region detection, random puzzle
 * generator and a constraint solver. No DOM code lives here.
 *
 * Puzzle rules modelled:
 *   - Orthogonally connected tiles of the same terrain form one region.
 *   - A region has 1..MAX_CROP tiles; a region of N tiles holds crops 1..N once each.
 *   - Two regions of the same terrain never touch, not even diagonally.
 *   - Two equal crops may never touch, not even diagonally.
 */

/*
 * Game configuration: the terrains and crops of the board game.
 * icon: id of an SVG symbol in index.html; key: Build-mode keyboard shortcut;
 * light: a pale tile that needs dark text on it.
 * The order of TERRAINS is stored in saved games, so add new ones at the end.
 */
const TERRAINS = [
  { name: 'Grass', color: '#5f9e48', icon: 'i-grass', key: 'g' },
  { name: 'Rock',  color: '#8b8681', icon: 'i-rock',  key: 'r' },
  { name: 'Dirt',  color: '#b0683a', icon: 'i-dirt',  key: 'd' },
  { name: 'Sand',  color: '#e3bb62', icon: 'i-sand',  key: 's', light: true },
];
/* Crops by level: a crop's level is the number the puzzle logic works with. */
const CROPS = [
  { name: 'Sweet Potato', color: '#8b5a2b', icon: 'i-potato' },
  { name: 'Coca Leaf',    color: '#3b8a37', icon: 'i-coca' },
  { name: 'Chili',        color: '#d1392d', icon: 'i-chili' },
  { name: 'Corn',         color: '#d49400', icon: 'i-corn' },
  { name: 'Quinoa',       color: '#8a46b0', icon: 'i-quinoa' },
];
const MAX_CROP = CROPS.length;
/** "Chili (3)" */
const cropName = v => `${CROPS[v - 1].name} (${v})`;
const DEFAULT_ROWS = 5;
const DEFAULT_COLS = 9;

const Puzzle = (() => {
  /* ---------- grid helpers ---------- */

  const neighborCache = new Map();

  /** Orthogonal and 8-way neighbour lists for every cell of a rows x cols grid. */
  function neighbors(rows, cols) {
    const key = rows + 'x' + cols;
    let nb = neighborCache.get(key);
    if (nb) return nb;
    const orth = [], around = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const o = [], a = [];
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (!dr && !dc) continue;
            const rr = r + dr, cc = c + dc;
            if (rr < 0 || cc < 0 || rr >= rows || cc >= cols) continue;
            const j = rr * cols + cc;
            a.push(j);
            if (!dr || !dc) o.push(j);
          }
        }
        orth.push(o);
        around.push(a);
      }
    }
    nb = { orth, around };
    neighborCache.set(key, nb);
    return nb;
  }

  /** A board: terrain[i] is a TERRAINS index or null (unrevealed); crop[i] is 1..MAX_CROP or null. */
  function makeBoard(rows, cols) {
    return { rows, cols, terrain: new Array(rows * cols).fill(null), crop: new Array(rows * cols).fill(null) };
  }

  function cloneBoard(b) {
    return { rows: b.rows, cols: b.cols, terrain: b.terrain.slice(), crop: b.crop.slice() };
  }

  /** True when everything revealed on `board` agrees with `solution`. */
  function consistentWith(board, solution) {
    if (board.rows !== solution.rows || board.cols !== solution.cols) return false;
    for (let i = 0; i < board.terrain.length; i++) {
      if (board.terrain[i] !== null && board.terrain[i] !== solution.terrain[i]) return false;
      if (board.crop[i] !== null && board.crop[i] !== solution.crop[i]) return false;
    }
    return true;
  }

  /* ---------- bit helpers (crop sets as bitmasks, bit v = crop v) ---------- */

  const maskUpTo = k => (1 << (k + 1)) - 2;

  function bitsOf(m) {
    const out = [];
    for (let v = 1; v <= MAX_CROP; v++) if (m & (1 << v)) out.push(v);
    return out;
  }

  function popcount(m) {
    let c = 0;
    while (m) { m &= m - 1; c++; }
    return c;
  }

  function shuffle(a, rng) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function pickWeighted(weights, rng) {
    let x = rng() * weights.reduce((s, w) => s + w, 0);
    for (let k = 0; k < weights.length; k++) {
      x -= weights[k];
      if (x < 0) return k;
    }
    return weights.length - 1;
  }

  /* ---------- regions ---------- */

  /**
   * Connected same-terrain components of the revealed tiles.
   * id[i] is the region index of cell i (-1 if unrevealed).
   * A region is `closed` when none of its orthogonal neighbours is unrevealed,
   * i.e. it cannot grow any further.
   */
  function findRegions(b) {
    const { orth } = neighbors(b.rows, b.cols);
    const n = b.rows * b.cols, id = new Array(n).fill(-1), list = [];
    for (let i = 0; i < n; i++) {
      if (b.terrain[i] === null || id[i] !== -1) continue;
      const t = b.terrain[i], reg = { terrain: t, cells: [], closed: true };
      const stack = [i];
      id[i] = list.length;
      while (stack.length) {
        const k = stack.pop();
        reg.cells.push(k);
        for (const j of orth[k]) {
          if (b.terrain[j] === null) reg.closed = false;
          else if (b.terrain[j] === t && id[j] === -1) { id[j] = list.length; stack.push(j); }
        }
      }
      list.push(reg);
    }
    return { id, list };
  }

  /* ---------- constraint search ---------- */

  /**
   * Constraint propagation to a fixed point. Narrows `dom` in place; false on contradiction.
   *  - a tile with one crop left removes it from all its peers (same region / touching);
   *  - in a closed region, a crop that fits only one tile must go there.
   */
  function propagate(dom, model) {
    const { vars, peers, units } = model;
    let changed = true;
    while (changed) {
      changed = false;
      for (const i of vars) {
        const m = dom[i];
        if (!m) return false;
        if (m & (m - 1)) continue;
        for (const p of peers[i]) {
          if (dom[p] & m) {
            dom[p] &= ~m;
            if (!dom[p]) return false;
            changed = true;
          }
        }
      }
      for (const u of units) {
        for (const v of bitsOf(u.need)) {
          const bit = 1 << v;
          let spot = -1, count = 0;
          for (const i of u.cells) if (dom[i] & bit) { spot = i; count++; }
          if (count === 0) return false;
          if (count === 1 && dom[spot] !== bit) { dom[spot] = bit; changed = true; }
        }
      }
    }
    return true;
  }

  /**
   * Depth-first search with propagation, branching on the tile with the fewest
   * crops left. Returns { solution, aborted }: solution[i] is the crop for each
   * variable i (null when no solution exists or the node budget ran out).
   */
  function search(domains, model, opts = {}) {
    const budget = opts.nodeLimit || 100000;
    const rng = opts.rng || Math.random;
    let total = 0, result = null;

    // Randomised depth-first runs with growing node limits ("restarts"): a bad
    // early guess is abandoned quickly instead of being searched exhaustively.
    for (let limit = 64; ; limit *= 2) {
      const runLimit = Math.min(limit, budget - total);
      const exhaustive = runLimit === budget - total;
      let nodes = 0, cut = false;

      const rec = dom => {
        if (!propagate(dom, model)) return false;
        // Fewest crops left first; ties broken mostly in reading order, with a little randomness.
        let best = -1, bestCount = 99;
        for (const i of model.vars) {
          const c = popcount(dom[i]);
          if (c > 1 && (c < bestCount || (c === bestCount && rng() < 0.3))) { best = i; bestCount = c; }
        }
        if (best < 0) { result = dom; return true; }
        if (++nodes > runLimit) { cut = true; return false; }
        for (const v of shuffle(bitsOf(dom[best]), rng)) {
          const nd = dom.slice();
          nd[best] = 1 << v;
          if (rec(nd)) return true;
          if (cut) return false;
        }
        return false;
      };

      const found = rec(domains.slice());
      total += nodes;
      if (found) return { solution: result.map(m => (m ? bitsOf(m)[0] : 0)), aborted: false };
      if (!cut) return { solution: null, aborted: false };   // search space exhausted: no solution
      if (exhaustive) return { solution: null, aborted: true };
    }
  }

  function buildPeers(n, vars, matesOf, around, isVar) {
    const peers = new Array(n);
    for (const i of vars) {
      const s = new Set();
      for (const j of matesOf(i)) if (j !== i && isVar(j)) s.add(j);
      for (const j of around[i]) if (isVar(j)) s.add(j);
      peers[i] = [...s];
    }
    return peers;
  }

  /* ---------- generator ---------- */

  function permutations(k) {
    if (k === 0) return [[]];
    const out = [];
    for (const p of permutations(k - 1)) {
      for (let pos = 0; pos <= p.length; pos++) out.push([...p.slice(0, pos), k, ...p.slice(pos)]);
    }
    return out;
  }
  const PERMS = Array.from({ length: MAX_CROP + 1 }, (_, k) => permutations(k));

  /**
   * Build regions and crops together, one region at a time in reading order.
   * Each region's shape is grown from the first free cell and its crops are
   * chosen to fit the crops already placed; dead ends backtrack. (Choosing all
   * regions first rarely works: every 2x2 block needs four different crops.)
   * Returns { reg, crop } or null if the node budget ran out.
   */
  function buildRegionsAndCrops(rows, cols, rng) {
    const n = rows * cols, { orth, around } = neighbors(rows, cols);
    const reg = new Array(n).fill(-1), crop = new Array(n).fill(0);
    const sizeWeights = [1, 4, 8, 10, 10]; // sizes 1..5, favour big regions
    let nodes = 0, regions = 0;

    const fits = (i, v) => around[i].every(j => crop[j] !== v);

    // Every free cell next to placed crops must still have some crop available.
    function lookaheadOk(cells) {
      for (const i of cells) {
        for (const j of around[i]) {
          if (reg[j] !== -1) continue;
          let used = 0;
          for (const k of around[j]) if (crop[k]) used |= 1 << crop[k];
          if ((used & maskUpTo(MAX_CROP)) === maskUpTo(MAX_CROP)) return false;
        }
      }
      return true;
    }

    function growShape(start, target) {
      const cells = [start], inShape = new Set(cells);
      while (cells.length < target) {
        const frontier = [];
        for (const k of cells) for (const j of orth[k]) if (reg[j] === -1 && !inShape.has(j) && !frontier.includes(j)) frontier.push(j);
        if (!frontier.length) break;
        const j = frontier[Math.floor(rng() * frontier.length)];
        cells.push(j);
        inShape.add(j);
      }
      return cells;
    }

    function rec(from) {
      let start = from;
      while (start < n && reg[start] !== -1) start++;
      if (start === n) return true;
      if (++nodes > 4000) return false;
      const tried = new Set();
      for (let attempt = 0; attempt < 8; attempt++) {
        const cells = growShape(start, pickWeighted(sizeWeights, rng) + 1);
        const key = cells.slice().sort((a, b) => a - b).join(',');
        if (tried.has(key)) continue;
        tried.add(key);
        const perms = shuffle(PERMS[cells.length].filter(p => p.every((v, k) => fits(cells[k], v))), rng);
        for (const p of perms.slice(0, 3)) {
          const g = regions++;
          cells.forEach((i, k) => { reg[i] = g; crop[i] = p[k]; });
          if (lookaheadOk(cells) && rec(start + 1)) return true;
          cells.forEach(i => { reg[i] = -1; crop[i] = 0; });
          regions--;
          if (nodes > 4000) return false;
        }
      }
      return false;
    }

    return rec(0) ? { reg, crop } : null;
  }

  /** Give every region a terrain so that touching regions differ, even corner to corner. */
  function colorRegions(rows, cols, reg, rng) {
    const { around } = neighbors(rows, cols);
    const count = Math.max(...reg) + 1;
    const adj = Array.from({ length: count }, () => new Set());
    reg.forEach((g, i) => around[i].forEach(j => { if (reg[j] !== g) adj[g].add(reg[j]); }));
    const order = [...Array(count).keys()].sort((a, b) => adj[b].size - adj[a].size);
    const color = new Array(count).fill(-1);
    let nodes = 0;
    function rec(k) {
      if (k === count) return true;
      if (++nodes > 100000) return false;
      const g = order[k];
      for (const t of shuffle([...TERRAINS.keys()], rng)) {
        let ok = true;
        for (const h of adj[g]) if (color[h] === t) { ok = false; break; }
        if (!ok) continue;
        color[g] = t;
        if (rec(k + 1)) return true;
        color[g] = -1;
      }
      return false;
    }
    return rec(0) ? color : null;
  }

  /** A complete, valid random solution board. */
  function generate(rows, cols, rng = Math.random) {
    for (let attempt = 0; attempt < 200; attempt++) {
      const built = buildRegionsAndCrops(rows, cols, rng);
      if (!built) continue;
      const colors = colorRegions(rows, cols, built.reg, rng);
      if (!colors) continue;
      return { rows, cols, terrain: built.reg.map(g => colors[g]), crop: built.crop };
    }
    throw new Error('Could not generate a puzzle of that size. Try again.');
  }

  /* ---------- checking & solving ---------- */

  /**
   * The largest size each revealed area could still reach. An area can only
   * grow into a hidden tile next to it, and only if that tile could be the
   * same terrain without breaking a rule: the merged area must stay within
   * MAX_CROP tiles, and it may not end up touching another area of its terrain
   * at a corner (joining that area would need at least one more tile).
   * Beyond that first step this is a safe upper bound: everything reachable
   * through hidden or same-terrain tiles.
   */
  function regionLimits(b, regions) {
    const { orth, around } = neighbors(b.rows, b.cols);
    const { id, list } = regions;
    return list.map((reg, g) => {
      const size = reg.cells.length, t = reg.terrain;
      if (reg.closed || size >= MAX_CROP) return size;
      const hiddenNext = new Set();
      for (const i of reg.cells) for (const j of orth[i]) if (b.terrain[j] === null) hiddenNext.add(j);
      const open = [...hiddenNext].filter(h => {
        const joined = new Set(orth[h].filter(j => b.terrain[j] === t).map(j => id[j]));
        let merged = 1;
        joined.forEach(r => { merged += list[r].cells.length; });
        if (merged > MAX_CROP) return false;
        const hr = Math.floor(h / b.cols), hc = h % b.cols;
        for (const j of around[h]) {
          if (b.terrain[j] !== t || joined.has(id[j])) continue;
          // A same-terrain area at h's corner: allowed only if a hidden tile
          // between them could still link the two into one area of legal size.
          const jr = Math.floor(j / b.cols), jc = j % b.cols;
          const between = [hr * b.cols + jc, jr * b.cols + hc];
          if (!between.some(k => b.terrain[k] === null)) return false;
          if (merged + list[id[j]].cells.length + 1 > MAX_CROP) return false;
        }
        return true;
      });
      if (!open.length) return size;
      const seen = new Set(open), queue = open.slice();
      let extra = 0;
      while (queue.length && size + extra < MAX_CROP) {
        const k = queue.shift();
        extra++;
        for (const j of orth[k]) {
          if (seen.has(j) || id[j] === g) continue;
          if (b.terrain[j] === null || b.terrain[j] === t) { seen.add(j); queue.push(j); }
        }
      }
      return Math.min(MAX_CROP, size + extra);
    });
  }

  /** Rule violations among the tiles that are already filled in. */
  function checkGivens(b) {
    const regions = findRegions(b), { list, id } = regions, { around } = neighbors(b.rows, b.cols);
    const limits = regionLimits(b, regions);
    const conflicts = new Set(), messages = [];
    const add = (cells, msg) => {
      cells.forEach(i => conflicts.add(i));
      if (!messages.includes(msg)) messages.push(msg);
    };
    list.forEach((reg, g) => {
      const size = reg.cells.length;
      if (size > MAX_CROP) add(reg.cells, `A ${TERRAINS[reg.terrain].name} area has ${size} tiles (max ${MAX_CROP}).`);
      const seen = new Map();
      for (const i of reg.cells) {
        const c = b.crop[i];
        if (!c) continue;
        if (c > limits[g]) {
          add([i], limits[g] === size ? `${cropName(c)} is too big for a ${size}-tile area.`
            : `${cropName(c)} is too big: that ${TERRAINS[reg.terrain].name} area can grow to ${limits[g]} tiles at most.`);
        }
        if (seen.has(c)) add([i, seen.get(c)], `${cropName(c)} appears twice in one area.`);
        else seen.set(c, i);
      }
    });
    // Separate areas of the same terrain may not touch, not even at a corner.
    // (Side by side they would simply be one area.) Two same-terrain tiles that
    // meet only diagonally are still allowed while a tile between them is hidden,
    // but then they MUST end up in one area: link their areas into one group.
    const parent = list.map((_, g) => g);
    const root = g => (parent[g] === g ? g : (parent[g] = root(parent[g])));
    for (let i = 0; i < b.terrain.length; i++) {
      const t = b.terrain[i];
      if (t === null) continue;
      const r = Math.floor(i / b.cols), c = i % b.cols;
      for (const j of around[i]) {
        if (j < i || b.terrain[j] !== t || id[j] === id[i]) continue;
        const rj = Math.floor(j / b.cols), cj = j % b.cols;
        const between = [r * b.cols + cj, rj * b.cols + c];
        if (between.some(k => b.terrain[k] === null)) parent[root(id[i])] = root(id[j]);
        else add([i, j], `Two separate ${TERRAINS[t].name} areas touch at a corner.`);
      }
    }
    // Areas linked that way are one area that isn't fully uncovered yet: together,
    // plus at least one hidden tile to join them, they must fit in MAX_CROP tiles,
    // and they can't hold the same crop twice.
    const group = list.map((_, g) => root(g));
    const groupCells = new Map();
    list.forEach((reg, g) => {
      if (!groupCells.has(group[g])) groupCells.set(group[g], []);
      groupCells.get(group[g]).push(...reg.cells);
    });
    groupCells.forEach((cells, g) => {
      const parts = list.filter((_, k) => group[k] === g).length;
      if (parts < 2) return;
      const name = TERRAINS[list[g].terrain].name;
      if (cells.length + 1 > MAX_CROP) {
        add(cells, `Two ${name} areas meet at a corner, so they must join into one, but that would make more than ${MAX_CROP} tiles.`);
      }
      const seen = new Map();
      for (const i of cells) {
        const c = b.crop[i];
        if (!c) continue;
        if (seen.has(c) && id[seen.get(c)] !== id[i]) {
          add([i, seen.get(c)], `${cropName(c)} appears twice in ${name} tiles that meet at a corner, so they must be one area.`);
        } else if (!seen.has(c)) seen.set(c, i);
      }
    });
    for (let i = 0; i < b.crop.length; i++) {
      const c = b.crop[i];
      if (!c) continue;
      if (b.terrain[i] === null) add([i], 'A crop sits on a hidden tile.');
      for (const j of around[i]) if (j > i && b.crop[j] === c) add([i, j], `Two ${cropName(c)} crops touch.`);
    }
    return { regions, limits, conflicts, messages, group, groupCells };
  }

  /**
   * Constraint model for the crops still open on a board that passed checkGivens.
   * Variables are revealed tiles without a crop. An area that can grow no
   * further (limit === size) must use every crop 1..size.
   */
  function buildModel(b, check) {
    const n = b.rows * b.cols, { around } = neighbors(b.rows, b.cols);
    const { id, list } = check.regions, limits = check.limits;
    const isVar = i => b.terrain[i] !== null && b.crop[i] === null;
    const vars = [...Array(n).keys()].filter(isVar);
    const domains = new Array(n).fill(0);
    for (const i of vars) {
      const g = id[i];
      let m = maskUpTo(limits[g]);
      for (const j of check.groupCells.get(check.group[g])) if (b.crop[j]) m &= ~(1 << b.crop[j]);
      for (const j of around[i]) if (b.crop[j]) m &= ~(1 << b.crop[j]);
      domains[i] = m;
    }
    // Tiles of one area, or of areas that must join (see checkGivens), all differ.
    const { group, groupCells } = check;
    const peers = buildPeers(n, vars, i => groupCells.get(group[id[i]]), around, isVar);
    const units = [];
    list.forEach((reg, g) => {
      if (limits[g] !== reg.cells.length) return;
      const cells = reg.cells.filter(isVar);
      if (!cells.length) return;
      let need = maskUpTo(reg.cells.length);
      for (const j of reg.cells) if (b.crop[j]) need &= ~(1 << b.crop[j]);
      units.push({ cells, need });
    });
    return { isVar, vars, domains, model: { vars, peers, units } };
  }

  /** Exhaustive search that stops after `limit` solutions. */
  function enumerate(domains, model, limit, nodeLimit) {
    const solutions = [];
    let nodes = 0, aborted = false;
    const rec = dom => {
      if (!propagate(dom, model)) return;
      let best = -1, bestCount = 99;
      for (const i of model.vars) {
        const c = popcount(dom[i]);
        if (c > 1 && c < bestCount) { best = i; bestCount = c; }
      }
      if (best < 0) { solutions.push(dom.map(m => (m ? bitsOf(m)[0] : 0))); return; }
      if (++nodes > nodeLimit) { aborted = true; return; }
      for (const v of bitsOf(dom[best])) {
        const nd = dom.slice();
        nd[best] = 1 << v;
        rec(nd);
        if (aborted || solutions.length >= limit) return;
      }
    };
    rec(domains.slice());
    return { solutions, aborted };
  }

  /**
   * Count the crop layouts that fit the board, up to `limit`.
   * Returns { count, solutions, aborted, invalid }; solutions hold full crop arrays.
   */
  function countSolutions(b, limit = 2, nodeLimit = 50000) {
    const check = checkGivens(b);
    if (check.messages.length) return { count: 0, solutions: [], aborted: false, invalid: true };
    const m = buildModel(b, check);
    const r = enumerate(m.domains, m.model, limit, nodeLimit);
    const solutions = r.solutions.map(sol => b.crop.map((c, i) => (c !== null ? c : m.isVar(i) ? sol[i] : null)));
    return { count: solutions.length, solutions, aborted: r.aborted, invalid: false };
  }

  /**
   * Work out, for every revealed tile without a crop, which crops are still
   * possible given everything revealed. Unrevealed tiles are treated as unknown.
   *
   * Returns { conflicts, messages, candidates, solution, unique, incomplete, fullTerrain }:
   * candidates[i] is a bitmask (0 for tiles that are not open questions),
   * solution is one full crop array that fits (null if none or on error),
   * unique is true only when exactly one crop layout fits (checked exhaustively).
   */
  function analyze(b, opts = {}) {
    const check = checkGivens(b);
    const res = {
      conflicts: check.conflicts, messages: check.messages.slice(),
      candidates: null, solution: null, unique: false, incomplete: false,
      fullTerrain: b.terrain.every(t => t !== null),
    };
    if (res.messages.length) return res;

    const n = b.rows * b.cols;
    const { isVar, vars, domains, model } = buildModel(b, check);

    const first = search(domains, model, { nodeLimit: 50000 });
    if (!first.solution) {
      res.incomplete = first.aborted;
      res.messages.push(first.aborted
        ? 'The solver gave up: the search is too large.'
        : 'No arrangement of crops fits the revealed tiles.');
      return res;
    }

    // A crop is a candidate if some full solution uses it there. Each solution
    // found marks many candidates at once; the rest are tested one by one.
    // Out of time or nodes, an untested crop is kept (never wrongly removed).
    const support = new Array(n).fill(0), seen = new Array(n).fill(0);
    const record = sol => vars.forEach(i => { support[i] |= 1 << sol[i]; seen[i] |= 1 << sol[i]; });
    record(first.solution);
    const deadline = Date.now() + (opts.timeBudgetMs || 400);
    for (const i of vars) {
      for (const v of bitsOf(domains[i])) {
        if (support[i] & (1 << v)) continue;
        if (Date.now() > deadline) { support[i] |= 1 << v; res.incomplete = true; continue; }
        const d = domains.slice();
        d[i] = 1 << v;
        const r = search(d, model, { nodeLimit: 3000 });
        if (r.solution) record(r.solution);
        else if (r.aborted) { support[i] |= 1 << v; res.incomplete = true; }
      }
    }

    res.candidates = support;
    res.solution = b.crop.map((c, i) => (c !== null ? c : isVar(i) ? first.solution[i] : null));
    // Two different solutions seen means not unique; otherwise prove it by counting.
    if (vars.some(i => popcount(seen[i]) > 1)) res.unique = false;
    else if (!res.incomplete) res.unique = true;
    else {
      const r = enumerate(domains, model, 2, 100000);
      res.unique = r.solutions.length === 1 && !r.aborted;
    }
    return res;
  }

  /**
   * Which terrains could still lie under each hidden tile. A terrain is ruled
   * out when putting it there breaks a rule (see checkGivens) or leaves no crop
   * layout that fits the uncovered tiles. Each test only uses what is already
   * uncovered, so the true terrain is never ruled out.
   * Returns an array of bitmasks (bit t = TERRAINS[t]; 0 for uncovered tiles),
   * or null when the board itself breaks a rule.
   */
  function terrainOptions(b, opts = {}) {
    if (checkGivens(b).messages.length) return null;
    const n = b.rows * b.cols, out = new Array(n).fill(0);
    const deadline = Date.now() + (opts.timeBudgetMs || 400);
    const trial = cloneBoard(b);
    for (let h = 0; h < n; h++) {
      if (b.terrain[h] !== null) continue;
      for (let t = 0; t < TERRAINS.length; t++) {
        trial.terrain[h] = t;
        const check = checkGivens(trial);
        let fits = !check.messages.length;
        // Out of time, skip the crop search: keeping a terrain is always safe.
        if (fits && Date.now() < deadline) {
          const m = buildModel(trial, check);
          const r = search(m.domains, m.model, { nodeLimit: 2000 });
          fits = !!r.solution || r.aborted;
        }
        if (fits) out[h] |= 1 << t;
      }
      trial.terrain[h] = null;
    }
    return out;
  }

  /**
   * Starting tiles for a solution, like the face-up tiles a scenario begins with:
   * a small set of tiles shown with terrain and crop, chosen so that once all the
   * terrain is uncovered exactly one crop layout fits.
   */
  function startingClues(sol, rng = Math.random) {
    const n = sol.terrain.length;
    const b = { rows: sol.rows, cols: sol.cols, terrain: sol.terrain.slice(), crop: new Array(n).fill(null) };
    const isUnique = () => {
      const r = countSolutions(b, 2, 20000);
      return r;
    };
    const clues = [];
    for (let guard = 0; guard < n; guard++) {
      const r = isUnique();
      if (r.count === 1 && !r.aborted) break;
      let options;
      if (r.count >= 2) {
        // Reveal a tile where two fitting layouts disagree: that rules one out.
        options = [...Array(n).keys()].filter(i => r.solutions[0][i] !== r.solutions[1][i]);
      } else {
        options = [...Array(n).keys()].filter(i => b.crop[i] === null);
      }
      const i = options[Math.floor(rng() * options.length)];
      b.crop[i] = sol.crop[i];
      clues.push(i);
    }
    // Drop any clue that is not needed.
    for (const i of shuffle(clues.slice(), rng)) {
      b.crop[i] = null;
      const r = isUnique();
      if (!(r.count === 1 && !r.aborted)) b.crop[i] = sol.crop[i];
    }
    const start = makeBoard(sol.rows, sol.cols);
    b.crop.forEach((c, i) => {
      if (c === null) return;
      start.terrain[i] = sol.terrain[i];
      start.crop[i] = c;
    });
    return start;
  }

  /** A new puzzle: the full answer plus the starting tiles shown face up. */
  function generatePuzzle(rows, cols, rng = Math.random) {
    const solution = generate(rows, cols, rng);
    return { solution, start: startingClues(solution, rng) };
  }

  return {
    neighbors, makeBoard, cloneBoard, consistentWith, findRegions, regionLimits, checkGivens,
    analyze, terrainOptions, countSolutions, generate, generatePuzzle, startingClues, bitsOf,
  };
})();
