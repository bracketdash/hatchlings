/* Quarto rules and scoring for MinnieMax, shared by the page and the tests.
 *
 * A piece is a four-letter code, one letter a trait: l / b little or big, l / o lime or orange,
 * s / h solid or hollow, s / c square or circle ("bohc" is big orange hollow circle). PIECES lays
 * the 16 out as the pool on the page does, 4 rows of 4; a piece in the pool is [row, column].
 *
 * A state is { board, selectedPiece, flip }:
 *   board          4 rows of 4: a piece code, or "e" for an empty square
 *   selectedPiece  the piece given and waiting to be placed, [row, column] in PIECES, or null
 *   flip           true when the turn was handed to the other player (left out when false)
 *
 * A turn has two steps, each a move made by the player who decides it: one player gives a piece
 * (["pool", r, c]), which hands the turn over, and the other places it (["board", r, c]) and then
 * gives the next. So the board alone says whose step it is (playerFor), unless the turn was handed
 * over, which flip records. Player 1 gives the first piece.
 *
 * Whoever places the piece that makes a Quarto (four in a line that share a trait) wins; a full
 * board with none is a draw. A win scores 1 plus the moves left to look ahead, so a sooner win
 * scores higher.
 */
(function (root) {
  "use strict";

  const PIECES = [
    ["llhs", "llsc", "lohs", "losc"],
    ["llss", "llhc", "loss", "lohc"],
    ["blhs", "blsc", "bohs", "bosc"],
    ["blss", "blhc", "boss", "bohc"],
  ];
  const ALL = PIECES.flat();

  /** "Big lime hollow circle", for a piece's code. */
  const pieceName = (code) =>
    `${code[0] === "l" ? "Little" : "Big"} ${code[1] === "l" ? "lime" : "orange"} ${code[2] === "s" ? "solid" : "hollow"} ${code[3] === "s" ? "square" : "circle"}`;

  /** The code of a piece in the pool, by [row, column]. */
  const codeAt = ([r, c]) => PIECES[r][c];

  /** Where a piece sits in the pool, [row, column]. */
  function poolSpot(code) {
    const i = ALL.indexOf(code);
    return i < 0 ? null : [Math.floor(i / 4), i % 4];
  }

  // Every line of four: the rows, the columns and the two diagonals.
  const LINES = [];
  for (let i = 0; i < 4; i++) {
    LINES.push([0, 1, 2, 3].map((k) => [i, k]));
    LINES.push([0, 1, 2, 3].map((k) => [k, i]));
  }
  LINES.push([0, 1, 2, 3].map((k) => [k, k]));
  LINES.push([0, 1, 2, 3].map((k) => [k, 3 - k]));

  /** Every line of four pieces sharing at least one trait, as lists of [row, column]. */
  function quartoLines(board) {
    return LINES.filter((line) => {
      const cells = line.map(([r, c]) => board[r][c]);
      if (cells.includes("e")) return false;
      return [0, 1, 2, 3].some((t) => cells.every((cell) => cell[t] === cells[0][t]));
    });
  }

  const hasQuarto = (board) => quartoLines(board).length > 0;
  const isFull = (board) => board.every((row) => row.every((cell) => cell !== "e"));
  const placedCount = (board) => board.flat().filter((cell) => cell !== "e").length;

  /**
   * Who decides the next step: player one gives the first piece, player two places it and gives
   * the next, and so on, unless the turn was handed to the other player.
   */
  function playerFor(state) {
    const giver = placedCount(state.board) % 2 === 0 ? 1 : 2;
    const base = state.selectedPiece ? 3 - giver : giver;
    return state.flip ? 3 - base : base;
  }

  const emptyBoard = () => [0, 1, 2, 3].map(() => ["e", "e", "e", "e"]);
  const initialState = () => ({ board: emptyBoard(), selectedPiece: null });

  /**
   * A saved step that makes sense: a 4 × 4 board of real pieces, each used once, a piece to place
   * that isn't on it (or none), and flip true or left out.
   */
  function isValidState({ state: s }) {
    if (!s || !Array.isArray(s.board) || s.board.length !== 4) return false;
    if (!s.board.every((row) => Array.isArray(row) && row.length === 4)) return false;
    if ("flip" in s && typeof s.flip !== "boolean") return false;
    const placed = s.board.flat().filter((c) => c !== "e");
    if (!placed.every((c) => ALL.includes(c)) || new Set(placed).size !== placed.length) return false;
    if (s.selectedPiece === null || s.selectedPiece === undefined) return true;
    const [r, c] = Array.isArray(s.selectedPiece) ? s.selectedPiece : [];
    return Number.isInteger(r) && Number.isInteger(c) && r >= 0 && r < 4 && c >= 0 && c < 4 && !placed.includes(PIECES[r][c]);
  }

  const getMoves = ({ state }) => {
    const moves = [];
    if (state.selectedPiece) {
      state.board.forEach((row, r) => row.forEach((cell, c) => cell === "e" && moves.push(["board", r, c])));
      return moves;
    }
    const used = state.board.flat();
    PIECES.forEach((row, r) => row.forEach((code, c) => !used.includes(code) && moves.push(["pool", r, c])));
    return moves;
  };

  const getNextState = ({ state, player, move }) => {
    const [type, r, c] = move;
    const next = { board: state.board.map((row) => row.slice()), selectedPiece: type === "board" ? null : [r, c] };
    if (state.flip) next.flip = true;
    if (type === "board") next.board[r][c] = codeAt(state.selectedPiece);
    // Whoever gives a piece hands the turn over: the other player places it, then gives one back.
    return { state: next, player: type === "pool" ? 3 - player : player };
  };

  // The player who places the piece that makes a Quarto wins; sooner wins score higher.
  const getStateScore = ({ state, player, movesRemaining, lastPlayer }) => {
    if (!hasQuarto(state.board)) return 0;
    const score = 1 + movesRemaining;
    return player === lastPlayer ? score : -score;
  };

  const getStateKey = ({ state, player }) => state.board.flat().join("") + (state.selectedPiece || "") + player;

  // Over when someone makes a line of four sharing a trait, or the board fills (a draw).
  const isGameOver = ({ state }) => hasQuarto(state.board) || isFull(state.board);

  /** What MinnieMax needs, passed straight into its config. */
  const config = { initialState: initialState(), getMoves, getNextState, getStateScore, getStateKey, isGameOver, isValidState };

  const api = {
    PIECES, config, pieceName, codeAt, poolSpot, quartoLines, hasQuarto, isFull, placedCount, playerFor, emptyBoard,
    initialState, isValidState, getMoves, getNextState, getStateScore, getStateKey, isGameOver,
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Quarto = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
