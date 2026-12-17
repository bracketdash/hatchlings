const P = window.Pentago;
const STORAGE_KEY = "pentagohelper";
const MOVES_AHEAD = 2; // every move and every reply; 3 can take far longer mid-game
const TIME_LIMIT = 3000; // however far ahead it's asked to look, a suggestion within 3 seconds
const NEXT_MARBLE = { ".": "b", b: "w", w: "." };
const COLOR_CLASS = { b: "", w: "hl-dot--light" };
const WAY = { 1: "clockwise", "-1": "counterclockwise" };
// A curved arrow, clockwise; the counterclockwise one is its mirror image.
const TWIST_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12a7 7 0 1 1-2.05-4.95" /><path d="M19 4v4.5h-4.5" /></svg>';

const boardEl = document.getElementById("board");
const twistsEl = document.getElementById("twists");
const statusEl = document.getElementById("status");
const hintEl = document.getElementById("hint");
const turnEl = document.getElementById("switch-turn");
const editEl = document.getElementById("edit");
const clearEl = document.getElementById("clear");

let scores = null;    // every move with its score, best first, for the position shown
let editing = null;   // { b, player, top, length } while the board is being edited
let pending = -1;     // the square a marble has just gone on, waiting for its twist
let asked = 0;        // how far ahead the search was asked to look
let squares = [];
let blocks = [];
let twistButtons = [];

/* ---------- the position ---------- */

const current = (minnie) => {
  const { state, player } = minnie.getState();
  return { state: P.normalize(state), player: player === 2 ? 2 : 1 };
};

const shown = (minnie) => (editing ? { state: P.stateFor(editing.b), player: editing.player } : current(minnie));

/* ---------- drawing ---------- */

function build() {
  squares = new Array(P.SIZE);
  for (let q = 0; q < 4; q++) {
    const block = document.createElement("div");
    block.className = "block";
    block.dataset.q = q;
    for (let k = 0; k < 9; k++) {
      const i = ((q >= 2 ? 3 : 0) + Math.floor(k / 3)) * P.N + (q % 2 ? 3 : 0) + (k % 3);
      const el = document.createElement("button");
      el.type = "button";
      el.className = "hl-plain square";
      el.dataset.i = i;
      el.setAttribute("role", "gridcell");
      el.innerHTML = '<span class="hl-dot"></span>';
      block.appendChild(el);
      squares[i] = el;
    }
    boardEl.appendChild(block);
    blocks.push(block);
  }
  // The twist buttons, laid out like the blocks they turn.
  for (let q = 0; q < 4; q++) {
    const pair = document.createElement("div");
    pair.className = "twist-pair";
    for (const d of [-1, 1]) {
      const el = document.createElement("button");
      el.type = "button";
      el.className = "hl-btn--icon twist" + (d === -1 ? " ccw" : "");
      el.dataset.q = q;
      el.dataset.d = d;
      el.setAttribute("aria-label", `Twist the ${P.BLOCK_NAMES[q]} block ${WAY[d]}`);
      el.innerHTML = TWIST_ICON;
      pair.appendChild(el);
      twistButtons.push(el);
    }
    twistsEl.appendChild(pair);
  }
}

const twistText = (move) => `twist the ${P.BLOCK_NAMES[move.q]} block ${WAY[move.d]}`;

/** What the best move's score means for the player making it, and how soon. */
function verdict(entry) {
  const kind = P.outcome(entry.score);
  const plies = kind === "even" ? 0 : entry.depth - (Math.abs(entry.score) - P.WIN);
  return { kind, plies };
}

/**
 * The move to show: the best one, or once a marble is down, the best twist for it.
 * The scores list each board a move can lead to once, so a marble's twists are found by the
 * board they make: the same board may be listed under another square.
 */
function suggestion(minnie) {
  if (!scores || !scores.length) return null;
  if (pending < 0) return scores[0];
  const { state, player } = current(minnie);
  const byBoard = new Map(scores.map((entry) => [P.getNextState(state, player, entry.move).state.b, entry]));
  let best = null;
  for (let q = 0; q < 4; q++) {
    for (const d of [1, -1]) {
      const move = { i: pending, q, d };
      const entry = byBoard.get(P.getNextState(state, player, move).state.b);
      if (entry && (!best || entry.score > best.score)) best = { ...entry, move };
    }
  }
  return best;
}

