/* Katamino Solver: the pieces and the solver, with no page code, so the tests can load it.

   Katamino's board is 5 squares tall and as many wide as there are pieces in
   play, so a set of pentominoes (each 5 squares) fills it exactly. The twelve
   pentominoes go by the letters they look like: F I L N P T U V W X Y Z.
   Pieces may be turned and flipped.

   In a page:  <script src="solver.js"></script>  then KataminoSolver.solve("LYPN")
   In Node:    const KataminoSolver = require("./solver.js"); */
(function (root) {
  "use strict";

  const ROWS = 5;

  /** Each pentomino drawn on a little grid, "#" for its squares. */
  const PIECES = {
    F: [".##", "##.", ".#."],
    I: ["#####"],
    L: ["####", "#..."],
    N: ["##..", ".###"],
    P: ["##", "##", "#."],
    T: ["###", ".#.", ".#."],
    U: ["#.#", "###"],
    V: ["#..", "#..", "###"],
    W: ["#..", "##.", ".##"],
    X: [".#.", "###", ".#."],
    Y: ["####", ".#.."],
    Z: ["##.", ".#.", ".##"],
  };
  const LETTERS = Object.keys(PIECES);

  /** A piece's squares as [row, column] pairs, from its picture. */
  function cellsOf(letter) {
    const out = [];
    PIECES[letter].forEach((line, r) => [...line].forEach((ch, c) => ch === "#" && out.push([r, c])));
    return out;
  }

  /**
   * Every different way a piece can lie: turned a quarter at a time, and flipped.
   * Each is a list of [row, column] squares, moved to the top left and sorted
   * column by column (then row), so the first square is the one furthest left,
   * and highest of those.
   */
  function shapes(letter) {
    const seen = new Map();
    let cur = cellsOf(letter);
    for (let flip = 0; flip < 2; flip++) {
      for (let turn = 0; turn < 4; turn++) {
        cur = cur.map(([r, c]) => [c, -r]); // a quarter turn
        const minR = Math.min(...cur.map((p) => p[0])), minC = Math.min(...cur.map((p) => p[1]));
        const placed = cur.map(([r, c]) => [r - minR, c - minC]).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
        seen.set(placed.map((p) => p.join(",")).join(" "), placed);
      }
      cur = cur.map(([r, c]) => [r, -c]); // a flip
    }
    return [...seen.values()];
  }

  /** Is `layout` (one letter per square, row by row) a way to fill the board with exactly these pieces? */
  function check(letters, layout) {
    const cols = letters.length;
    if (!Array.isArray(layout) || layout.length !== ROWS * cols || new Set(letters).size !== cols) return false;
    for (const L of letters) {
      const where = [];
      layout.forEach((x, i) => x === L && where.push([Math.floor(i / cols), i % cols]));
      if (where.length !== 5) return false;
      const minR = Math.min(...where.map((p) => p[0])), minC = Math.min(...where.map((p) => p[1]));
      const key = where.map(([r, c]) => [r - minR, c - minC]).sort((a, b) => a[1] - b[1] || a[0] - b[0]).map((p) => p.join(",")).join(" ");
      if (!shapes(L).some((s) => s.map((p) => p.join(",")).join(" ") === key)) return false;
    }
    return layout.every((x) => letters.includes(x));
  }

  /**
   * The same layout seen the four ways the board can be turned over onto itself
   * (as it is, mirrored left to right, upside down, and both); the smallest is
   * its name, so mirror images of one answer count once.
   */
  function canonical(layout, cols) {
    const at = (r, c) => layout[r * cols + c];
    const views = [[0, 0], [0, 1], [1, 0], [1, 1]].map(([fr, fc]) => {
      let s = "";
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < cols; c++) s += at(fr ? ROWS - 1 - r : r, fc ? cols - 1 - c : c);
      return s;
    });
    return views.sort()[0];
  }

  /**
   * Fill the 5 × N board with the pieces in `letters` (N of them). Returns up to
   * `limit` different answers (mirror images count once), each one letter per
   * square, row by row.
   *
   * The search fills the first empty square, column by column from the left,
   * with each piece left in each way it can lie, and backs up when none fits.
   * After each piece it checks the empty squares: every walled-off patch must
   * be a multiple of 5 squares, or no pieces could fill it.
   */
  function solveAll(letters, limit = 1) {
    letters = [...new Set(letters)].filter((L) => PIECES[L]);
    const cols = letters.length;
    const answers = [];
    if (cols < 1) return answers;
    const N = ROWS * cols;
    const grid = new Array(N).fill("");
    const ways = letters.map((L) => shapes(L).map((s) => s.map(([r, c]) => [r - s[0][0], c - s[0][1]])));
    const used = new Array(cols).fill(false);
    const seen = new Set();

    // Patches of empty squares: each must hold a whole number of pieces.
    const mark = new Int32Array(N);
    let stamp = 0;
    function patchesOk() {
      stamp++;
      for (let start = 0; start < N; start++) {
        if (grid[start] || mark[start] === stamp) continue;
        let size = 0;
        const todo = [start];
        mark[start] = stamp;
        while (todo.length) {
          const i = todo.pop();
          size++;
          const r = Math.floor(i / cols), c = i % cols;
          for (const [rr, cc] of [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]]) {
            if (rr < 0 || cc < 0 || rr >= ROWS || cc >= cols) continue;
            const j = rr * cols + cc;
            if (!grid[j] && mark[j] !== stamp) { mark[j] = stamp; todo.push(j); }
          }
        }
        if (size % 5) return false;
      }
      return true;
    }

    function firstEmpty() {
      for (let c = 0; c < cols; c++) for (let r = 0; r < ROWS; r++) if (!grid[r * cols + c]) return [r, c];
      return null;
    }

    (function fill(placed) {
      if (answers.length >= limit) return;
      const spot = firstEmpty();
      if (!spot) {
        const key = canonical(grid, cols);
        if (!seen.has(key)) { seen.add(key); answers.push(grid.slice()); }
        return;
      }
      const [r0, c0] = spot;
      for (let p = 0; p < cols; p++) {
        if (used[p]) continue;
        for (const way of ways[p]) {
          const cells = [];
          let fits = true;
          for (const [dr, dc] of way) {
            const r = r0 + dr, c = c0 + dc;
            if (r < 0 || c < 0 || r >= ROWS || c >= cols || grid[r * cols + c]) { fits = false; break; }
            cells.push(r * cols + c);
          }
          if (!fits) continue;
          cells.forEach((i) => (grid[i] = letters[p]));
          used[p] = true;
          if (placed + 1 === cols || patchesOk()) fill(placed + 1);
          used[p] = false;
          cells.forEach((i) => (grid[i] = ""));
          if (answers.length >= limit) return;
        }
      }
    })(0);
    return answers;
  }

  /** One answer, or null if these pieces can't fill their board. */
  function solve(letters) {
    return solveAll(letters, 1)[0] || null;
  }

  const api = { ROWS, PIECES, LETTERS, cellsOf, shapes, check, canonical, solve, solveAll };
  root.KataminoSolver = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
