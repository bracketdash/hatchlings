const S = window.Squadro;
const STORAGE_KEY = "squadrohelper";
const DOTS = { 1: "hl-dot--lime", 2: "hl-dot--orange" };
const MARK_NAME = { v: "Orange piece going down", "^": "Orange piece coming back up", ">": "Lime piece going right", "<": "Lime piece coming back left" };
const MARK_CLASSES = { v: ["orange", "down"], "^": ["orange", "up"], ">": ["lime", "rightward"], "<": ["lime", "leftward"] };

const container = document.querySelector(".container");
const statusEl = document.getElementById("status");
const hintEl = document.getElementById("hint");
const turnEl = document.getElementById("switch-turn");
const editEl = document.getElementById("edit");
const clearEl = document.getElementById("clear");
const boardEl = document.querySelector(".board");
const cells = Array.from(document.querySelectorAll(".board .row"), (row) => Array.from(row.children));

let scores = null;  // MinnieMax's scored moves for the board shown, once they're in
let editing = null; // { places, player, picked, top, length } while the board is being edited

/* ---------- the position ---------- */

/** What the board shows: the game, or the board being edited. */
const shown = (minnie) => (editing ? { state: S.boardOf(editing.places), player: editing.player } : minnie.getState());

/* ---------- drawing ---------- */

function render(minnie) {
  const { state, player } = shown(minnie);
  const drawn = !editing && minnie.isDrawByRepetition(); // the same position came up a third time
  const over = S.isGameOver({ state }) || drawn;
  const aiTurn = !editing && minnie.isAiTurn(); // MinnieMax is choosing its own move
  const best = !editing && !over && scores && scores.length ? scores[0].move : null;
  // Editing: the picked piece, and the squares of its lane it could go to.
  const picked = editing && editing.picked;
  const pickedAt = picked ? S.cellOf(picked.player, picked.k, editing.places[picked.player][picked.k]) : null;
  const lane = new Set(picked ? S.laneOf(picked.player, picked.k).map(([r, c]) => r + "," + c) : []);

  cells.forEach((row, r) => row.forEach((el, c) => {
    if (el.tagName !== "BUTTON") return; // a corner, where nothing goes
    const mark = state[r][c];
    el.classList.remove("orange", "lime", "up", "down", "leftward", "rightward");
    if (MARK_CLASSES[mark]) el.classList.add(...MARK_CLASSES[mark]);
    const isPicked = !!pickedAt && pickedAt[0] === r && pickedAt[1] === c;
    el.classList.toggle("suggested", !!best && best.ri === r && best.ci === c);
    el.classList.toggle("is-picked", isPicked);
    el.classList.toggle("target", lane.has(r + "," + c) && !isPicked && !MARK_CLASSES[mark]);
    let label = `${MARK_NAME[mark] || "Empty"}, row ${r + 1}, column ${c + 1}`;
    if (isPicked) label += ", picked: tap to turn it around";
    else if (editing && lane.has(r + "," + c) && !MARK_CLASSES[mark]) label += ", move it here";
    el.setAttribute("aria-label", label);
  }));

  container.classList.toggle("ai-turn", aiTurn);
  boardEl.classList.toggle("editing", !!editing);

  statusEl.classList.toggle("is-over", over);
  if (drawn) statusEl.textContent = "A draw: the same position came up three times.";
  else if (over) statusEl.textContent = `${S.NAMES[S.winnerOf(state)]} wins!`;
  else statusEl.innerHTML = `<span class="hl-dot ${DOTS[player]}"></span>${S.NAMES[player]} to move`;

  hintEl.textContent = hintText(minnie, player, over, aiTurn);
  turnEl.textContent = S.NAMES[3 - player] + "'s turn instead";
  turnEl.disabled = aiTurn;
  editEl.textContent = editing ? "Done" : "Edit board";
  editEl.disabled = aiTurn;
  editEl.classList.toggle("hl-btn--primary", !!editing);
  clearEl.hidden = !editing;
}

