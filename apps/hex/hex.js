/* Hex rules and scoring for MinnieMax, shared by the page and the tests.
 *
 * A state is { n, b, swap, w }:
 *   n     the board's size: n × n hexes (5, 7, 9 or 11)
 *   b     the board, row by row from the top: "." empty, "r" red, "b" blue
 *   swap  true when the swap rule is on
 *   w     the winner, "r" or "b", or "" while nobody has won
 * Player 1 plays red, moves first, and joins the top and bottom edges; player 2 plays
 * blue and joins the left and right edges. A move is a hex's number, 0 to n × n - 1,
 * or SWAP: with the swap rule on, blue's first move may take red's first stone, which
 * becomes a blue stone at its mirror image (row and column traded), and red moves next.
 *
 * The board is a rhombus: each row sits half a hex to the right of the one above, so
 * hex (r, c) touches (r - 1, c), (r - 1, c + 1), (r, c - 1), (r, c + 1), (r + 1, c - 1)
 * and (r + 1, c). Hex can't end in a draw: a full board always has exactly one winner.
 *
 * A win scores WIN plus the moves left to look ahead, so a sooner win scores higher. A
 * position the search stops short of scores by how few more stones each player needs to
 * join their edges, and then by how many hexes lie on those shortest routes (more routes
 * are harder to block).
 */
