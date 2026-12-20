const M = window.Mancala;
const STORAGE_KEY = "mancalahelper";

const containerEl = document.querySelector(".container");
const statusEl = document.getElementById("status");
const hintEl = document.getElementById("hint");
const turnEl = document.getElementById("switch-turn");
const editEl = document.getElementById("edit");
const clearEl = document.getElementById("clear");
const stonesEl = document.getElementById("stones");
const stonesLabel = document.getElementById("stones-label");
const stonesOut = document.getElementById("stones-count");
const fewerEl = document.getElementById("fewer");
const moreEl = document.getElementById("more");
const rows = [...document.querySelectorAll(".board .row")];
const stores = [...document.querySelectorAll(".board .big-pocket")];

let scores = null;  // MinnieMax's scored moves for the board shown, once they're in
let editing = null; // { state, at, player, top, length } while the board is being edited; `at` is the picked pit

/* ---------- the position ---------- */

/** What the board shows: the game, or the board being edited. */
const shown = (minnie) => (editing ? { state: editing.state, player: editing.player } : minnie.getState());

/** A pit's or store's name: [row, column], or ["big", 0 | 1] for a store. */
const nameOf = ([r, c]) => (r === "big" ? `${c ? "Bottom" : "Top"} store` : `${r ? "Bottom" : "Top"} pit ${c + 1}`);
const stonesIn = (state, [r, c]) => (r === "big" ? state.bigPockets[c] : state.smolPockets[r][c]);
const plural = (n) => `${n} ${n === 1 ? "stone" : "stones"}`;
const same = (a, b) => !!a && !!b && a[0] === b[0] && a[1] === b[1];

/* ---------- drawing ---------- */

function render(minnie) {
  const { state, player } = shown(minnie);
  const over = !editing && M.isOver(state);
  const aiTurn = !editing && minnie.isAiTurn(); // MinnieMax is choosing its own move
  const best = !editing && !over && scores && scores.length ? scores[0].move : null;

  containerEl.classList.toggle("one", player === 1);
  containerEl.classList.toggle("two", player === 2);
  containerEl.classList.toggle("ai-turn", aiTurn);
  containerEl.classList.toggle("editing", !!editing);

  stores.forEach((el, c) => {
    const n = state.bigPockets[c];
    el.textContent = n;
    el.disabled = !editing; // a store is only tapped to set it by hand
    el.classList.toggle("picked", !!editing && same(editing.at, ["big", c]));
    el.setAttribute("aria-label", `${nameOf(["big", c])}: ${plural(n)}` + (editing ? ", tap to set" : ""));
  });
  state.smolPockets.forEach((row, r) => row.forEach((n, c) => {
    const pit = rows[r].children[c];
    pit.textContent = n;
    pit.classList.toggle("empty", n === 0); // an empty pit can't be played
    pit.classList.toggle("suggested", same(best, [r, c]));
    pit.classList.toggle("picked", !!editing && same(editing.at, [r, c]));
    pit.setAttribute("aria-label", `${nameOf([r, c])}: ${plural(n)}` + (editing ? ", tap to set" : ""));
  }));

  stonesEl.hidden = !editing;
  if (editing) {
    const n = stonesIn(state, editing.at);
    stonesLabel.textContent = nameOf(editing.at);
    stonesOut.textContent = n;
    fewerEl.disabled = n === 0;
    moreEl.disabled = n >= M.most(state, editing.at);
  }

  statusEl.classList.toggle("is-over", over);
  if (over) {
    // The end: every stone is in a store, so say who won.
    const [top, bottom] = state.bigPockets;
    statusEl.textContent =
      bottom === top ? `It's a draw, ${bottom} each.`
        : bottom > top ? `Bottom player wins, ${bottom} to ${top}!`
          : `Top player wins, ${top} to ${bottom}!`;
  } else {
    statusEl.textContent = `${M.NAMES[player]} player to move`;
  }
  hintEl.textContent = hintText(minnie, state, player, over, aiTurn);
  turnEl.textContent = M.NAMES[M.other(player)] + "'s turn instead";
  turnEl.disabled = aiTurn;
  editEl.textContent = editing ? "Done" : "Edit board";
  editEl.disabled = aiTurn;
  editEl.classList.toggle("hl-btn--primary", !!editing);
  clearEl.hidden = !editing;
}

/** What else the best move does: another turn, or a capture. */
function moveNote(state, player, move) {
  const next = M.getNextState(state, player, move);
  if (M.isOver(next.state)) return "";
  if (next.player === player) return " It ends in your store, so you go again.";
  const myRow = M.rowOf(player);
  const [r, c] = M.landing(state, move, myRow);
  // A stone landing on your side always stays there, unless it captured the pit across.
  if (r === myRow && next.state.smolPockets[r][c] === 0) return " It lands in an empty pit of yours and takes the stones across.";
  return "";
}