function render(minnie) {
  const { state, player } = shown(minnie);
  const s = P.symbolOf(player);
  const over = P.isOver(state);
  const won = new Set(state.w && state.w !== "draw" ? [].concat(...P.fivesOf(state.b, state.w)) : []);
  const aiTurn = !editing && minnie.isAiTurn(); // MinnieMax is choosing its own move
  const best = !editing && !over ? suggestion(minnie) : null;
  const move = best && best.move;

  squares.forEach((el, i) => {
    const marble = i === pending ? s : state.b[i];
    const dot = el.firstChild;
    const ghost = !!move && pending < 0 && move.i === i;
    dot.className = "hl-dot" + (marble !== "." ? " " + COLOR_CLASS[marble] : ghost ? " hl-dot--ghost " + COLOR_CLASS[s] + " is-suggested" : "");
    dot.classList.toggle("is-won", won.has(i));
    dot.classList.toggle("empty", marble === "." && !ghost);
    el.classList.toggle("pending", i === pending);
    el.classList.toggle("dim", over && won.size > 0 && !won.has(i));
    const open = !over && state.b[i] === ".";
    el.disabled = !editing && (aiTurn || !(open || i === pending));
    const r = Math.floor(i / P.N) + 1, c = (i % P.N) + 1;
    let label = `Row ${r}, column ${c}: ` + (marble === "." ? "empty" : P.NAMES[marble]);
    if (editing) label += ", tap to change";
    else if (i === pending) label += ", tap to take it back";
    else if (ghost) label += ", best move";
    el.setAttribute("aria-label", label);
  });
  const twistBlock = move && move.q >= 0 && (pending < 0 || move.i === pending) ? move.q : -1;
  blocks.forEach((el, q) => el.classList.toggle("suggested", q === twistBlock));
  twistButtons.forEach((el) => {
    const q = Number(el.dataset.q), d = Number(el.dataset.d);
    el.disabled = !!editing || over || aiTurn || pending < 0;
    el.classList.toggle("is-suggested", !!move && move.q === q && move.d === d && (pending < 0 || move.i === pending));
  });
  twistsEl.classList.toggle("waiting", pending < 0);

  boardEl.classList.toggle("over", over);
  boardEl.classList.toggle("editing", !!editing);
  statusEl.classList.toggle("is-over", over);
  if (state.w === "draw") statusEl.textContent = "It's a draw.";
  else if (state.w) statusEl.textContent = `${P.NAMES[state.w]} wins!`;
  else statusEl.innerHTML = `<span class="hl-dot ${COLOR_CLASS[s]}"></span>${P.NAMES[s]} to move`;

  hintEl.textContent = hintText(player, over, best, minnie.aiPlayer !== 0, aiTurn);
  turnEl.textContent = P.NAMES[P.symbolOf(P.other(player))] + "'s turn instead";
  editEl.textContent = editing ? "Done" : "Edit board";
  editEl.disabled = aiTurn;
  editEl.classList.toggle("hl-btn--primary", !!editing);
  clearEl.hidden = !editing;
}

function hintText(player, over, best, playing, aiTurn) {
  if (editing) return "Tap a square to change it: empty, black, white. Tap Done when the board matches yours.";
  if (over) return "Undo a move, edit the board or start a new game below.";
  if (aiTurn) return `MinnieMax is choosing ${P.NAMES[P.symbolOf(player)]}'s move…`;
  if (playing) return pending >= 0 ? "Now twist a block with one of the arrows. Tap the marble again to take it back." : "Your move: tap a square for your marble.";
  if (!scores) return pending >= 0 ? "Now twist a block." : "Thinking…";
  if (!best) return "";
  const me = P.NAMES[P.symbolOf(player)];
  const them = P.NAMES[P.symbolOf(P.other(player))];
  const { kind, plies } = verdict(best);
  const mine = Math.ceil(plies / 2);
  const m = best.move;
  if (pending >= 0) {
    const tail = " Tap the marble again to take it back.";
    if (kind === "win") return `Now ${twistText(m)} (ringed): ${me} can force a win.` + tail;
    if (kind === "lose") return `Now twist a block. ${them} can force a win after any twist here; the ringed one holds out longest.` + tail;
    return `Now twist a block. The best twist for this marble: ${twistText(m)} (ringed).` + tail;
  }
  if (m.q === -1) return `${me} wins by putting a marble on the ringed square.`;
  if (kind === "win") return mine === 1 ? `${me} wins: the ringed square, then ${twistText(m)}.` : `Best move: the ringed square, then ${twistText(m)}. ${me} can force a win in ${mine} moves.`;
  if (kind === "lose") return `${them} can force a win from here. The ringed move holds out longest: the ringed square, then ${twistText(m)}.`;
  const short = best.depth < asked ? ` (there wasn't time to look ${asked})` : "";
  return `Best move, looking ${best.depth} moves ahead${short}: the ringed square, then ${twistText(m)}.`;
}

/* ---------- thinking ---------- */