(function (root) {
  "use strict";

  const SIZES = [5, 7, 9, 11];
  const WIN = 100000;
  const SWAP = -1;
  const SYMBOLS = { 1: "r", 2: "b" };
  const NAMES = { r: "Red", b: "Blue" };

  const symbolOf = (player) => SYMBOLS[player];
  const other = (player) => (player === 1 ? 2 : 1);

  /** For each size, each hex's neighbors. */
  const NEIGHBORS = {};
  /** For each size, the hexes nearest the middle first: good moves come up sooner. */
  const ORDER = {};
  function tables(n) {
    if (NEIGHBORS[n]) return;
    const steps = [[-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0]];
    NEIGHBORS[n] = Array.from({ length: n * n }, (_, i) => {
      const r = Math.floor(i / n), c = i % n;
      const out = [];
      for (const [dr, dc] of steps) {
        const rr = r + dr, cc = c + dc;
        if (rr >= 0 && rr < n && cc >= 0 && cc < n) out.push(rr * n + cc);
      }
      return out;
    });
    // Distance from the middle hex, counted in hex steps.
    const mid = (n - 1) / 2;
    const dist = (i) => {
      const dr = Math.floor(i / n) - mid, dc = (i % n) - mid;
      return (Math.abs(dr) + Math.abs(dc) + Math.abs(dr + dc)) / 2;
    };
    ORDER[n] = Array.from({ length: n * n }, (_, i) => i).sort((a, b) => dist(a) - dist(b) || a - b);
  }
  SIZES.forEach(tables);
  const neighbors = (n, i) => (tables(n), NEIGHBORS[n][i]);

  /** Is hex i on one of this symbol's own two edges? side 0 is top / left, 1 is bottom / right. */
  function onEdge(n, i, s, side) {
    const k = s === "r" ? Math.floor(i / n) : i % n;
    return side === 0 ? k === 0 : k === n - 1;
  }

  function initialState(size = 7, swap = true) {
    const n = SIZES.includes(size) ? size : 7;
    return { n, b: ".".repeat(n * n), swap: swap !== false, w: "" };
  }

  const isOver = (state) => !!state.w;
  const stones = (b) => b.length - (b.split(".").length - 1);

  /** May the player to move swap? Only blue, only with the rule on, only against red's lone first stone. */
  function canSwap(state, player) {
    if (!state.swap || state.w || player !== 2) return false;
    return stones(state.b) === 1 && state.b.indexOf("r") >= 0;
  }

  function getMoves(state, player) {
    if (isOver(state)) return [];
    tables(state.n);
    const moves = ORDER[state.n].filter((i) => state.b[i] === ".");
    return canSwap(state, player) ? [SWAP].concat(moves) : moves;
  }

  /** The chain of stones joining a symbol's two edges, or null when they aren't joined. */
  function winningPath(n, b, s) {
    const from = new Map();
    const queue = [];
    for (let i = 0; i < n * n; i++) if (b[i] === s && onEdge(n, i, s, 0)) { from.set(i, -1); queue.push(i); }
    for (let q = 0; q < queue.length; q++) {
      const i = queue[q];
      if (onEdge(n, i, s, 1)) {
        const path = [];
        for (let j = i; j !== -1; j = from.get(j)) path.push(j);
        return path.reverse();
      }
      for (const j of neighbors(n, i)) if (b[j] === s && !from.has(j)) { from.set(j, i); queue.push(j); }
    }
    return null;
  }

  /** Does the stone just placed at i join its edges? Only its own group can have changed. */
  function joins(n, b, i) {
    const s = b[i];
    const seen = new Set([i]);
    const stack = [i];
    let a = false, z = false;
    while (stack.length) {
      const j = stack.pop();
      if (onEdge(n, j, s, 0)) a = true;
      if (onEdge(n, j, s, 1)) z = true;
      if (a && z) return true;
      for (const k of neighbors(n, j)) if (b[k] === s && !seen.has(k)) { seen.add(k); stack.push(k); }
    }
    return false;
  }

  /** Where the swap puts red's stone: the same hex with row and column traded. */
  const mirror = (n, i) => (i % n) * n + Math.floor(i / n);

  function getNextState(state, player, move) {
    if (isOver(state)) return { state, player };
    const { n } = state;
    if (move === SWAP) {
      if (!canSwap(state, player)) return { state, player };
      const at = mirror(n, state.b.indexOf("r"));
      const b = ".".repeat(at) + "b" + ".".repeat(n * n - at - 1);
      return { state: { n, b, swap: state.swap, w: "" }, player: 1 };
    }
    if (!(move >= 0 && move < n * n) || state.b[move] !== ".") return { state, player };
    const s = symbolOf(player);
    const b = state.b.slice(0, move) + s + state.b.slice(move + 1);
    return { state: { n, b, swap: state.swap, w: joins(n, b, move) ? s : "" }, player: other(player) };
  }

  /** A state for a board set by hand, with the winner worked out. */
  function stateFor(b, n, swap) {
    const r = !!winningPath(n, b, "r");
    const bl = !!winningPath(n, b, "b");
    // Both can't happen, even on an edited board: a red chain from top to bottom
    // cuts every blue route from left to right.
    return { n, b, swap: swap !== false, w: r ? "r" : bl ? "b" : "" };
  }

  /** A saved state from an older or broken copy: keep what makes sense, or start fresh. */
  function normalize(state) {
    if (!state || typeof state !== "object") return initialState();
    const n = SIZES.includes(state.n) ? state.n : 7;
    const swap = state.swap !== false;
    const ok = typeof state.b === "string" && state.b.length === n * n && /^[.rb]+$/.test(state.b);
    return ok ? stateFor(state.b, n, swap) : initialState(n, swap);
  }

  /**
   * How many more stones a symbol needs to join its edges (its own stones are free,
   * the other's block), and how many hexes lie on a route that short.
   * Two 0-1 breadth-first searches: one from each of its edges.
   */
  function routes(state, s) {
    const { n, b } = state;
    const size = n * n;
    const cost = (i) => (b[i] === s ? 0 : b[i] === "." ? 1 : -1);
    function from(side) {
      const d = new Array(size).fill(Infinity);
      const buckets = [[], []]; // hexes reached at each cost; a free step adds to the bucket being read
      for (let i = 0; i < size; i++) {
        const c = cost(i);
        if (c < 0 || !onEdge(n, i, s, side)) continue;
        d[i] = c;
        buckets[c].push(i);
      }
      for (let k = 0; k < buckets.length; k++) {
        const q = buckets[k];
        for (let h = 0; h < q.length; h++) {
          const i = q[h];
          if (d[i] !== k) continue; // reached more cheaply since
          for (const j of NEIGHBORS[n][i]) {
            const c = cost(j);
            if (c < 0 || k + c >= d[j]) continue;
            d[j] = k + c;
            (buckets[k + c] || (buckets[k + c] = [])).push(j);
          }
        }
      }
      return d;
    }
    tables(n);
    const a = from(0), z = from(1);
    let best = Infinity;
    for (let i = 0; i < size; i++) if (onEdge(n, i, s, 1) && a[i] < best) best = a[i];
    if (best === Infinity) return { need: Infinity, width: 0 };
    let width = 0;
    for (let i = 0; i < size; i++) {
      if (b[i] !== "." || a[i] === Infinity || z[i] === Infinity) continue;
      if (a[i] + z[i] - 1 === best) width++;
    }
    return { need: best, width };
  }

  /** How promising the board looks for one symbol: fewer stones still needed, then more routes. */
  function promise(state, s) {
    const { need, width } = routes(state, s);
    if (need === Infinity) return 0;
    return (state.n * state.n - need) * 64 + Math.min(width, 63);
  }

  /** MinnieMax's scorer: what the position is worth to `player`. */
  function getStateScore(state, player, movesRemaining) {
    const s = symbolOf(player);
    if (state.w) return state.w === s ? WIN + movesRemaining : 0;
    return promise(state, s);
  }

  /** What a score from MinnieMax means for the player it was asked for. */
  function outcome(score) {
    if (score >= WIN) return "win";
    if (score <= -WIN) return "lose";
    return "even";
  }

  const api = {
    SIZES, WIN, SWAP, NAMES, initialState, neighbors, onEdge, isOver, stones, canSwap, getMoves, winningPath,
    joins, mirror, getNextState, stateFor, normalize, routes, promise, getStateScore, outcome, symbolOf, other,
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Hex = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
