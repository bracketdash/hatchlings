const T = window.TicTacToe;
const STORAGE_KEY = "tictactoehelper";
const SHOW_ALL_KEY = "tictactoehelper-show-all";
const NAMES = { x: "X", o: "O" };
const NEXT_CELL = { ".": "x", x: "o", o: "." };
const DEPTH = { 3: 9, 4: 6 }; // 3 × 3 to the end of the game; 4 × 4 as far as stays quick
const COUNT = { 3: "three", 4: "four" };

const boardEl = document.getElementById("board");
const statusEl = document.getElementById("status");
const hintEl = document.getElementById("hint");
const sizesEl = document.getElementById("sizes");
const misereEl = document.getElementById("misere");
const showAllEl = document.getElementById("show-all");
const turnEl = document.getElementById("switch-turn");
const editEl = document.getElementById("edit");
const clearEl = document.getElementById("clear");

let scores = null;     // every move with its score, best first, for the position shown
let searchedTo = 0;    // how many moves ahead those scores looked
let thinkingToken = 0;
let editing = null;    // { b, player, top, length } while the board is being edited
let cells = [];

try { showAllEl.checked = localStorage.getItem(SHOW_ALL_KEY) === "1"; } catch (e) { /* private mode */ }

/* ---------- the position ---------- */

const current = (minnie) => {
  const { state, player } = minnie.getState();
  return { state: T.normalize(state), player: player === 2 ? 2 : 1 };
};

/** What the board shows: the game, or the board being edited. */
const shown = (minnie) => {
  if (!editing) return current(minnie);
  const { state } = current(minnie);
  return { state: T.stateFor(editing.b, state.size, state.misere), player: editing.player };
};

function save(minnie) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(minnie.history)); } catch (e) { /* private mode */ }
}

/** Set how far MinnieMax looks, and show it in its control bar. */
function setMovesAhead(minnie, n) {
  minnie.movesAhead = n;
  const value = minnie.el.shadowRoot && minnie.el.shadowRoot.querySelector(".value");
  if (value) value.textContent = n;
}

/* ---------- drawing ---------- */

function buildBoard(size) {
  if (cells.length === size * size) return;
  boardEl.innerHTML = "";
  boardEl.style.setProperty("--size", size);
  boardEl.classList.toggle("four", size === 4);
  cells = Array.from({ length: size * size }, (_, i) => {
    const el = document.createElement("button");
    el.type = "button";
    el.className = "cell";
    el.dataset.i = i;
    el.setAttribute("role", "gridcell");
    el.innerHTML = '<span class="outcome"></span>';
    boardEl.appendChild(el);
    return el;
  });
}

/** What a move's score means for the player making it, and how soon. */
function verdict(entry, state) {
  const exact = searchedTo >= T.empties(state.b);
  const kind = T.outcome(entry.score, exact);
  // A win scores WIN plus the moves left unused, so the moves it took are what's left of the depth.
  const plies = kind === "win" || kind === "lose" ? searchedTo - (Math.abs(entry.score) - T.WIN) : 0;
  return { kind, plies };
}

const OUTCOME_LABEL = { win: "Win", draw: "Draw", lose: "Lose", even: "" };

