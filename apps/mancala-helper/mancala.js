/* Mancala (Kalah) rules and scoring for MinnieMax, shared by the page and the tests.
 *
 * A state is { bigPockets, smolPockets }:
 *   bigPockets   the two stores: [top player's (on the left), bottom player's (on the right)]
 *   smolPockets  the two rows of six pits: [top row, bottom row], each left to right
 * Player 1 plays the bottom row and moves first; player 2 the top row. A move is
 * [row, column] of the pit to sow from.
 *
 * Sowing drops one stone in each pit after it, counterclockwise, into the mover's own
 * store but not the other one. The last stone in your store earns another turn; in an
 * empty pit of yours, across from stones, it takes them and itself into your store.
 * Once either row is empty the game ends, and each side's stones go to its own store.
 */
(function (root) {
  "use strict";

  const PITS = 6;
  const MAX_STONES = 72; // the most a board set by hand may hold: six to a pit, the biggest usual start
  const NAMES = { 1: "Bottom", 2: "Top" };

  /* The way the stones go round: the top pits right to left, the top player's store,
     the bottom pits left to right, the bottom player's store. Each player skips the other's store. */
  const RING = [
    [0, 5], [0, 4], [0, 3], [0, 2], [0, 1], [0, 0], ["big", 0],
    [1, 0], [1, 1], [1, 2], [1, 3], [1, 4], [1, 5], ["big", 1],
  ];

  const other = (player) => (player === 1 ? 2 : 1);
  const rowOf = (player) => (player === 1 ? 1 : 0);
  const sum = (list) => list.reduce((a, b) => a + b, 0);
  const total = (state) => sum(state.bigPockets) + sum(state.smolPockets.flat());

  function initialState() {
    return { bigPockets: [0, 0], smolPockets: [Array(PITS).fill(4), Array(PITS).fill(4)] };
  }

  /** Once either row is empty, the stones left go to their own side's store. */
  function sweep(state) {
    const bigPockets = state.bigPockets.slice();
    const smolPockets = state.smolPockets.map((row) => row.slice());
    if (smolPockets.some((row) => row.every((n) => n === 0))) {
      smolPockets.forEach((row, r) => {
        bigPockets[r] += sum(row);
        row.fill(0);
      });
    }
    return { bigPockets, smolPockets };
  }

  const isOver = (state) => state.smolPockets.every((row) => row.every((n) => n === 0));

  function getMoves(state, player) {
    const row = rowOf(player);
    const moves = [];
    state.smolPockets[row].forEach((n, c) => { if (n > 0) moves.push([row, c]); });
    return moves;
  }

  /** Where the last stone from this pit lands, for the player whose row is myRow. */
  function landing(state, [row, col], myRow) {
    const start = RING.findIndex(([r, c]) => r === row && c === col);
    const path = [...RING.slice(start + 1), ...RING.slice(0, start + 1)].filter(([r, c]) => r !== "big" || c === myRow);
    return path[(state.smolPockets[row][col] - 1) % path.length];
  }

  function getNextState(state, player, move) {
    const bigPockets = state.bigPockets.slice();
    const smolPockets = state.smolPockets.map((r) => r.slice());
    const mine = rowOf(player);
    const theirs = 1 - mine;
    const [row, col] = move;
    let stones = smolPockets[row][col];
    if (stones === 0) return { state, player };
    smolPockets[row][col] = 0;
    const start = RING.findIndex(([r, c]) => r === row && c === col);
    const ring = [...RING.slice(start + 1), ...RING.slice(0, start + 1)];
    let i = 0;
    while (stones > 0) {
      const [r, c] = ring[i % ring.length];
      i++;
      if (r === "big" && c !== mine) continue; // skip the other player's store
      if (r === "big") bigPockets[c]++;
      else smolPockets[r][c]++;
      stones--;
    }
    const [lastR, lastC] = ring[(i - 1) % ring.length];
    if (lastR === mine && smolPockets[lastR][lastC] === 1 && smolPockets[theirs][lastC] > 0) {
      bigPockets[mine] += smolPockets[theirs][lastC] + 1;
      smolPockets[theirs][lastC] = 0;
      smolPockets[lastR][lastC] = 0;
    }
    const again = lastR === "big" && lastC === mine;
    return { state: sweep({ bigPockets, smolPockets }), player: again ? player : other(player) };
  }

  /** A board is judged by how far ahead the player's store is. */
  const getStateScore = (state, player) => state.bigPockets[rowOf(player)] - state.bigPockets[1 - rowOf(player)];

  const count = (n) => Number.isInteger(n) && n >= 0;

  /** A saved step that makes sense: two stores and two rows of six pits, all whole numbers. */
  const isValid = (state) =>
    !!state &&
    Array.isArray(state.bigPockets) && state.bigPockets.length === 2 && state.bigPockets.every(count) &&
    Array.isArray(state.smolPockets) && state.smolPockets.length === 2 &&
    state.smolPockets.every((row) => Array.isArray(row) && row.length === PITS && row.every(count));

  /** A board set by hand, ready to play from: if a row is empty the game is over, and
      the other row's stones go to their store. */
  const stateFor = (state) => sweep(state);

  /** How many stones a pit or store set by hand can go up to, keeping the board's
      total within MAX_STONES. `at` is [row, column], or ["big", 0 | 1] for a store. */
  function most(state, at) {
    const here = at[0] === "big" ? state.bigPockets[at[1]] : state.smolPockets[at[0]][at[1]];
    return MAX_STONES - total(state) + here;
  }

  const api = {
    PITS, MAX_STONES, NAMES, RING, other, rowOf, total, initialState, isOver, getMoves, landing,
    getNextState, getStateScore, isValid, stateFor, most,
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Mancala = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
