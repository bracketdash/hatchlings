const G = window.Gomoku;
const STORAGE_KEY = "gomokuhelper";
const NEXT_STONE = { ".": "x", x: "o", o: "." };
const COLOR_CLASS = { x: "black", o: "hl-dot--light" }; // the plain .hl-dot is already the dark piece color
const STARS = new Set([[3, 3], [3, 11], [7, 7], [11, 3], [11, 11]].map(([r, c]) => r * G.N + c));

const boardEl = document.getElementById("board");
const statusEl = document.getElementById("status");
const hintEl = document.getElementById("hint");
const exactEl = document.getElementById("exact");
const turnEl = document.getElementById("switch-turn");
const editEl = document.getElementById("edit");
const clearEl = document.getElementById("clear");

let scores = null;   // the moves it looked at, with their scores, best first
let editing = null;  // { b, player, top, length } while the board is being edited
let cells = [];

/* ---------- the position ---------- */

const current = (minnie) => {
  const { state, player } = minnie.getState();
  return { state: G.normalize(state), player: player === 2 ? 2 : 1 };
};

const shown = (minnie) => {
  if (!editing) return current(minnie);
  const { state } = current(minnie);
  return { state: G.stateFor(editing.b, state.exact), player: editing.player };
};

/** New Game starts the rule being played, kept in step with the board shown. */
function matchVariant(minnie) {
  const { state } = current(minnie);
  if (minnie.initialState.exact !== state.exact) minnie.initialState = G.initialState(state.exact);
}

/* ---------- drawing ---------- */

/** 15 × 15 points: each a button with its bit of the lines drawn behind it. */
function buildBoard() {
  cells = Array.from({ length: G.SIZE }, (_, i) => {
    const r = Math.floor(i / G.N), c = i % G.N;
    const el = document.createElement("button");
    el.type = "button";
    el.className = "hl-plain point";
    if (r === 0) el.classList.add("top");
    if (r === G.N - 1) el.classList.add("bottom");
    if (c === 0) el.classList.add("left");
    if (c === G.N - 1) el.classList.add("right");
    if (STARS.has(i)) el.classList.add("star");
    el.dataset.i = i;
    el.setAttribute("role", "gridcell");
    el.innerHTML = '<span class="hl-dot"></span>';
    boardEl.appendChild(el);
    return el;
  });
}

function verdict(entry) {
  const kind = G.outcome(entry.score);
  const plies = kind === "even" ? 0 : entry.depth - (Math.abs(entry.score) - G.WIN);
  return { kind, plies };
}

function render(minnie) {
  const { state, player } = shown(minnie);
  const s = G.symbolOf(player);
  const over = G.isOver(state);
  const line = new Set(G.winningLine(state));
  const aiTurn = !editing && minnie.isAiTurn();
  const live = !editing && !over && scores && scores.length;
  const best = live ? scores[0].move : -1;

  cells.forEach((el, i) => {
    const stone = state.b[i];
    const playable = !editing && !over && !aiTurn && stone === ".";
    const dot = el.firstChild;
    dot.className = "hl-dot" + (stone !== "." ? " " + COLOR_CLASS[stone] : i === best ? " hl-dot--ghost is-suggested " + COLOR_CLASS[s] : "");
    dot.classList.toggle("is-won", line.has(i));
    el.classList.toggle("empty", stone === ".");
    el.classList.toggle("last", !editing && i === state.m && stone !== ".");
    el.classList.toggle("dim", over && !!state.w && stone !== "." && !line.has(i));
    el.disabled = !playable && !editing;
    const r = Math.floor(i / G.N) + 1, c = "ABCDEFGHJKLMNOP"[i % G.N];
    let label = `${c}${G.N + 1 - r}: ` + (stone === "." ? "empty" : G.NAMES[stone]);
    if (editing) label += ", tap to change";
    else if (i === best) label += ", best move";
    else if (i === state.m && stone !== ".") label += ", last move";
    el.setAttribute("aria-label", label);
  });

  boardEl.classList.toggle("over", over);
  boardEl.classList.toggle("editing", !!editing);

  statusEl.classList.toggle("is-over", over);
  if (state.w) statusEl.textContent = `${G.NAMES[state.w]} wins!`;
  else if (over) statusEl.textContent = "It's a draw.";
  else statusEl.innerHTML = `<span class="hl-dot ${COLOR_CLASS[s]}"></span>${G.NAMES[s]} to move`;

  hintEl.textContent = hintText(player, over, !minnie.shouldShowBestMove(), aiTurn);
  exactEl.checked = state.exact;
  turnEl.textContent = G.NAMES[G.symbolOf(G.other(player))] + "'s turn instead";
  turnEl.disabled = aiTurn;
  editEl.textContent = editing ? "Done" : "Edit board";
  editEl.disabled = aiTurn;
  editEl.classList.toggle("hl-btn--primary", !!editing);
  clearEl.hidden = !editing;
}

