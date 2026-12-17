/* Hatchlings grid: squares on a rectangular board, numbered row by row.

   Square i of a board `cols` wide is at row Math.floor(i / cols), column i % cols.

   In a page:  <script src="../../logic/grid.js"></script>  then HLGrid.neighbors(4)
   In Node:    const HLGrid = require("../../logic/grid.js"); */
(function (root) {
  "use strict";

  const cache = new Map();

  /**
   * For every square, the squares touching it: `orth` across and up and down
   * (up to 4), `around` diagonals too (up to 8). Each list runs row by row,
   * top left first. Worked out once per board size, then kept, so don't change them.
   */
  function neighbors(rows, cols = rows) {
    const key = rows + "x" + cols;
    if (cache.has(key)) return cache.get(key);
    const orth = [];
    const around = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const o = [];
        const a = [];
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (!dr && !dc) continue;
            const rr = r + dr;
            const cc = c + dc;
            if (rr < 0 || cc < 0 || rr >= rows || cc >= cols) continue;
            a.push(rr * cols + cc);
            if (!dr || !dc) o.push(rr * cols + cc);
          }
        }
        orth.push(o);
        around.push(a);
      }
    }
    const out = { orth, around };
    cache.set(key, out);
    return out;
  }

  /** The square at row r, column c, or -1 if that's off a board `cols` wide and `rows` tall. */
  function at(r, c, cols, rows = cols) {
    return r < 0 || c < 0 || r >= rows || c >= cols ? -1 : r * cols + c;
  }

  /** [row, column] of square i on a board `cols` wide. */
  function rowCol(i, cols) {
    return [Math.floor(i / cols), i % cols];
  }

  /** Steps from square a to square b, moving across and up and down only. */
  function distance(a, b, cols) {
    return Math.abs(Math.floor(a / cols) - Math.floor(b / cols)) + Math.abs((a % cols) - (b % cols));
  }

  /**
   * Where an arrow key ("ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight") goes
   * from square i. Returns i if it can't move, and -1 for any other key.
   * Options, for the different ways the apps move:
   *   wrap   off one edge comes back on at the other (default: stop at the edge)
   *   flow   left and right run on to the end of the row before or the start of
   *          the row after, as in reading; up and down still stop at the edge
   *   skip   a test for squares to pass over, such as taken ones; it keeps
   *          going the same way to the next square that passes
   */
  function arrow(i, key, cols, rows = cols, { wrap = false, flow = false, skip = null } = {}) {
    const step = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[key];
    if (!step) return -1;
    const total = rows * cols;
    let at = i;
    for (let tries = 0; tries < total; tries++) {
      let r = Math.floor(at / cols) + step[0];
      let c = (at % cols) + step[1];
      if (flow && step[1]) {
        const j = at + step[1];
        if (j < 0 || j >= total) return i;
        at = j;
      } else if (wrap) {
        at = ((r + rows) % rows) * cols + ((c + cols) % cols);
      } else {
        if (r < 0 || c < 0 || r >= rows || c >= cols) return i;
        at = r * cols + c;
      }
      if (at === i) return i;
      if (!skip || !skip(at)) return at;
    }
    return i;
  }

  const lineCache = new Map();

  /**
   * Every straight run of `length` squares: across, down, and both diagonals, as
   * lists of square numbers (for three, four or five in a row). Runs are listed by
   * their first square, row by row; each list runs left to right, or top to bottom.
   * Worked out once per size, then kept, so don't change them.
   */
  function lines(length, cols, rows = cols) {
    const key = length + ":" + rows + "x" + cols;
    if (lineCache.has(key)) return lineCache.get(key);
    const out = [];
    const ways = [[0, 1], [1, 0], [1, 1], [1, -1]]; // across, down, down-right, down-left
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        for (const [dr, dc] of ways) {
          const er = r + dr * (length - 1);
          const ec = c + dc * (length - 1);
          if (er >= rows || ec < 0 || ec >= cols) continue;
          out.push(Array.from({ length }, (_, k) => (r + dr * k) * cols + c + dc * k));
        }
      }
    }
    lineCache.set(key, out);
    return out;
  }

  const rayCache = new Map();

  /**
   * For every square, the squares in each of the 8 directions, nearest first, out to
   * the edge: what a queen could reach on an empty board, or the discs a Reversi move
   * might flip. Directions with no squares are left out. Worked out once per size, then
   * kept, so don't change them.
   */
  function rays(cols, rows = cols) {
    const key = rows + "x" + cols;
    if (rayCache.has(key)) return rayCache.get(key);
    const ways = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
    const out = [];
    for (let i = 0; i < rows * cols; i++) {
      const r = Math.floor(i / cols);
      const c = i % cols;
      const mine = [];
      for (const [dr, dc] of ways) {
        const ray = [];
        for (let k = 1, j; (j = at(r + dr * k, c + dc * k, cols, rows)) >= 0; k++) ray.push(j);
        if (ray.length) mine.push(ray);
      }
      out.push(mine);
    }
    rayCache.set(key, out);
    return out;
  }

  const api = { neighbors, at, rowCol, distance, arrow, lines, rays };
  root.HLGrid = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
