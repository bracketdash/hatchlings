const Q = window.Quarto;
const STORAGE_KEY = "quartohelper";
const TRAITS = ["big", "circle", "empty", "hollow", "lime", "little", "orange", "solid", "square"];

const container = document.querySelector(".container");
const statusEl = document.getElementById("status");
const hintEl = document.getElementById("hint");
const turnEl = document.getElementById("switch-turn");
const editEl = document.getElementById("edit");
const clearEl = document.getElementById("clear");
const boardEl = document.querySelector(".board");
const poolEl = document.querySelector(".pool");
const squares = Array.from(document.querySelectorAll(".board .row"), (row) => Array.from(row.children));
const poolCells = Array.from(document.querySelectorAll(".pool .row"), (row) => Array.from(row.children));

let scores = null;  // MinnieMax's scored moves for the board shown, once they're in
let editing = null; // { board, held, flip, top, length } while the board is being edited

/* ---------- the position ---------- */

/** What the board shows: the game, or the board being edited, with the player whose step it is. */
function shown(minnie) {
  if (!editing) return minnie.getState();
  const state = { board: editing.board, selectedPiece: editing.held, flip: editing.flip };
  return { state, player: Q.playerFor(state) };
}

const sameSpot = (a, b) => (!a && !b) || (!!a && !!b && a[0] === b[0] && a[1] === b[1]);

/* ---------- drawing ---------- */

/** Show a piece's traits on a square or a pool spot, or an empty one. */
function drawPiece(el, code) {
  el.classList.remove(...TRAITS);
  if (code === "e") el.classList.add("empty");
  else el.classList.add(code[0] === "l" ? "little" : "big", code[1] === "l" ? "lime" : "orange", code[2] === "s" ? "solid" : "hollow", code[3] === "s" ? "square" : "circle");
}

function render(minnie) {
  const { state, player } = shown(minnie);
  const lines = Q.quartoLines(state.board);
  const over = lines.length > 0 || Q.isFull(state.board);
  const won = new Set(lines.flat().map(([r, c]) => r + "," + c));
  const aiTurn = !editing && minnie.isAiTurn(); // MinnieMax is choosing its own move
  const best = !editing && !over && scores && scores.length ? scores[0].move : null;
  const used = state.board.flat();

  squares.forEach((row, r) => row.forEach((el, c) => {
    const code = state.board[r][c];
    drawPiece(el, code);
    el.classList.toggle("is-won", won.has(r + "," + c));
    el.classList.toggle("dim", over && lines.length > 0 && code !== "e" && !won.has(r + "," + c));
    el.classList.toggle("suggested", !!best && best[0] === "board" && best[1] === r && best[2] === c);
    let label = `${code === "e" ? "Empty" : Q.pieceName(code)}, row ${r + 1}, column ${c + 1}`;
    if (editing && code !== "e") label += ", tap to take it off";
    el.setAttribute("aria-label", label);
  }));

  poolCells.forEach((row, r) => row.forEach((el, c) => {
    const code = Q.PIECES[r][c];
    const onBoard = used.includes(code);
    const inHand = sameSpot(state.selectedPiece, [r, c]);
    drawPiece(el, onBoard ? "e" : code);
    el.classList.toggle("selected", inHand);
    el.classList.toggle("suggested", !!best && best[0] === "pool" && best[1] === r && best[2] === c);
    // A piece on the board leaves an empty spot that can't be picked; the keyboard skips it.
    // Once the game is over, no piece can be picked, unless the board is being edited.
    el.disabled = onBoard || (over && !editing);
    el.setAttribute("aria-label", Q.pieceName(code));
    el.setAttribute("aria-pressed", String(inHand));
  }));

  container.classList.toggle("mode-placing", !!state.selectedPiece);
  container.classList.toggle("mode-selecting", !state.selectedPiece);
  container.classList.toggle("mode-over", over);
  container.classList.toggle("ai-turn", aiTurn);
  container.classList.toggle("editing", !!editing);

  statusEl.classList.toggle("is-over", over);
  // The player who placed the last piece is the one to give next: they made the Quarto. (A piece picked while editing doesn't count.)
  if (lines.length) statusEl.textContent = `Player ${Q.playerFor({ ...state, selectedPiece: null })} wins!`;
  else if (over) statusEl.textContent = "It's a draw.";
  else statusEl.textContent = `Player ${player} to ${state.selectedPiece ? "place the piece" : "give a piece"}`;

  hintEl.textContent = hintText(minnie, state, over, aiTurn);
  turnEl.textContent = `Player ${3 - player}'s turn instead`;
  turnEl.disabled = aiTurn;
  editEl.textContent = editing ? "Done" : "Edit board";
  editEl.disabled = aiTurn;
  editEl.classList.toggle("hl-btn--primary", !!editing);
  clearEl.hidden = !editing;
}

function hintText(minnie, state, over, aiTurn) {
  if (editing) return "Tap a piece, then a square to place it, or a placed piece to take it off. Leave the given piece picked, then tap Done.";
  if (over) return "Undo a move, edit the board or start a new game.";
  if (aiTurn) {
    // Playing both sides, MinnieMax gives and places pieces for itself.
    const watching = minnie.aiPlayer === 3;
    return state.selectedPiece
      ? (watching ? "MinnieMax is placing the piece it was given…" : "MinnieMax is placing the piece you gave it…")
      : (watching ? "MinnieMax is choosing a piece to give…" : "MinnieMax is choosing a piece to give you…");
  }
  const advice = minnie.shouldShowBestMove(); // "Highlight best move" is on, and it's a person's step
  return state.selectedPiece
    ? "Now tap a square to place it." + (advice ? " The ringed square is the best spot." : "")
    : "Tap the piece you've been given (or are giving)." + (advice ? " The ringed piece is the best one to hand over." : "");
}