function hintText(player, over, playing, aiTurn) {
  if (editing) return "Tap a point to change it: black, white, empty. Tap Done when the board matches yours.";
  if (over) return "Undo a move, edit the board or start a new game below.";
  if (aiTurn) return `MinnieMax is choosing ${G.NAMES[G.symbolOf(player)]}'s move…`;
  if (playing) return "Your move: tap a point to place a stone.";
  if (!scores) return "Thinking…";
  if (!scores.length) return "";
  const me = G.NAMES[G.symbolOf(player)];
  const them = G.NAMES[G.symbolOf(G.other(player))];
  const { kind, plies } = verdict(scores[0]);
  const mine = Math.ceil(plies / 2);
  if (kind === "win") return mine === 1 ? `${me} wins with the ringed point.` : `Best move: the ringed point. ${me} can force a win in ${mine} moves.`;
  if (kind === "lose") return `${them} can force a win from here. The ringed point holds out longest.`;
  return `Best move, looking ${scores[0].depth} moves ahead: the ringed point.`;
}

/* ---------- thinking ---------- */

function think(minnie) {
  scores = null;
  render(minnie);
  if (editing || !minnie.shouldShowBestMove()) return;
  const { state, player } = current(minnie);
  if (G.isOver(state)) return;
  minnie.getScoredMoves(state, player).then((scored) => {
    if (!scored || editing || !minnie.shouldShowBestMove()) return;
    scores = scored;
    render(minnie);
  });
}

/* ---------- moves and tools ---------- */

function play(minnie, i) {
  if (editing || minnie.isAiTurn()) return;
  const { state, player } = current(minnie);
  if (G.isOver(state) || state.b[i] !== ".") return;
  const next = G.getNextState(state, player, i);
  minnie.pushState(next.state, next.player);
}

/** A new game with the other rule, kept as a step so Undo brings the old game back. */
function setRule(minnie, exact) {
  const { state } = current(minnie);
  if (state.exact === exact) return;
  editing = null;
  minnie.pushState(G.initialState(exact), 1);
}

function switchTurn(minnie) {
  if (editing) {
    editing.player = G.other(editing.player);
    return render(minnie);
  }
  const { state, player } = current(minnie);
  minnie.replaceState(state, G.other(player));
}

function startEditing(minnie) {
  const { state, player } = current(minnie);
  editing = { b: state.b, player, top: minnie.getState(), length: minnie.history.length };
  think(minnie);
}

function stopEditing(minnie) {
  const { b, player } = editing;
  const { state, player: was } = current(minnie);
  editing = null;
  if (b !== state.b) minnie.pushState(G.stateFor(b, state.exact), player);
  else if (player !== was) minnie.replaceState(state, player);
  else think(minnie);
}

/** Arrow keys move between points, skipping taken ones. */
function moveFocus(e) {
  const i = cells.indexOf(e.target);
  if (i < 0) return;
  const to = HLGrid.arrow(i, e.key, G.N, G.N, { skip: (j) => cells[j].disabled });
  if (to < 0) return;
  e.preventDefault();
  if (to !== i) cells[to].focus();
}

buildBoard();

new MinnieMax({
  el: document.querySelector(".minniemax"),
  localStorageKey: STORAGE_KEY,
  initialState: G.initialState(),
  getMoves: ({ state, player }) => G.getMoves(state, player),
  getNextState: ({ state, player, move }) => G.getNextState(state, player, move),
  getStateScore: ({ state, player, movesRemaining }) => G.getStateScore(state, player, movesRemaining),
  isGameOver: ({ state }) => G.isOver(state),
  getStateKey: ({ state, player }) => state.b + player,
  isValidState: ({ state }) => {
    const ok = G.normalize(state);
    return !!state && ok.b === state.b && ok.w === state.w && ok.exact === state.exact;
  },
  onChange: ({ minnie }) => {
    if (editing && (minnie.history.length !== editing.length || minnie.getState() !== editing.top)) editing = null;
    matchVariant(minnie);
    think(minnie);
  },
  onReady: ({ minnie }) => {
    boardEl.addEventListener("click", (e) => {
      const pt = e.target.closest(".point");
      if (!pt) return;
      const i = Number(pt.dataset.i);
      if (editing) {
        editing.b = editing.b.slice(0, i) + NEXT_STONE[editing.b[i]] + editing.b.slice(i + 1);
        return render(minnie);
      }
      play(minnie, i);
    });
    boardEl.addEventListener("keydown", moveFocus);
    exactEl.addEventListener("change", () => setRule(minnie, exactEl.checked));
    turnEl.addEventListener("click", () => switchTurn(minnie));
    editEl.addEventListener("click", () => (editing ? stopEditing(minnie) : startEditing(minnie)));
    clearEl.addEventListener("click", () => {
      if (!editing) return;
      editing.b = ".".repeat(G.SIZE);
      render(minnie);
    });
    window.GomokuApp = {
      minnie, play, switchTurn, setRule,
      get scores() { return scores; },
      get editing() { return !!editing; },
    };
  },
});
