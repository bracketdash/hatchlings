/* Boop rules and scoring for MinnieMax, shared by the page and the tests.
 *
 * A state is { board, pieces }:
 *   board   6 rows of 6 squares: "e" empty, "o" / "O" a lime kitten / cat (player 1),
 *           "t" / "T" an orange kitten / cat (player 2)
 *   pieces  what's in hand: [lime kittens, lime cats, orange kittens, orange cats]
 * Each player owns eight pieces, always: the ones on the bed plus the ones in hand.
 * A move is [row, column, piece].
 *
 * Placing a piece boops every piece touching it one square away (kittens can't boop
 * cats), unless the square behind is taken; off the edge, a piece goes back to its
 * owner's hand. Three of a player's pieces in a row graduate: they leave the bed and
 * come back to the hand as cats. Three cats in a row, or all eight cats on the bed, wins.
 */
(function (root) {
  "use strict";

  const SIZE = 6;
  const TOTAL = 8; // pieces per player
  const WIN = 10000; // getStateScore adds this for a win, so a score past it is a win MinnieMax can force
  const KINDS = ["o", "O", "t", "T"]; // the order of the counts in `pieces`
  const NAMES = { 1: "Lime", 2: "Orange" };
  const PIECE_NAMES = { e: "Empty", o: "Lime kitten", O: "Lime cat", t: "Orange kitten", T: "Orange cat" };
  const KITTEN = { 1: "o", 2: "t" };
  const CAT = { 1: "O", 2: "T" };

  const other = (player) => (player === 1 ? 2 : 1);
  const ownerOf = (piece) => (piece === "o" || piece === "O" ? 1 : piece === "t" || piece === "T" ? 2 : 0);
  const copy = (state) => ({ board: state.board.map((row) => row.slice()), pieces: state.pieces.slice() });
  const count = (board, pieces) => board.flat().filter((c) => pieces.includes(c)).length;
  const onBed = (board, player) => count(board, [KITTEN[player], CAT[player]]);

  function initialState() {
    return { board: Array.from({ length: SIZE }, () => Array(SIZE).fill("e")), pieces: [TOTAL, 0, TOTAL, 0] };
  }

  /** Every line of three squares that all hold one of `pieces`, as [row, column, piece] triples. */
  function findTriplets(board, pieces) {
    const matches = [];
    const isMatch = (r, c) => r >= 0 && r < SIZE && c >= 0 && c < SIZE && pieces.includes(board[r][c]);
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        if (!isMatch(r, c)) continue;
        for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [-1, 1]]) {
          if (isMatch(r + dr, c + dc) && isMatch(r + 2 * dr, c + 2 * dc)) {
            matches.push([0, 1, 2].map((k) => [r + k * dr, c + k * dc, board[r + k * dr][c + k * dc]]));
          }
        }
      }
    }
    return matches;
  }

  /** Has this player won: three cats in a row, or all eight cats on the bed? */
  const hasWon = (board, player) => count(board, [CAT[player]]) === TOTAL || findTriplets(board, [CAT[player]]).length > 0;

  const isOver = (state) => hasWon(state.board, 1) || hasWon(state.board, 2);

  /** Who won, with `player` to move: a boop that makes lines for both wins for the one who just moved. */
  function winnerOf(board, player) {
    const lime = hasWon(board, 1);
    const orange = hasWon(board, 2);
    return lime && orange ? other(player) : lime ? 1 : orange ? 2 : 0;
  }

  function getMoves(state, player) {
    const kinds = [];
    if (state.pieces[player === 1 ? 0 : 2] > 0) kinds.push(KITTEN[player]);
    if (state.pieces[player === 1 ? 1 : 3] > 0) kinds.push(CAT[player]);
    const moves = [];
    for (const piece of kinds) {
      state.board.forEach((row, r) => row.forEach((cell, c) => { if (cell === "e") moves.push([r, c, piece]); }));
    }
    return moves;
  }

  /** At the start of a player's turn with every piece on the bed, one kitten graduates (the first one found). */
  function startTurn(next, player) {
    const hand = player === 1 ? 0 : 2;
    if (next.pieces[hand] + next.pieces[hand + 1] > 0) return;
    const row = next.board.findIndex((cells) => cells.includes(KITTEN[player]));
    if (row < 0) return;
    next.board[row][next.board[row].indexOf(KITTEN[player])] = "e";
    next.pieces[hand + 1]++;
  }

  function getNextState(state, player, move) {
    const next = copy(state);
    const [row, col, piece] = move;
    next.pieces[KINDS.indexOf(piece)]--;
    next.board[row][col] = piece;
    const big = piece === "O" || piece === "T";
    for (const [dr, dc] of [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]]) {
      const r = row + dr, c = col + dc;
      if (r < 0 || r >= SIZE || c < 0 || c >= SIZE) continue;
      const target = next.board[r][c];
      if (target === "e" || !(big || target === "o" || target === "t")) continue; // kittens can't boop cats
      const r2 = r + dr, c2 = c + dc;
      if (r2 < 0 || r2 >= SIZE || c2 < 0 || c2 >= SIZE) {
        next.board[r][c] = "e";
        next.pieces[KINDS.indexOf(target)]++;
      } else if (next.board[r2][c2] === "e") {
        next.board[r][c] = "e";
        next.board[r2][c2] = target;
      }
    }
    const nextPlayer = other(player);
    // Three cats in a row wins, so nothing graduates; the game is over.
    if (findTriplets(next.board, ["O"]).length || findTriplets(next.board, ["T"]).length) {
      return { state: next, player: nextPlayer };
    }
    // Any other line of three graduates: kittens come back as cats, cats come
    // back as cats. Each player's line graduates, even one an opponent's boop made.
    // (With more than one line to pick from, the helper takes the first.)
    for (const mine of [["o", "O"], ["t", "T"]]) {
      const triplets = findTriplets(next.board, mine);
      if (!triplets.length) continue;
      for (const [r, c, p] of triplets[0]) {
        next.board[r][c] = "e";
        next.pieces[KINDS.indexOf(p.toUpperCase())]++;
      }
    }
    startTurn(next, nextPlayer);
    return { state: next, player: nextPlayer };
  }

  /** A board is judged by the player's own cats and kittens: a cat on the bed counts 3, a cat in hand 2, a kitten on the bed 1. */
  function getStateScore(state, player, movesRemaining) {
    const kittens = count(state.board, [KITTEN[player]]);
    const cats = count(state.board, [CAT[player]]);
    let points = state.pieces[player === 1 ? 1 : 3] * 2 + kittens + cats * 3;
    if (hasWon(state.board, player)) points += WIN + movesRemaining;
    if (findTriplets(state.board, [CAT[other(player)]]).length) points -= WIN + movesRemaining;
    return points;
  }

  /** A saved step that makes sense: a 6 × 6 board of known pieces, and hands that make
      each player's eight pieces with what's on the bed. */
  function isValid(state) {
    if (!state || !Array.isArray(state.board) || state.board.length !== SIZE) return false;
    if (!state.board.every((row) => Array.isArray(row) && row.length === SIZE && row.every((c) => c === "e" || KINDS.includes(c)))) return false;
    if (!Array.isArray(state.pieces) || state.pieces.length !== 4 || !state.pieces.every((n) => Number.isInteger(n) && n >= 0)) return false;
    return [1, 2].every((p) => onBed(state.board, p) + state.pieces[p === 1 ? 0 : 2] + state.pieces[p === 1 ? 1 : 3] === TOTAL);
  }

  /** The hands that go with a board set by hand: each player holds what isn't on the bed,
      `cats` = [lime, orange] of it cats (as many as fit) and the rest kittens. */
  function handsFor(board, cats) {
    const pieces = [];
    for (const p of [1, 2]) {
      const left = Math.max(0, TOTAL - onBed(board, p));
      const c = Math.max(0, Math.min(cats[p - 1] || 0, left));
      pieces.push(left - c, c);
    }
    return pieces;
  }

  /** A board set by hand, ready to play from with `player` to move: the hands make up
      eight pieces each, and a player with nothing in hand graduates a kitten first. */
  function stateFor(board, cats, player) {
    const next = { board: board.map((row) => row.slice()), pieces: handsFor(board, cats) };
    if (!isOver(next)) startTurn(next, player);
    return next;
  }

  /** Where a tap while editing takes a square: empty, lime kitten, lime cat, orange
      kitten, orange cat, empty, skipping a color that already has all eight on the bed. */
  function nextPiece(board, r, c) {
    const cycle = ["e", "o", "O", "t", "T"];
    let k = cycle.indexOf(board[r][c]);
    for (;;) {
      k = (k + 1) % cycle.length;
      const piece = cycle[k];
      const p = ownerOf(piece);
      // A color with all eight on the bed has no piece to spare, unless this square is already one of theirs.
      if (!p || ownerOf(board[r][c]) === p || onBed(board, p) < TOTAL) return piece;
    }
  }

  const api = {
    SIZE, TOTAL, WIN, KINDS, NAMES, PIECE_NAMES, other, ownerOf, onBed, initialState, findTriplets, hasWon, isOver,
    winnerOf, getMoves, getNextState, getStateScore, isValid, handsFor, stateFor, nextPiece,
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Boop = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