function render(minnie) {
  const { state, player } = shown(minnie);
  buildBoard(state.size);
  const symbol = T.symbolOf(player);
  const over = T.isOver(state);
  const winCells = new Set(state.w ? [].concat(...T.linesOf(state.b, "x", state.size), ...T.linesOf(state.b, "o", state.size)) : []);
  const live = !editing && !over && scores;
  const byMove = new Map(live ? scores.map((s) => [s.move, s]) : []);
  const best = live && scores.length ? scores[0].move : null;

  cells.forEach((el, i) => {
    const cell = state.b[i];
    const playable = !editing && !over && cell === ".";
    el.className = "cell" + (cell !== "." ? " " + cell : "");
    el.classList.toggle("playable", playable);
    el.classList.toggle("editable", !!editing);
    el.classList.toggle("suggested", i === best);
    el.classList.toggle("won", winCells.has(i));
    el.disabled = !playable && !editing;
    const entry = byMove.get(i);
    const v = entry ? verdict(entry, state) : null;
    const showOutcome = showAllEl.checked && v && v.kind !== "even";
    el.dataset.outcome = showOutcome ? v.kind : "";
    el.firstChild.textContent = showOutcome ? OUTCOME_LABEL[v.kind] : "";
    const r = Math.floor(i / state.size) + 1, c = (i % state.size) + 1;
    const what = cell === "." ? "blank" : NAMES[cell];
    let label = `Row ${r}, column ${c}: ${what}`;
    if (editing) label += ", tap to change";
    else if (i === best) label += ", best move";
    if (showOutcome) label += ", " + OUTCOME_LABEL[v.kind].toLowerCase();
    el.setAttribute("aria-label", label);
  });

  boardEl.classList.toggle("over", over);
  boardEl.classList.toggle("editing", !!editing);

  statusEl.className = "status" + (over ? " done" : "");
  if (state.w) {
    const lineMaker = state.misere ? NAMES[state.w === "x" ? "o" : "x"] : NAMES[state.w];
    statusEl.textContent = state.misere
      ? `${lineMaker} made ${COUNT[state.size]} in a row, so ${NAMES[state.w]} wins.`
      : `${NAMES[state.w]} wins!`;
  } else if (over) {
    statusEl.textContent = "It's a draw.";
  } else {
    statusEl.innerHTML = `<span class="mark ${symbol}"></span>${NAMES[symbol]} to move`;
  }

  let hint = hintText(state, player, over);
  if (live && showAllEl.checked && scores.some((s) => verdict(s, state).kind === "even")) {
    hint += ` Unlabelled squares have no sure result within ${searchedTo} moves.`;
  }
  hintEl.textContent = hint;

  sizesEl.querySelectorAll("button").forEach((b) => b.setAttribute("aria-checked", String(Number(b.dataset.size) === state.size)));
  misereEl.checked = state.misere;
  misereEl.closest("label").firstChild.textContent = `Making ${COUNT[state.size]} in a row loses `;
  turnEl.textContent = NAMES[T.symbolOf(T.other(player))] + "'s turn instead";
  editEl.textContent = editing ? "Done" : "Edit board";
  editEl.classList.toggle("primary", !!editing);
  clearEl.hidden = !editing;
}

function hintText(state, player, over) {
  if (editing) return "Tap a square to change it: blank, X, O. Tap Done when the board matches yours.";
  if (over) return "Undo a move, edit the board or start a new game below.";
  if (!scores) return "Thinking…";
  if (!scores.length) return "";
  const me = NAMES[T.symbolOf(player)];
  const them = NAMES[T.symbolOf(T.other(player))];
  const { kind, plies } = verdict(scores[0], state);
  const mine = Math.ceil(plies / 2);
  const moves = (n) => (n === 1 ? "move" : `${n} moves`);
  if (kind === "win") return mine === 1 ? `${me} wins with the ringed square.` : `Best move: the ringed square. ${me} can force a win in ${moves(mine)}.`;
  if (kind === "draw") return "Best move: the ringed square. With best play from here, it's a draw.";
  if (kind === "lose") return `${them} can force a win from here. The ringed square holds out longest.`;
  return `Best move, looking ${searchedTo} moves ahead: the ringed square.`;
}

/* ---------- thinking ---------- */

function think(minnie) {
  const token = ++thinkingToken;
  scores = null;
  render(minnie);
  if (editing) return;
  const { state, player } = current(minnie);
  if (T.isOver(state)) return;
  const depth = minnie.movesAhead;
  minnie.getScoredMoves(state, player).then((scored) => {
    if (token !== thinkingToken) return; // the board changed while thinking
    scores = scored;
    searchedTo = depth;
    render(minnie);
  });
}

/* ---------- moves and tools ---------- */

function play(minnie, i) {
  if (editing) return;
  const { state, player } = current(minnie);
  if (T.isOver(state) || state.b[i] !== ".") return;
  const next = T.getNextState(state, player, i);
  minnie.pushState(next.state, next.player);
  think(minnie);
}

/** A new game with another size or rule, kept as a step so Undo brings the old game back. */
function setVariant(minnie, size, misere) {
  const { state } = current(minnie);
  if (state.size === size && state.misere === misere) return;
  editing = null;
  const fresh = T.initialState(size, misere);
  minnie.initialState = fresh;
  if (state.size !== size) setMovesAhead(minnie, DEPTH[size]);
  minnie.pushState(fresh, 1);
  think(minnie);
}

