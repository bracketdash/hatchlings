/* Squadro rules and scoring for MinnieMax, shared by the page and the tests.
 *
 * A state is the 7 × 7 board, row by row, one mark a square:
 *   ">" "<"  a lime piece (player 1) going right, or coming back left. Lime's lanes are rows 1 to 5.
 *   "v" "^"  an orange piece (player 2) going down, or coming back up. Orange's lanes are columns 1 to 5.
 *   "+"      an empty crossing; "-" and "|" an empty spot on an edge; " " a corner, where nothing goes.
 * Each player has one piece in each lane. A piece starts on its own edge (lime the left, orange the
 * top), crosses to the far edge, turns around there and comes back. Back on its own edge it's home:
 * "<" in column 0, or "^" in row 0. Four pieces home wins.
 *
 * A move is the square of the piece to move, { ri, ci }. Each lane has its own speed (the dots on its
 * edges): 3 1 2 1 3 across, 1 3 2 3 1 down, going out, and 4 minus that coming back. A piece that runs
 * into one or more of the other player's pieces jumps them all, stops just past them, and sends each
 * back to the start of its trip.
 *
 * For editing the board, a piece's place on its trip is a number from 0 to 12: 0 on its own edge
 * waiting to go, 1 to 5 the crossings going out, 6 the far edge, 7 to 11 the crossings coming back
 * (11 is the one next to home), and 12 home. Going out and coming back pass the same squares, so
 * place p and place 12 - p are the same square, facing the other way.
 */