/* ---------- thinking ---------- */

function think(minnie) {
  scores = null;
  render(minnie);
  if (editing || !minnie.shouldShowBestMove()) return; // "Highlight best move" is off, or MinnieMax is to move
  minnie.getScoredMoves().then((scored) => {
    // null: the board changed while it was waiting to think. []: the game is over.
    if (!scored || editing || !minnie.shouldShowBestMove()) return;
    scores = scored;
    render(minnie);
  });
}

/* ---------- moves and tools ---------- */

/** A tap on a board square while playing: place the piece in hand there. */
function place(minnie, r, c) {
  const { state, player } = minnie.getState();
  if (!state.selectedPiece || state.board[r][c] !== "e" || Q.isGameOver({ state }) || minnie.isAiTurn()) return;
  const next = Q.getNextState({ state, player, move: ["board", r, c] });
  minnie.pushState(next.state, next.player); // onChange thinks about the new board
}

/** A tap on a pool piece while playing: give it, or change which piece is given. */
function give(minnie, r, c) {
  const { state, player } = minnie.getState();
  if (state.board.flat().includes(Q.PIECES[r][c]) || Q.isGameOver({ state }) || minnie.isAiTurn()) return;
  // Playing against MinnieMax, the piece it gave you is yours to place, not to swap.
  if (state.selectedPiece && minnie.aiPlayer) return;
  if (sameSpot(state.selectedPiece, [r, c])) return; // already this one
  // A piece is already picked: this changes which one, and it's still the same player's turn.
  const next = state.selectedPiece
    ? { state: { ...state, selectedPiece: [r, c] }, player }
    : Q.getNextState({ state, player, move: ["pool", r, c] });
  minnie.pushState(next.state, next.player);
}

/** Editing: a tap on a square takes its piece off, or places the picked piece there. */
function editSquare(minnie, r, c) {
  if (editing.board[r][c] !== "e") editing.board[r][c] = "e";
  else if (editing.held) {
    editing.board[r][c] = Q.codeAt(editing.held);
    editing.held = null;
  } else return;
  render(minnie);
}

/** Editing: a tap on a pool piece picks it, or puts it back. */
function editPool(minnie, r, c) {
  if (editing.board.flat().includes(Q.PIECES[r][c])) return;
  editing.held = sameSpot(editing.held, [r, c]) ? null : [r, c];
  render(minnie);
}

/** Hand the step to the other player without changing the board. */
function switchTurn(minnie) {
  if (editing) {
    editing.flip = !editing.flip;
    return render(minnie);
  }
  const { state, player } = minnie.getState();
  const next = { board: state.board, selectedPiece: state.selectedPiece };
  if (!state.flip) next.flip = true;
  minnie.replaceState(next, 3 - player);
}

function startEditing(minnie) {
  const { state } = minnie.getState();
  editing = { board: state.board.map((row) => row.slice()), held: state.selectedPiece, flip: !!state.flip, top: minnie.getState(), length: minnie.history.length };
  think(minnie);
}

/** Keep the edited board as a new step, so Undo brings back the old one. */
function stopEditing(minnie) {
  const { board, held, flip } = editing;
  const { state } = minnie.getState();
  editing = null;
  // Once the game is over, no piece is waiting to be placed.
  const next = { board, selectedPiece: held && !Q.isGameOver({ state: { board } }) ? held : null };
  if (flip) next.flip = true;
  const same = board.flat().join() === state.board.flat().join() && sameSpot(next.selectedPiece, state.selectedPiece);
  if (!same) minnie.pushState(next, Q.playerFor(next));
  else if (flip !== !!state.flip) minnie.replaceState(next, Q.playerFor(next));
  else think(minnie); // nothing changed: just show the advice again
}

new MinnieMax({
  el: document.querySelector(".minniemax"),
  localStorageKey: STORAGE_KEY,
  ...Q.config, // the rules, and isValidState: a save from an older or broken copy keeps only the steps that make sense
  onChange: ({ minnie }) => {
    // Undo and New Game drop an unfinished edit; a new choice in the control bar keeps it.
    if (editing && (minnie.history.length !== editing.length || minnie.getState() !== editing.top)) editing = null;
    think(minnie);
  },
  onReady: ({ minnie }) => {
    // Games saved by older versions named the giver for both steps of a turn: the board says who it is.
    minnie.history = minnie.history.map(({ state }) => ({ state: { ...state, selectedPiece: state.selectedPiece || null }, player: Q.playerFor(state) }));
    boardEl.addEventListener("click", (e) => {
      const el = e.target.closest(".row > button");
      if (!el) return;
      const r = squares.findIndex((row) => row.includes(el));
      const c = squares[r].indexOf(el);
      if (editing) editSquare(minnie, r, c);
      else place(minnie, r, c);
    });
    poolEl.addEventListener("click", (e) => {
      const el = e.target.closest(".row > button");
      if (!el) return;
      const r = poolCells.findIndex((row) => row.includes(el));
      const c = poolCells[r].indexOf(el);
      if (editing) editPool(minnie, r, c);
      else give(minnie, r, c);
    });
    turnEl.addEventListener("click", () => switchTurn(minnie));
    editEl.addEventListener("click", () => (editing ? stopEditing(minnie) : startEditing(minnie)));
    clearEl.addEventListener("click", () => {
      if (!editing) return;
      editing.board = Q.emptyBoard();
      editing.held = null;
      render(minnie);
    });
    window.QuartoApp = {
      minnie, place, give,
      get scores() { return scores; },
      get editing() { return !!editing; },
    };
  },
});