/** Hand the turn to the other player without moving anything. */
function switchTurn(minnie) {
  if (editing) {
    editing.player = T.other(editing.player);
    return render(minnie);
  }
  const top = minnie.getState();
  minnie.history[minnie.history.length - 1] = { state: T.normalize(top.state), player: top.player === 2 ? 1 : 2 };
  save(minnie);
  think(minnie);
}

function startEditing(minnie) {
  const { state, player } = current(minnie);
  editing = { b: state.b, player, top: minnie.getState(), length: minnie.history.length };
  think(minnie);
}

/** Keep the edited board as a new step, so Undo brings back the old one. */
function stopEditing(minnie) {
  const { b, player } = editing;
  const { state, player: was } = current(minnie);
  editing = null;
  if (b !== state.b) minnie.pushState(T.stateFor(b, state.size, state.misere), player);
  else if (player !== was) {
    minnie.history[minnie.history.length - 1] = { state, player };
    save(minnie);
  }
  think(minnie);
}

/** Arrow keys move between squares, skipping taken ones (they can't take focus). */
function moveFocus(e) {
  const i = cells.indexOf(e.target);
  const step = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key];
  if (i < 0 || !step) return;
  e.preventDefault();
  const n = Math.sqrt(cells.length);
  let r = Math.floor(i / n) + step[0], c = (i % n) + step[1];
  for (; r >= 0 && r < n && c >= 0 && c < n; r += step[0], c += step[1]) {
    if (!cells[r * n + c].disabled) return cells[r * n + c].focus();
  }
}

new MinnieMax({
  el: document.querySelector(".minniemax"),
  localStorageKey: STORAGE_KEY,
  mode: "minimax",
  initialMovesAhead: DEPTH[3],
  initialState: T.initialState(3),
  getMoves: ({ state }) => T.getMoves(T.normalize(state)),
  getNextState: ({ state, player, move }) => T.getNextState(state, player, move),
  getStateScore: ({ state, player, movesRemaining }) => T.getStateScore(state, player, movesRemaining),
  isGameOver: ({ state }) => T.isOver(state),
  getStateKey: ({ state, player }) => state.b + player,
  onChange: ({ minnie }) => {
    // Undo and New Game drop an unfinished edit; changing how far to think keeps it.
    if (editing && (minnie.history.length !== editing.length || minnie.getState() !== editing.top)) editing = null;
    think(minnie);
  },
  onReady: ({ minnie }) => {
    // A saved game from an older or broken copy: keep what makes sense, or start fresh.
    const saved = Array.isArray(minnie.history) ? minnie.history.filter((h) => h && typeof h === "object") : [];
    minnie.history = saved.length
      ? saved.map((h) => ({ state: T.normalize(h.state), player: h.player === 2 ? 2 : 1 }))
      : [{ state: T.initialState(3), player: 1 }];
    const { state } = current(minnie);
    minnie.initialState = T.initialState(state.size, state.misere);
    setMovesAhead(minnie, DEPTH[state.size]);

    boardEl.addEventListener("click", (e) => {
      const cell = e.target.closest(".cell");
      if (!cell) return;
      const i = Number(cell.dataset.i);
      if (editing) {
        editing.b = editing.b.slice(0, i) + NEXT_CELL[editing.b[i]] + editing.b.slice(i + 1);
        return render(minnie);
      }
      play(minnie, i);
    });
    boardEl.addEventListener("keydown", moveFocus);
    sizesEl.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (b) setVariant(minnie, Number(b.dataset.size), current(minnie).state.misere);
    });
    misereEl.addEventListener("change", () => setVariant(minnie, current(minnie).state.size, misereEl.checked));
    showAllEl.addEventListener("change", () => {
      try { localStorage.setItem(SHOW_ALL_KEY, showAllEl.checked ? "1" : "0"); } catch (e) { /* private mode */ }
      render(minnie);
    });
    turnEl.addEventListener("click", () => switchTurn(minnie));
    editEl.addEventListener("click", () => (editing ? stopEditing(minnie) : startEditing(minnie)));
    clearEl.addEventListener("click", () => {
      if (!editing) return;
      editing.b = ".".repeat(editing.b.length);
      render(minnie);
    });
    window.TicTacToeApp = {
      minnie, play, switchTurn, setVariant,
      get scores() { return scores; },
      get editing() { return !!editing; },
    };
    think(minnie);
  },
});