function hintText(minnie, state, player, over, aiTurn) {
  if (editing) return "Tap a pit or store, then set its stones with − and +. Tap Done when the board matches yours.";
  if (over) return "Undo a move, edit the board or start a new game.";
  if (aiTurn) return `MinnieMax is choosing the ${M.NAMES[player].toLowerCase()} player's move…`;
  if (!minnie.shouldShowBestMove()) return "Your move: tap one of your pits to sow its stones.";
  if (!scores) return "Thinking…";
  if (!scores.length) return "";
  const { move, depth } = scores[0];
  return `Best move, looking ${depth} moves ahead: the highlighted pit.` + moveNote(state, player, move);
}

/* ---------- thinking ---------- */

function think(minnie) {
  scores = null;
  render(minnie);
  if (editing || !minnie.shouldShowBestMove()) return; // "Highlight best move" is off, or MinnieMax is to move
  if (M.isOver(minnie.getState().state)) return;
  minnie.getScoredMoves().then((scored) => {
    // null: the board changed while it was waiting to think. []: the game is over.
    if (!scored || editing || !minnie.shouldShowBestMove()) return;
    scores = scored;
    render(minnie);
  });
}

/* ---------- moves and tools ---------- */

function sow(minnie, r, c) {
  const { state, player } = minnie.getState();
  if (minnie.isAiTurn() || M.isOver(state)) return; // MinnieMax is playing this turn itself
  if (r !== M.rowOf(player) || state.smolPockets[r][c] === 0) return;
  const next = M.getNextState(state, player, [r, c]);
  minnie.pushState(next.state, next.player); // redraws through onChange
}

/** Tap a pit: pick it to set while editing, or sow from it. */
function tapPit(minnie, at) {
  if (editing) {
    editing.at = at;
    return render(minnie);
  }
  if (at[0] !== "big") sow(minnie, at[0], at[1]);
}

/** − and + while editing: one stone fewer or more in the picked pit or store. */
function step(minnie, by) {
  if (!editing) return;
  const { state, at } = editing;
  const n = Math.max(0, Math.min(stonesIn(state, at) + by, M.most(state, at)));
  if (at[0] === "big") state.bigPockets[at[1]] = n;
  else state.smolPockets[at[0]][at[1]] = n;
  render(minnie);
}

const copyState = (state) => ({ bigPockets: state.bigPockets.slice(), smolPockets: state.smolPockets.map((row) => row.slice()) });

/** Hand the turn to the other player without moving anything. */
function switchTurn(minnie) {
  if (editing) {
    editing.player = M.other(editing.player);
    return render(minnie);
  }
  if (minnie.isAiTurn()) return;
  const { state, player } = minnie.getState();
  minnie.replaceState(state, M.other(player));
}

function startEditing(minnie) {
  if (minnie.isAiTurn()) return;
  const { state, player } = minnie.getState();
  editing = { state: copyState(state), at: [M.rowOf(player), 0], player, top: minnie.getState(), length: minnie.history.length };
  think(minnie);
}

/** Keep the edited board as a new step, so Undo brings back the old one. */
function stopEditing(minnie) {
  const { player } = editing;
  const { state, player: was } = minnie.getState();
  const next = M.stateFor(editing.state);
  editing = null;
  if (JSON.stringify(next) !== JSON.stringify(state)) minnie.pushState(next, player);
  else if (player !== was) minnie.replaceState(state, player);
  else think(minnie); // nothing changed: just show the advice again
}

new MinnieMax({
  el: document.querySelector(".minniemax"),
  localStorageKey: STORAGE_KEY,
  isValidState: ({ state }) => M.isValid(state), // a save from an older or broken copy: keep the steps that make sense
  getStateKey: ({ state, player }) => state.bigPockets.join() + "|" + state.smolPockets.join("|") + "|" + player,
  initialState: M.initialState(),
  getMoves: ({ state, player }) => M.getMoves(state, player),
  getNextState: ({ state, player, move }) => M.getNextState(state, player, move),
  getStateScore: ({ state, player }) => M.getStateScore(state, player),
  isGameOver: ({ state }) => M.isOver(state),
  onChange: ({ minnie }) => {
    // Undo and New Game drop an unfinished edit; changing how hard to think keeps it.
    if (editing && (minnie.history.length !== editing.length || minnie.getState() !== editing.top)) editing = null;
    think(minnie);
  },
  onReady: ({ minnie }) => {
    rows.forEach((row, r) => [...row.children].forEach((pit, c) => pit.addEventListener("click", () => tapPit(minnie, [r, c]))));
    stores.forEach((store, c) => store.addEventListener("click", () => tapPit(minnie, ["big", c])));
    fewerEl.addEventListener("click", () => step(minnie, -1));
    moreEl.addEventListener("click", () => step(minnie, 1));
    turnEl.addEventListener("click", () => switchTurn(minnie));
    editEl.addEventListener("click", () => (editing ? stopEditing(minnie) : startEditing(minnie)));
    clearEl.addEventListener("click", () => {
      if (!editing) return;
      editing.state = { bigPockets: [0, 0], smolPockets: [Array(M.PITS).fill(0), Array(M.PITS).fill(0)] };
      render(minnie);
    });
    window.MancalaApp = {
      minnie, switchTurn,
      get scores() { return scores; },
      get editing() { return !!editing; },
    };
  },
});
