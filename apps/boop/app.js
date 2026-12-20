const B = window.Boop;
const STORAGE_KEY = "boophelper";
const DOTS = { 1: "hl-dot--lime", 2: "hl-dot--orange" };

const containerEl = document.querySelector(".container");
const statusEl = document.getElementById("status");
const hintEl = document.getElementById("hint");
const turnEl = document.getElementById("switch-turn");
const editEl = document.getElementById("edit");
const clearEl = document.getElementById("clear");
const rows = [...document.querySelectorAll(".board .row")];
const hands = [...document.querySelectorAll(".pieces > div")];

let selectedPiece = false; // the piece picked up from the hand, waiting for a square
let selectedAt = -1;       // which place in the hand it was picked from
let scores = null;         // MinnieMax's scored moves for the board shown, once they're in
let editing = null;        // { board, cats: [lime, orange], player, top, length } while the bed is being edited

/* ---------- the position ---------- */

/** What the bed shows: the game, or the board being edited (with the hands that go with it). */
function shown(minnie) {
  if (!editing) return minnie.getState();
  return { state: { board: editing.board, pieces: B.handsFor(editing.board, editing.cats) }, player: editing.player };
}

/* ---------- drawing ---------- */

function render(minnie) {
  const { state, player } = shown(minnie);
  const drawn = !editing && minnie.isDrawByRepetition(); // the same position came up a third time
  const over = B.isOver(state) || drawn;
  const aiTurn = !editing && minnie.isAiTurn(); // MinnieMax is choosing its own move
  const best = !editing && !over && scores && scores.length ? scores[0].move : null;

  state.board.forEach((row, r) => row.forEach((cell, c) => {
    const square = rows[r].children[c];
    const classes = square.classList;
    classes.remove("empty", "little", "big", "one", "two", "suggested");
    if (cell === "e") classes.add("empty");
    else classes.add(cell === "o" || cell === "t" ? "little" : "big", B.ownerOf(cell) === 1 ? "one" : "two");
    if (best && best[0] === r && best[1] === c) classes.add("suggested");
    square.setAttribute("aria-label", `${B.PIECE_NAMES[cell]}, row ${r + 1}, column ${c + 1}` + (editing ? ", tap to change" : ""));
  }));

  hands.forEach((hand, index) => {
    const p = index + 1;
    const kittens = state.pieces[2 * index];
    const cats = state.pieces[2 * index + 1];
    const suggest = best && p === player ? (best[2] === "O" || best[2] === "T" ? "big" : "little") : "";
    let suggested = false;
    [...hand.children].forEach((piece, k) => {
      const classes = piece.classList;
      classes.remove("little", "big", "selected", "suggested");
      const kind = k < kittens ? "little" : k < kittens + cats ? "big" : "";
      if (kind) classes.add(kind);
      // The first piece of the suggested kind is ringed.
      if (kind && kind === suggest && !suggested) { classes.add("suggested"); suggested = true; }
      // An empty place in the hand: nothing to pick, so the keyboard skips it.
      piece.disabled = !kind;
      const name = kind ? B.PIECE_NAMES[(p === 1 ? "o" : "t")[kind === "big" ? "toUpperCase" : "toLowerCase"]()] : "";
      piece.setAttribute("aria-label", !kind ? "" : editing ? `${name} in hand, tap to make it a ${kind === "big" ? "kitten" : "cat"}` : name);
    });
  });
  if (selectedPiece) {
    const index = selectedPiece === "o" || selectedPiece === "O" ? 0 : 1;
    const kind = selectedPiece === "O" || selectedPiece === "T" ? "big" : "little";
    const at = hands[index].children[selectedAt];
    const piece = at && at.classList.contains(kind) ? at : hands[index].querySelector("." + kind);
    if (piece) piece.classList.add("selected");
  }
  containerEl.classList.toggle("piece-selected", !!selectedPiece);
  containerEl.classList.toggle("ai-turn", aiTurn);
  containerEl.classList.toggle("editing", !!editing);

  statusEl.classList.toggle("is-over", over);
  if (drawn) statusEl.textContent = "A draw: the same position came up three times.";
  else if (over) statusEl.textContent = `${B.NAMES[B.winnerOf(state.board, player)]} wins!`;
  else statusEl.innerHTML = `<span class="hl-dot ${DOTS[player]}"></span>${B.NAMES[player]} to move`;

  hintEl.textContent = hintText(minnie, player, over, aiTurn);
  turnEl.textContent = B.NAMES[B.other(player)] + "'s turn instead";
  turnEl.disabled = aiTurn;
  editEl.textContent = editing ? "Done" : "Edit board";
  editEl.disabled = aiTurn;
  editEl.classList.toggle("hl-btn--primary", !!editing);
  clearEl.hidden = !editing;
}

function hintText(minnie, player, over, aiTurn) {
  if (editing) return "Tap a square to change it: lime kitten, lime cat, orange kitten, orange cat, empty. Tap a piece in hand to swap kitten and cat. Tap Done when the bed matches yours.";
  if (over) return "Undo a move, edit the board or start a new game.";
  if (aiTurn) return `MinnieMax is choosing ${B.NAMES[player]}'s move…`;
  if (selectedPiece) return "Now tap an empty square to put it there.";
  if (!minnie.shouldShowBestMove()) return "Your move: tap a kitten or cat in your hand, then a square.";
  if (!scores) return "Thinking…";
  if (!scores.length) return "";
  const { score, depth } = scores[0];
  if (score >= B.WIN) return `${B.NAMES[player]} can force a win: the ringed piece on the ringed square.`;
  if (score <= -B.WIN) return `${B.NAMES[B.other(player)]} can force a win from here. The ringed move holds out longest.`;
  return `Best move, looking ${depth} moves ahead: the ringed piece on the ringed square.`;
}