function hintText(minnie, player, over, aiTurn) {
  if (editing) {
    return editing.picked
      ? "Tap a square on its lane to move it there, or the piece again to turn it around. Tap Done when the board matches yours."
      : "Tap a piece, then a square on its lane to move it there. Tap Done when the board matches yours.";
  }
  if (over) return "Undo a move, edit the board or start a new game.";
  if (aiTurn) return `MinnieMax is choosing ${S.NAMES[player]}'s move…`;
  if (!minnie.shouldShowBestMove()) return "Your move: tap one of your pieces to move it.";
  if (!scores) return "Thinking…";
  if (!scores.length) return "";
  const { score, depth } = scores[0];
  if (score >= S.WIN) return `${S.NAMES[player]} can force a win: move the highlighted piece.`;
  if (score <= -S.WIN) return `${S.NAMES[3 - player]} can force a win from here. The highlighted piece holds out longest.`;
  return `Best move, looking ${depth} moves ahead: the highlighted piece.`;
}

/* ---------- thinking ---------- */

function think(minnie) {
  scores = null;
  render(minnie);
  if (editing || !minnie.shouldShowBestMove() || minnie.isDrawByRepetition()) return; // "Highlight best move" is off, or MinnieMax is to move
  minnie.getScoredMoves().then((scored) => {
    // null: the board changed while it was waiting to think. []: the game is over.
    if (!scored || editing || !minnie.shouldShowBestMove()) return;
    scores = scored;
    render(minnie);
  });
}

/* ---------- moves and tools ---------- */

/** A tap while playing: move that piece, if it's one of the pieces of the player to move. */
function tap(minnie, ri, ci) {
  const { state, player } = minnie.getState();
  if (S.isGameOver({ state }) || minnie.isDrawByRepetition() || minnie.isAiTurn()) return;
  if (!S.getMoves({ state, player }).some((m) => m.ri === ri && m.ci === ci)) return; // not a piece of theirs, or one already home
  const next = S.getNextState({ state, player, move: { ri, ci } });
  minnie.pushState(next.state, next.player); // onChange thinks about the new board
}

/** A tap while editing: pick a piece, then put it on a square of its lane. */
function editTap(minnie, r, c) {
  const { picked, places } = editing;
  if (picked) {
    const next = S.placePiece(places, picked.player, picked.k, r, c);
    if (next) {
      editing.places = next;
      return render(minnie);
    }
  }
  editing.picked = S.pieceAt(places, r, c);
  render(minnie);
}

/** Hand the turn to the other player without moving anything. */
function switchTurn(minnie) {
  if (editing) {
    editing.player = 3 - editing.player;
    return render(minnie);
  }
  const { state, player } = minnie.getState();
  minnie.replaceState(state, 3 - player);
}

function startEditing(minnie) {
  const { state, player } = minnie.getState();
  editing = { places: S.placesOf(state) || S.startPlaces(), player, picked: null, top: minnie.getState(), length: minnie.history.length };
  think(minnie);
}

/** Keep the edited board as a new step, so Undo brings back the old one. */
function stopEditing(minnie) {
  const { places, player } = editing;
  const { state, player: was } = minnie.getState();
  editing = null;
  const next = S.boardOf(places);
  if (next.flat().join("") !== state.flat().join("")) minnie.pushState(next, player);
  else if (player !== was) minnie.replaceState(state, player);
  else think(minnie); // nothing changed: just show the advice again
}

new MinnieMax({
  el: document.querySelector(".minniemax"),
  localStorageKey: STORAGE_KEY,
  ...S.config, // the rules, and isValidState: a save from an older or broken copy keeps only the steps that make sense
  onChange: ({ minnie }) => {
    // Undo and New Game drop an unfinished edit; a new choice in the control bar keeps it.
    if (editing && (minnie.history.length !== editing.length || minnie.getState() !== editing.top)) editing = null;
    think(minnie);
  },
  onReady: ({ minnie }) => {
    boardEl.addEventListener("click", (e) => {
      const el = e.target.closest(".row > button");
      if (!el) return;
      const r = cells.findIndex((row) => row.includes(el));
      const c = cells[r].indexOf(el);
      if (editing) editTap(minnie, r, c);
      else tap(minnie, r, c);
    });
    turnEl.addEventListener("click", () => switchTurn(minnie));
    editEl.addEventListener("click", () => (editing ? stopEditing(minnie) : startEditing(minnie)));
    clearEl.addEventListener("click", () => {
      if (!editing) return;
      editing.places = S.startPlaces();
      editing.picked = null;
      render(minnie);
    });
    window.SquadroApp = {
      minnie, tap,
      get scores() { return scores; },
      get editing() { return !!editing; },
    };
  },
});
