/* Kakuro: the rules and the solver. Works as a plain <script> (window.KakuroSolver) and in Node.

   The board is n × n squares, row by row. White squares take a digit from 1 to 9.
   A black square can head a run: the white squares in a line to its right (across)
   or below it (down), up to the next black square or the edge. A run's digits are
   all different, and add up to the sum on its black square.

   white:  n * n flags, 1 for a white square.
   across: n * n numbers; across[i] is the sum for the run to the right of black square i (0 for none).
   down:   the same for the run below. */
(function (root) {
  "use strict";

  const SIZES = [6, 8, 10, 12];
  const ALL = 0b1111111110; // digits 1 to 9, as bits

  const bitCount = (m) => { let k = 0; while (m) { m &= m - 1; k++; } return k; };
  const low = (m) => 31 - Math.clz32(m & -m);

  // COMBOS[len][sum]: every set of len different digits adding up to sum, as bit masks.
  const COMBOS = Array.from({ length: 10 }, () => Array.from({ length: 46 }, () => []));
  for (let m = 0; m < 1 << 9; m++) {
    let len = 0, sum = 0;
    for (let d = 1; d <= 9; d++) if (m & (1 << (d - 1))) { len++; sum += d; }
    COMBOS[len][sum].push(m << 1);
  }

  // BY_SIZE[k]: every set of k digits, as bit masks (bits 1 to 9).
  const BY_SIZE = Array.from({ length: 10 }, () => []);
  for (let m = 0; m < 1024; m += 2) BY_SIZE[bitCount(m)].push(m);

  /** The smallest and largest sum a run of len squares can have. */
  const range = (len) => [len * (len + 1) / 2, len * (19 - len) / 2];

  /**
   * Every run: { head, dir, cells, sum }. head is the black square before it, or -1
   * at the edge; sum is 0 when there's none to go by. A lone white square between
   * two black ones is not a run.
   */
  function runs(n, white, across, down) {
    const out = [];
    for (const dir of ["across", "down"]) {
      const step = dir === "across" ? 1 : n;
      const sums = dir === "across" ? across : down;
      for (let line = 0; line < n; line++) {
        let k = 0;
        while (k < n) {
          const at = (j) => (dir === "across" ? line * n + j : j * n + line);
          if (!white[at(k)]) { k++; continue; }
          const start = k;
          while (k < n && white[at(k)]) k++;
          if (k - start < 2) continue;
          const head = start > 0 ? at(start - 1) : -1;
          const cells = [];
          for (let j = start; j < k; j++) cells.push(at(j));
          out.push({ head, dir, cells, sum: head >= 0 ? sums[head] || 0 : 0, step });
        }
      }
    }
    return out;
  }

  /** Black squares whose sums can't work: too small or big for their run, or a run longer than 9. */
  function clashes(n, white, across, down) {
    const bad = new Set();
    for (const r of runs(n, white, across, down)) {
      const len = r.cells.length;
      if (len > 9) { if (r.head >= 0) bad.add(r.head); continue; }
      const [lo, hi] = range(len);
      if (r.sum && (r.sum < lo || r.sum > hi) && r.head >= 0) bad.add(r.head);
    }
    return [...bad];
  }

  /** Does a filled board keep every rule? grid has a digit on each white square. */
  function check(n, white, across, down, grid) {
    if (!grid || grid.length !== n * n) return false;
    for (let i = 0; i < n * n; i++) if (white[i] && !(grid[i] >= 1 && grid[i] <= 9)) return false;
    return runs(n, white, across, down).every((r) => {
      const ds = r.cells.map((i) => grid[i]);
      return new Set(ds).size === ds.length && (!r.sum || ds.reduce((a, b) => a + b, 0) === r.sum);
    });
  }

  /**
   * Up to `limit` answers, as a list with a `gaveUp` flag: true if it stopped
   * after `maxMs` milliseconds without finishing, so the list may be short.
   * Each white square keeps the digits it could still be.
   * For each run, only the sets of digits that make its sum and fit what its
   * squares still allow are kept, and its squares narrowed to those; then the
   * search tries each digit in the square with the fewest left.
   */
  function solveAll(n, white, across, down, limit = 2, maxMs = Infinity) {
    const N = n * n;
    const list = runs(n, white, across, down);
    const none = Object.assign([], { gaveUp: false });
    if (list.some((r) => r.cells.length > 9)) return none;
    const runsOf = Array.from({ length: N }, () => []);
    list.forEach((r, x) => r.cells.forEach((i) => runsOf[i].push(x)));
    // The digit sets each run may use; a run with no sum may use any.
    const options = list.map((r) => {
      if (!r.sum) return null;
      return r.sum <= 45 ? COMBOS[r.cells.length][r.sum] : [];
    });
    if (options.some((o) => o && !o.length)) return none;

    const start = new Int32Array(N);
    for (let i = 0; i < N; i++) start[i] = white[i] ? ALL : 0;

    /** Narrow until nothing changes; false if a square or run runs out. */
    function narrow(d, opts) {
      const dirty = new Uint8Array(list.length).fill(1);
      for (let again = true; again;) {
        again = false;
        for (let x = 0; x < list.length; x++) {
          if (!dirty[x]) continue;
          dirty[x] = 0;
          const cells = list[x].cells;
          let settled = 0, any = 0;
          for (const i of cells) {
            any |= d[i];
            if (bitCount(d[i]) === 1) {
              if (settled & d[i]) return false;
              settled |= d[i];
            }
          }
          let allowed = ALL, must = 0;
          if (opts[x]) {
            // A digit set can stay if it holds every settled digit and each of its
            // digits can still go somewhere in the run.
            // And every square in the run can still take one of its digits.
            const keep = opts[x].filter((m) => (m & settled) === settled && (m & any) === m && cells.every((i) => d[i] & m));
            if (!keep.length) return false;
            opts[x] = keep;
            allowed = 0; must = ALL;
            for (const m of keep) { allowed |= m; must &= m; }
          }
          for (const i of cells) {
            let m = d[i] & allowed;
            if (bitCount(d[i]) !== 1) m &= ~settled;
            if (!m) return false;
            if (m !== d[i]) {
              d[i] = m;
              for (const y of runsOf[i]) if (y !== x) { dirty[y] = 1; again = true; }
              dirty[x] = 1; again = true;
            }
          }
          // A digit every set needs, with only one square left that can take it, goes there.
          for (let m = must & ~settled; m; m &= m - 1) {
            const bit = m & -m;
            let at = -1, count = 0;
            for (const i of cells) if (d[i] & bit) { at = i; count++; }
            if (!count) return false;
            if (count === 1 && d[at] !== bit) {
              d[at] = bit;
              for (const y of runsOf[at]) { dirty[y] = 1; }
              again = true;
            }
          }
        }
      }
      return true;
    }

    /**
     * The exact check for one run: keep only the digits a square can take in
     * some full filling of the run that uses a digit set it may (all different,
     * the right sum). Goes square by square, tracking which digits are used so
     * far; only sets with as many digits as squares done can turn up, so each
     * step looks at a few dozen sets, 512 over the whole run. Returns the
     * squares it narrowed, or null if the run can't be filled.
     */
    const reach = Array.from({ length: 11 }, () => new Uint8Array(1024));
    const done = Array.from({ length: 11 }, () => new Uint8Array(1024));
    function exact(d, x, opts) {
      const cells = list[x].cells, k = cells.length;
      const fin = done[k];
      for (const m of BY_SIZE[k]) fin[m] = 0;
      if (opts[x]) for (const m of opts[x]) fin[m] = 1;
      else for (const m of BY_SIZE[k]) fin[m] = 1;
      // done[j][used]: the squares from j on can finish the run, given digits `used` so far.
      for (let j = k - 1; j >= 0; j--) {
        const cur = done[j], next = done[j + 1], dom = d[cells[j]];
        for (const used of BY_SIZE[j]) {
          cur[used] = 0;
          for (let m = dom & ~used; m; m &= m - 1) if (next[used | (m & -m)]) { cur[used] = 1; break; }
        }
      }
      if (!done[0][0]) return null;
      // reach[j][used]: digits `used` can fill the squares before j. A digit for square j
      // is kept if some such `used` can take it and still finish.
      reach[0][0] = 1;
      const narrowed = [];
      for (let j = 0; j < k; j++) {
        const cur = reach[j], next = reach[j + 1], dom = d[cells[j]];
        for (const m of BY_SIZE[j + 1]) next[m] = 0;
        let keep = 0;
        for (const used of BY_SIZE[j]) {
          if (!cur[used]) continue;
          for (let m = dom & ~used; m; m &= m - 1) {
            const bit = m & -m;
            if (done[j + 1][used | bit]) { keep |= bit; next[used | bit] = 1; }
          }
        }
        if (keep !== dom) { d[cells[j]] = keep; narrowed.push(cells[j]); }
      }
      return narrowed;
    }

    /**
     * The quick rules, then the exact check on each run that has changed, until
     * neither changes anything. `todo` holds the runs to check exactly.
     */
    function settle(d, opts, todo) {
      for (;;) {
        const before = d.slice();
        if (!narrow(d, opts)) return false;
        for (let i = 0; i < N; i++) if (d[i] !== before[i]) for (const y of runsOf[i]) todo.add(y);
        if (!todo.size) return true;
        const now = [...todo];
        todo.clear();
        for (const x of now) {
          const got = exact(d, x, opts);
          if (!got) return false;
          for (const i of got) for (const y of runsOf[i]) todo.add(y);
        }
        if (!todo.size) return true;
      }
    }

    // How hard a square's runs are pinned down: the fewer digit sets left, the better to guess in.
    const looseness = (opts, i) => runsOf[i].reduce((t, x) => t + (opts[x] ? opts[x].length : 126), 0);

    const answers = [];
    answers.gaveUp = false;
    const until = Date.now() + maxMs;
    let nodes = 0;
    (function go(d, opts, todo) {
      if (answers.gaveUp || answers.length >= limit) return;
      if ((++nodes & 63) === 0 && Date.now() > until) { answers.gaveUp = true; return; }
      if (!settle(d, opts, todo)) return;
      // Guess in the square with the fewest digits left; of those, the one in the tightest runs.
      let pick = -1, best = 99, tight = Infinity;
      for (let i = 0; i < N; i++) {
        const k = bitCount(d[i]);
        if (k < 2 || k > best) continue;
        const t = looseness(opts, i);
        if (k < best || t < tight) { best = k; tight = t; pick = i; }
      }
      if (pick < 0) {
        const grid = Array.from(d, (m) => (m ? low(m) : 0));
        if (check(n, white, across, down, grid)) answers.push(grid);
        return;
      }
      for (let m = d[pick]; m && answers.length < limit && !answers.gaveUp; m &= m - 1) {
        const next = d.slice();
        next[pick] = m & -m;
        go(next, opts.slice(), new Set(runsOf[pick]));
      }
    })(start, options.slice(), new Set(list.keys()));
    return answers;
  }

  function solve(n, white, across, down) {
    return solveAll(n, white, across, down, 1)[0] || null;
  }

  /**
   * Read a puzzle written as squares separated by spaces, row by row: "." for
   * white, "#" for black, or "down\across" for black with sums (either may be
   * left out: "16\", "\24").
   */
  function parse(text) {
    const parts = text.trim().split(/\s+/);
    const n = Math.round(Math.sqrt(parts.length));
    const white = [], across = [], down = [];
    for (const p of parts) {
      white.push(p === "." ? 1 : 0);
      const [d, a] = p.includes("\\") ? p.split("\\") : ["", ""];
      down.push(+d || 0);
      across.push(+a || 0);
    }
    return { size: n, white, across, down };
  }

  function write(p) {
    return p.white.map((w, i) => (w ? "." : p.down[i] || p.across[i] ? `${p.down[i] || ""}\\${p.across[i] || ""}` : "#")).join(" ");
  }

  const api = { SIZES, COMBOS, range, runs, clashes, check, solveAll, solve, parse, write };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.KakuroSolver = api;
})(typeof window !== "undefined" ? window : this);