(function (root) {
  "use strict";

  const NAMES = { 1: "Lime", 2: "Orange" };
  // A win adds 1000 to a score and nothing else adds up to 500, so a score past 500 means a win MinnieMax can force.
  const WIN = 500;
  const HOME = 12;
  const MARKS = [" ", "v", "^", ">", "<", "+", "-", "|"];

  const backwardBase = [0, 6, 3, 2];
  const backwardDiv = [0, 3, 2, 1];
  const homewardPipMap = [null, 3, 2, 1];
  const horPips = [3, 1, 2, 1, 3];
  const verPips = [1, 3, 2, 3, 1];

  /** What an empty square shows. */
  function getFallbackCell(row, col) {
    if ((row === 0 || row === 6) && col >= 1 && col <= 5) return "|";
    if ((col === 0 || col === 6) && row >= 1 && row <= 5) return "-";
    if ((row === 0 || row === 6) && (col === 0 || col === 6)) return " ";
    return "+";
  }

  function getPieceProgress(piece, r, c) {
    let pip;
    switch (piece) {
      case "v":
        return Math.floor(r / verPips[c - 1]);
      case ">":
        return Math.floor(c / horPips[r - 1]);
      case "^":
        pip = verPips[c - 1];
        return backwardBase[pip] + Math.floor((6 - r) / backwardDiv[pip]);
      case "<":
        pip = horPips[r - 1];
        return backwardBase[pip] + Math.floor((6 - c) / backwardDiv[pip]);
      default:
        return 0;
    }
  }

  const isPiece = (candidate) => ["v", "^", ">", "<"].includes(candidate);

  function initialState() {
    return [
      [" ", "v", "v", "v", "v", "v", " "],
      [">", "+", "+", "+", "+", "+", "-"],
      [">", "+", "+", "+", "+", "+", "-"],
      [">", "+", "+", "+", "+", "+", "-"],
      [">", "+", "+", "+", "+", "+", "-"],
      [">", "+", "+", "+", "+", "+", "-"],
      [" ", "|", "|", "|", "|", "|", " "],
    ];
  }

  /** How many of each player's pieces are home: { 1, 2 }. */
  function homeCount(state) {
    let lime = 0;
    let orange = 0;
    for (let i = 1; i <= 5; i++) {
      if (state[i][0] === "<") lime++;
      if (state[0][i] === "^") orange++;
    }
    return { 1: lime, 2: orange };
  }

  const isGameOver = ({ state }) => {
    const home = homeCount(state);
    return home[1] >= 4 || home[2] >= 4;
  };

  /** Who won: the first to bring four pieces home. */
  const winnerOf = (state) => (homeCount(state)[1] >= 4 ? 1 : 2);

  const getMoves = ({ state, player }) => {
    const moves = [];
    for (let ri = 0; ri < 7; ri++) {
      for (let ci = 0; ci < 7; ci++) {
        const cell = state[ri][ci];
        if (
          (player === 1 && ((cell === "<" && ci !== 0) || cell === ">")) ||
          (player === 2 && ((cell === "^" && ri !== 0) || cell === "v"))
        ) {
          moves.push({ ri, ci });
        }
      }
    }
    return moves;
  };

  const getNextState = ({ state, player, move }) => {
    const { ri, ci } = move;
    const next = state.map((row) => row.slice());
    const piece = state[ri][ci];
    // Not a piece, or one already home: nothing moves.
    if (!isPiece(piece) || (piece === "^" && ri === 0) || (piece === "<" && ci === 0)) {
      return { state, player };
    }
    const index = piece === "v" || piece === "^" ? ci - 1 : ri - 1;
    let dr = 0;
    let dc = 0;
    let speed = 0;
    switch (piece) {
      case "v":
        dr = 1;
        speed = verPips[index];
        break;
      case "^":
        dr = -1;
        speed = homewardPipMap[verPips[index]];
        break;
      case ">":
        dc = 1;
        speed = horPips[index];
        break;
      case "<":
        dc = -1;
        speed = homewardPipMap[horPips[index]];
        break;
    }
    next[ri][ci] = getFallbackCell(ri, ci);
    const jumped = [];
    let r = ri;
    let c = ci;
    let distanceRemaining = speed;
    let jumpedMode = false;
    while (distanceRemaining > 0 || jumpedMode) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= 7 || nc < 0 || nc >= 7) break;
      const target = next[nr][nc];
      r = nr;
      c = nc;
      if (isPiece(target)) {
        jumped.push({ r: nr, c: nc, p: target });
        jumpedMode = true;
      } else {
        if (jumpedMode) break;
        distanceRemaining--;
      }
    }
    next[r][c] = piece;
    if ((piece === "v" && r === 6 && ri !== 6) || (piece === "^" && r === 0 && ri !== 0)) {
      next[r][c] = "^";
    } else if ((piece === ">" && c === 6 && ci !== 6) || (piece === "<" && c === 0 && ci !== 0)) {
      next[r][c] = "<";
    }
    for (const { r: jr, c: jc, p } of jumped) {
      next[jr][jc] = getFallbackCell(jr, jc);
      const homeRow = p === "v" ? 0 : p === "^" ? 6 : jr;
      const homeCol = p === ">" ? 0 : p === "<" ? 6 : jc;
      next[homeRow][homeCol] = p;
    }
    return { state: next, player: player === 1 ? 2 : 1 };
  };

  const getStateScore = ({ state, player, movesRemaining }) => {
    const advances = [];
    let completedJourneys = 0;
    for (let ri = 0; ri < 7; ri++) {
      for (let ci = 0; ci < 7; ci++) {
        const cell = state[ri][ci];
        if ((player === 1 && (cell === ">" || cell === "<")) || (player === 2 && (cell === "v" || cell === "^"))) {
          const pieceProgress = getPieceProgress(cell, ri, ci);
          if ((((ri === 0 && ci === 3) || (ri === 3 && ci === 0)) && pieceProgress > 5) || ((ri === 0 || ci === 0) && pieceProgress > 7)) {
            advances.push(50);
            completedJourneys++;
          } else {
            advances.push(pieceProgress);
          }
        }
      }
    }
    const score = advances
      .sort((a, b) => b - a)
      .slice(0, 4)
      .reduce((a, b) => a + b, 0);
    return completedJourneys > 3 ? score + 1000 + movesRemaining : score;
  };

  const getStateKey = ({ state, player }) => state.flat().join("") + player;

  /* ---------- places along a trip, for editing ---------- */

  /** The square [row, column] of a player's piece in lane k (0 to 4) at place p (0 to 12). */
  function cellOf(player, k, p) {
    const d = p <= 6 ? p : HOME - p; // how far from its own edge
    return player === 1 ? [k + 1, d] : [d, k + 1];
  }

  /** The mark a piece shows at place p: heading out, or turned for home. */
  const markOf = (player, p) => (player === 1 ? (p < 6 ? ">" : "<") : p < 6 ? "v" : "^");

  /**
   * Every piece's place, { 1: [5 places], 2: [5 places] }, read from a board; null if the board
   * isn't one a game could have: a piece off its lane or facing the wrong way at the far edge,
   * a lane with no piece or two, or anything but empty squares elsewhere.
   */
  function placesOf(state) {
    if (!Array.isArray(state) || state.length !== 7) return null;
    if (!state.every((row) => Array.isArray(row) && row.length === 7 && row.every((c) => MARKS.includes(c)))) return null;
    const places = { 1: [], 2: [] };
    for (let k = 0; k < 5; k++) {
      for (const player of [1, 2]) {
        const found = [];
        for (let d = 0; d < 7; d++) {
          const [r, c] = player === 1 ? [k + 1, d] : [d, k + 1];
          const mark = state[r][c];
          const out = player === 1 ? ">" : "v";
          const back = player === 1 ? "<" : "^";
          if (mark === out && d < 6) found.push(d);
          else if (mark === back) found.push(HOME - d);
        }
        if (found.length !== 1) return null;
        places[player][k] = found[0];
      }
    }
    const rebuilt = boardOf(places);
    return rebuilt && rebuilt.every((row, r) => row.every((c, i) => c === state[r][i])) ? places : null;
  }

  /** The board for every piece's place; null if two pieces would share a square. */
  function boardOf(places) {
    const b = Array.from({ length: 7 }, (_, r) => Array.from({ length: 7 }, (_, c) => getFallbackCell(r, c)));
    for (const player of [1, 2]) {
      for (let k = 0; k < 5; k++) {
        const p = places[player][k];
        const [r, c] = cellOf(player, k, p);
        if (isPiece(b[r][c])) return null;
        b[r][c] = markOf(player, p);
      }
    }
    return b;
  }

  /** The piece on a square, { player, k }, or null. */
  function pieceAt(places, r, c) {
    for (const player of [1, 2]) {
      for (let k = 0; k < 5; k++) {
        const [pr, pc] = cellOf(player, k, places[player][k]);
        if (pr === r && pc === c) return { player, k };
      }
    }
    return null;
  }

  /** The squares of a piece's lane, from its own edge to the far one. */
  const laneOf = (player, k) => [0, 1, 2, 3, 4, 5, 6].map((d) => cellOf(player, k, d));

  /**
   * Put a piece on a square of its lane, for editing. On its own square it turns around (going out
   * becomes coming back, and waiting to go becomes home); elsewhere it keeps going the way it was,
   * so a piece coming back that's put on its own edge is home. Gives back the new places, or null
   * when the square isn't on its lane or another piece is there.
   */
  function placePiece(places, player, k, r, c) {
    const p = places[player][k];
    const d = laneOf(player, k).findIndex(([lr, lc]) => lr === r && lc === c);
    if (d < 0) return null;
    let to;
    if (cellOf(player, k, p)[player === 1 ? 1 : 0] === d) to = HOME - p;
    else if (d === 6) to = 6;
    else to = p >= 6 ? HOME - d : d;
    const next = { 1: places[1].slice(), 2: places[2].slice() };
    next[player][k] = to;
    return boardOf(next) ? next : null;
  }

  /** Every piece back on its own edge, ready to go. */
  const startPlaces = () => ({ 1: [0, 0, 0, 0, 0], 2: [0, 0, 0, 0, 0] });

  /** A saved step that makes sense: a board a game could have, with five pieces a side each in its lane. */
  const isValidState = ({ state }) => placesOf(state) !== null;

  /** What MinnieMax needs, passed straight into its config. */
  const config = { initialState: initialState(), getMoves, getNextState, getStateScore, getStateKey, isGameOver, isValidState };

  const api = {
    NAMES, WIN, HOME, config, initialState, getMoves, getNextState, getStateScore, getStateKey, isGameOver, isValidState,
    winnerOf, homeCount, cellOf, placesOf, boardOf, pieceAt, laneOf, placePiece, startPlaces,
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Squadro = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
