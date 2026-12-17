/* Pentago rules and scoring for MinnieMax, shared by the page and the tests.
 *
 * The 6 × 6 board is four 3 × 3 blocks (0 top left, 1 top right, 2 bottom left, 3 bottom
 * right). A turn is: put a marble on an empty square, then twist any block a quarter turn,
 * clockwise (1) or counterclockwise (-1). Five in a row wins:
 *   - five as soon as the marble is down wins at once, with no twist;
 *   - after the twist, five for both players is a draw, and five for one player wins for
 *     them, even when the other player made the twist;
 *   - a full board with no five is a draw.
 *
 * A state is { b, w }:
 *   b  36 characters, row by row: "." empty, "b" black or "w" white
 *   w  "b" or "w" for the winner, "draw", or "" while the game goes on
 * Player 1 plays black and moves first; player 2 plays white.
 * A move is { i, q, d }: the square, the block and the way to twist it. When the marble
 * wins on its own, q is -1 and d is 0.
 *
 * A win scores WIN plus the moves left to look ahead, so a sooner win scores higher. Short
 * of that, a position scores by the fives each player could still make, by how far along.
 */
(function (root) {
  "use strict";

  const Grid = typeof HLGrid !== "undefined" ? HLGrid : require("../../logic/grid.js");

  const N = 6;
  const SIZE = N * N;
  const WIN = 1000;
  const SYMBOLS = { 1: "b", 2: "w" };
  const NAMES = { b: "Black", w: "White" };
  const BLOCK_NAMES = ["top left", "top right", "bottom left", "bottom right"];
  const LINES = Grid.lines(5, N); // all 32 fives
  const LINES_THROUGH = Array.from({ length: SIZE }, (_, i) => LINES.filter((line) => line.includes(i)));
  /** What a five with 1 to 4 of your marbles (and none of theirs) is worth. */
  const FIVE_WEIGHTS = [0, 1, 4, 16, 64];

  const blockOf = (i) => (Math.floor(i / N) >= 3 ? 2 : 0) + ((i % N) >= 3 ? 1 : 0);

  /**
   * For each block and way, where each square's marble comes from after the twist:
   * twisted[to] = board[TWIST[q][d][to]].
   */
  const TWIST = [0, 1, 2, 3].map((q) => {
    const r0 = q >= 2 ? 3 : 0;
    const c0 = q % 2 ? 3 : 0;
    const make = (clockwise) => {
      const from = Array.from({ length: SIZE }, (_, i) => i);
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          // Clockwise, the square at (r, c) takes the marble from (2 - c, r); the other way, from (c, 2 - r).
          const [sr, sc] = clockwise ? [2 - c, r] : [c, 2 - r];
          from[(r0 + r) * N + c0 + c] = (r0 + sr) * N + c0 + sc;
        }
      }
      return from;
    };
    return { 1: make(true), "-1": make(false) };
  });

  /** The middle of each block first, then the rest by how near the board's middle: likely good moves first. */
  const ORDER = Array.from({ length: SIZE }, (_, i) => i).sort((a, b) => rank(a) - rank(b) || a - b);
  function rank(i) {
    const r = Math.floor(i / N), c = i % N;
    if ((r === 1 || r === 4) && (c === 1 || c === 4)) return 0;
    return 1 + Math.abs(r - 2.5) + Math.abs(c - 2.5);
  }

  const symbolOf = (player) => SYMBOLS[player];
  const other = (player) => (player === 1 ? 2 : 1);
  const otherSymbol = (s) => (s === "b" ? "w" : "b");

  function initialState() {
    return { b: ".".repeat(SIZE), w: "" };
  }

  const isFull = (b) => b.indexOf(".") === -1;
  const isOver = (state) => !!state.w;

  /** The board with one block twisted. */
  function twist(b, q, d) {
    const from = TWIST[q][d];
    let out = "";
    for (let i = 0; i < SIZE; i++) out += b[from[i]];
    return out;
  }

  /** The fives a symbol has made. */
  function fivesOf(b, s) {
    return LINES.filter((line) => line.every((i) => b[i] === s));
  }

  const hasFive = (b, s) => LINES.some((line) => b[line[0]] === s && b[line[1]] === s && b[line[2]] === s && b[line[3]] === s && b[line[4]] === s);

  /** Does the marble at square i make five? */
  const makesFive = (b, i) => LINES_THROUGH[i].some((line) => line.every((j) => b[j] === b[i]));

  /** How a board ends once a twist is done: "b", "w", "draw" or "". */
  function resultOf(b) {
    const black = hasFive(b, "b");
    const white = hasFive(b, "w");
    if (black && white) return "draw";
    if (black) return "b";
    if (white) return "w";
    return isFull(b) ? "draw" : "";
  }

  const place = (b, i, s) => b.slice(0, i) + s + b.slice(i + 1);

  /** Every move, with the boards that lead to the same position listed once. */
  function getMoves(state, player) {
    if (isOver(state)) return [];
    const s = symbolOf(player);
    const winsNow = [];
    const moves = [];
    const seen = new Set();
    for (const i of ORDER) {
      if (state.b[i] !== ".") continue;
      const placed = place(state.b, i, s);
      if (makesFive(placed, i)) { winsNow.push({ i, q: -1, d: 0 }); continue; }
      for (let q = 0; q < 4; q++) {
        for (const d of [1, -1]) {
          const next = twist(placed, q, d);
          if (seen.has(next)) continue;
          seen.add(next);
          moves.push({ i, q, d });
        }
      }
    }
    return winsNow.concat(moves);
  }

  /** Is this move allowed for this player here? */
  function isLegal(state, player, move) {
    if (!move || isOver(state) || !(move.i >= 0 && move.i < SIZE) || state.b[move.i] !== ".") return false;
    const winsNow = makesFive(place(state.b, move.i, symbolOf(player)), move.i);
    if (winsNow) return move.q === -1;
    return [0, 1, 2, 3].includes(move.q) && (move.d === 1 || move.d === -1);
  }

  function getNextState(state, player, move) {
    if (!isLegal(state, player, move)) return { state, player };
    const s = symbolOf(player);
    const placed = place(state.b, move.i, s);
    if (move.q === -1) return { state: { b: placed, w: s }, player: other(player) };
    const b = twist(placed, move.q, move.d);
    return { state: { b, w: resultOf(b) }, player: other(player) };
  }

  /** Whose turn a board looks like: black first, so it's black's when they have no more out. */
  function playerToMove(b) {
    let black = 0, white = 0;
    for (const c of b) { if (c === "b") black++; else if (c === "w") white++; }
    return black > white ? 2 : 1;
  }

  /** A state for a board set by hand, with how it stands worked out. */
  function stateFor(b) {
    return { b, w: resultOf(b) };
  }

  /** A saved state from an older or broken copy: keep what makes sense, or start fresh. */
  function normalize(state) {
    if (!state || typeof state !== "object" || typeof state.b !== "string" || state.b.length !== SIZE || !/^[.bw]+$/.test(state.b)) {
      return initialState();
    }
    return stateFor(state.b);
  }

  /** How promising the board looks for one symbol: fives they could still make. */
  function promise(b, s) {
    let score = 0;
    for (const line of LINES) {
      let mine = 0, theirs = 0;
      for (const i of line) {
        const c = b[i];
        if (c === s) mine++;
        else if (c !== ".") { theirs++; break; }
      }
      if (!theirs) score += FIVE_WEIGHTS[mine];
    }
    return score;
  }

  /** MinnieMax's scorer: what the position is worth to `player`. */
  function getStateScore(state, player, movesRemaining) {
    const s = symbolOf(player);
    if (state.w) return state.w === s ? WIN + movesRemaining : 0;
    return promise(state.b, s);
  }

  /** What a score from MinnieMax means for the player it was asked for. */
  function outcome(score) {
    if (score >= WIN) return "win";
    if (score <= -WIN) return "lose";
    return "even";
  }

  const sameMove = (a, b) => !!a && !!b && a.i === b.i && a.q === b.q && a.d === b.d;

  const api = {
    N, SIZE, WIN, NAMES, BLOCK_NAMES, LINES, TWIST, initialState, isFull, isOver, blockOf, twist, fivesOf,
    hasFive, makesFive, resultOf, place, getMoves, isLegal, getNextState, playerToMove, stateFor, normalize,
    promise, getStateScore, outcome, sameMove, symbolOf, other, otherSymbol,
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Pentago = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