/* ---------- thinking ---------- */

function think(minnie) {
  scores = null;
  render(minnie);
  if (editing || !minnie.shouldShowBestMove() || minnie.isDrawByRepetition()) return; // "Highlight best move" is off, or MinnieMax is to move
  if (B.isOver(minnie.getState().state)) return;
  minnie.getScoredMoves().then((scored) => {
    // null: the board changed while it was waiting to think. []: the game is over.
    if (!scored || editing || !minnie.shouldShowBestMove()) return;
    scores = scored;
    render(minnie);
  });
}

/* ---------- moves and tools ---------- */

/** Pick up a piece from the hand of the player to move (or swap kitten and cat while editing). */
function pickPiece(minnie, index, piece) {
  const kind = piece.classList.contains("big") ? "big" : piece.classList.contains("little") ? "little" : "";
  if (!kind) return;
  if (editing) {
    // Start from the cats the hand shows, which may be fewer than asked for once the bed filled up.
    const cats = B.handsFor(editing.board, editing.cats)[2 * index + 1];
    editing.cats[index] = cats + (kind === "little" ? 1 : -1);
    return render(minnie);
  }
  // Only the player whose turn it is can pick up a piece, not while MinnieMax plays its own,
  // and not once the game is over.
  const { state, player } = minnie.getState();
  if (index !== player - 1 || minnie.isAiTurn() || minnie.isDrawByRepetition() || B.isOver(state)) return;
  selectedPiece = (index ? "t" : "o")[kind === "big" ? "toUpperCase" : "toLowerCase"]();
  selectedAt = [...hands[index].children].indexOf(piece);
  render(minnie);
}

/** Tap a square: change it while editing, or put the picked-up piece there. */
function tapSquare(minnie, r, c) {
  if (editing) {
    editing.board[r][c] = B.nextPiece(editing.board, r, c);
    return render(minnie);
  }
  const { state, player } = minnie.getState();
  if (!selectedPiece || state.board[r][c] !== "e" || minnie.isAiTurn()) return;
  if (B.isOver(state) || minnie.isDrawByRepetition()) return;
  const next = B.getNextState(state, player, [r, c, selectedPiece]);
  minnie.pushState(next.state, next.player); // redraws through onChange
}

const catsOf = (state) => [state.pieces[1], state.pieces[3]];

/** Hand the turn to the other player without moving anything. */
function switchTurn(minnie) {
  if (minnie.isAiTurn() && !editing) return;
  if (editing) {
    editing.player = B.other(editing.player);
    return render(minnie);
  }
  const { state, player } = minnie.getState();
  const to = B.other(player);
  minnie.replaceState(B.stateFor(state.board, catsOf(state), to), to);
}

function startEditing(minnie) {
  if (minnie.isAiTurn()) return;
  const { state, player } = minnie.getState();
  selectedPiece = false;
  editing = { board: state.board.map((row) => row.slice()), cats: catsOf(state), player, top: minnie.getState(), length: minnie.history.length };
  think(minnie);
}

/** Keep the edited board as a new step, so Undo brings back the old one. */
function stopEditing(minnie) {
  const { board, cats, player } = editing;
  const { state, player: was } = minnie.getState();
  editing = null;
  const next = B.stateFor(board, cats, player);
  if (JSON.stringify(next) !== JSON.stringify(state)) minnie.pushState(next, player);
  else if (player !== was) minnie.replaceState(next, player);
  else think(minnie); // nothing changed: just show the advice again
}

new MinnieMax({
  el: document.querySelector(".minniemax"),
  localStorageKey: STORAGE_KEY,
  isValidState: ({ state }) => B.isValid(state), // a save from an older or broken copy: keep the steps that make sense
  getStateKey: ({ state, player }) => state.board.flat().join("") + state.pieces.join() + player,
  initialState: B.initialState(),
  getMoves: ({ state, player }) => B.getMoves(state, player),
  getNextState: ({ state, player, move }) => B.getNextState(state, player, move),
  getStateScore: ({ state, player, movesRemaining }) => B.getStateScore(state, player, movesRemaining),
  isGameOver: ({ state }) => B.isOver(state),
  onChange: ({ minnie }) => {
    // Undo and New Game drop an unfinished edit; changing how hard to think keeps it.
    if (editing && (minnie.history.length !== editing.length || minnie.getState() !== editing.top)) editing = null;
    selectedPiece = false; // the hand is redrawn, so a picked-up piece goes back
    think(minnie);
  },
  onReady: ({ minnie }) => {
    rows.forEach((row, r) => [...row.children].forEach((square, c) => square.addEventListener("click", () => tapSquare(minnie, r, c))));
    hands.forEach((hand, index) => [...hand.children].forEach((piece) => piece.addEventListener("click", () => pickPiece(minnie, index, piece))));
    turnEl.addEventListener("click", () => switchTurn(minnie));
    editEl.addEventListener("click", () => (editing ? stopEditing(minnie) : startEditing(minnie)));
    clearEl.addEventListener("click", () => {
      if (!editing) return;
      editing.board = B.initialState().board;
      editing.cats = [0, 0];
      render(minnie);
    });
    window.BoopApp = {
      minnie, switchTurn,
      get scores() { return scores; },
      get editing() { return !!editing; },
    };
  },
});