function think(minnie) {
  scores = null;
  render(minnie);
  if (editing || minnie.aiPlayer) return; // playing against MinnieMax: no advice, it plays its own moves
  const { state, player } = current(minnie);
  if (P.isOver(state)) return;
  asked = minnie.movesAhead;
  minnie.getScoredMoves(state, player).then((scored) => {
    if (!scored || editing) return; // the board changed while it was waiting to think
    scores = scored;
    render(minnie);
  });
}

/* ---------- moves and tools ---------- */

function play(minnie, move) {
  const { state, player } = current(minnie);
  if (editing || minnie.isAiTurn() || !P.isLegal(state, player, move)) return false;
  pending = -1;
  const next = P.getNextState(state, player, move);
  minnie.pushState(next.state, next.player); // onChange thinks about the new board
  return true;
}

function tapSquare(minnie, i) {
  if (editing) {
    editing.b = P.place(editing.b, i, NEXT_MARBLE[editing.b[i]]);
    return render(minnie);
  }
  const { state, player } = current(minnie);
  if (P.isOver(state) || minnie.isAiTurn()) return;
  if (i === pending) pending = -1;
  else if (state.b[i] === ".") {
    // A marble that makes five wins at once, with no twist.
    if (P.makesFive(P.place(state.b, i, P.symbolOf(player)), i)) return play(minnie, { i, q: -1, d: 0 });
    pending = i;
  } else return;
  render(minnie);
}

function tapTwist(minnie, el) {
  if (pending < 0) return;
  play(minnie, { i: pending, q: Number(el.dataset.q), d: Number(el.dataset.d) });
}

/** Hand the turn to the other player without moving anything. */
function switchTurn(minnie) {
  pending = -1;
  if (editing) {
    editing.player = P.other(editing.player);
    return render(minnie);
  }
  const { state, player } = current(minnie);
  minnie.replaceState(state, P.other(player));
}

function startEditing(minnie) {
  const { state, player } = current(minnie);
  pending = -1;
  editing = { b: state.b, player, top: minnie.getState(), length: minnie.history.length };
  think(minnie);
}

/** Keep the edited board as a new step, so Undo brings back the old one. */
function stopEditing(minnie) {
  const { b, player } = editing;
  const { state, player: was } = current(minnie);
  editing = null;
  if (b !== state.b) minnie.pushState(P.stateFor(b), player);
  else if (player !== was) minnie.replaceState(state, player);
  else think(minnie); // nothing changed: just show the advice again
}

/** Arrow keys move around the board, over taken squares. */
function moveFocus(e) {
  const i = squares.indexOf(e.target);
  if (i < 0) return;
  const to = HLGrid.arrow(i, e.key, P.N, P.N, { skip: (j) => squares[j].disabled });
  if (to < 0) return;
  e.preventDefault();
  if (to !== i) squares[to].focus();
}

build();

new MinnieMax({
  el: document.querySelector(".minniemax"),
  localStorageKey: STORAGE_KEY,
  players: { 1: "Black", 2: "White" }, // so the control bar offers to play one side against MinnieMax
  movesAhead: MOVES_AHEAD,
  timeLimit: TIME_LIMIT,
  initialState: P.initialState(),
  getMoves: ({ state, player }) => P.getMoves(state, player),
  getNextState: ({ state, player, move }) => P.getNextState(state, player, move),
  getStateScore: ({ state, player, movesRemaining }) => P.getStateScore(state, player, movesRemaining),
  isGameOver: ({ state }) => P.isOver(state),
  getStateKey: ({ state, player }) => state.b + player,
  isValidState: ({ state }) => !!state && P.normalize(state).b === state.b,
  onChange: ({ minnie }) => {
    // Undo and New Game drop an unfinished edit; changing how far to think keeps it.
    if (editing && (minnie.history.length !== editing.length || minnie.getState() !== editing.top)) editing = null;
    pending = -1; // the board was redrawn, so a marble waiting for its twist comes back off
    think(minnie);
  },
  onReady: ({ minnie }) => {
    boardEl.addEventListener("click", (e) => {
      const square = e.target.closest(".square");
      if (square) tapSquare(minnie, Number(square.dataset.i));
    });
    boardEl.addEventListener("keydown", moveFocus);
    twistsEl.addEventListener("click", (e) => {
      const el = e.target.closest(".twist");
      if (el && !el.disabled) tapTwist(minnie, el);
    });
    turnEl.addEventListener("click", () => switchTurn(minnie));
    editEl.addEventListener("click", () => (editing ? stopEditing(minnie) : startEditing(minnie)));
    clearEl.addEventListener("click", () => {
      if (!editing) return;
      editing.b = P.initialState().b;
      render(minnie);
    });
    window.PentagoApp = {
      minnie, play,
      get scores() { return scores; },
      get editing() { return !!editing; },
      get pending() { return pending; },
    };
  },
});
