const D = window.DotsBoxes;
const STORAGE_KEY = "dotsandboxeshelper";
const MOVES_AHEAD = 6; // a fair look-ahead that stays quick on a phone
const TIME_LIMIT = 3000; // however far ahead it's asked to look, a suggestion within 3 seconds
const SIZE = 2 * D.W + 1; // the board's grid: 7 × 7 dots, lines and boxes
const COLOR_CLASS = { r: "hl-dot--red", b: "hl-dot--blue" };

const boardEl = document.getElementById("board");
const statusEl = document.getElementById("status");
const tallyEl = document.getElementById("tally");
const hintEl = document.getElementById("hint");
const turnEl = document.getElementById("switch-turn");
const editEl = document.getElementById("edit");
const clearEl = document.getElementById("clear");

let scores = null;   // every move with its score, best first, for the position shown
let editing = null;  // { l, o, player, top, length } while the board is being edited
let cells = [];      // the grid, row by row: { el, kind: "dot" | "line" | "box", n }

/* ---------- the position ---------- */

const current = (minnie) => {
  const { state, player } = minnie.getState();
  return { state: D.normalize(state), player: player === 2 ? 2 : 1 };
};

/** What the board shows: the game, or the board being edited. */
const shown = (minnie) => (editing ? { state: D.stateFor(editing.l, editing.o), player: editing.player } : current(minnie));

/* ---------- drawing ---------- */

/** The grid square at row r, column c: a dot, a line (and which), or a box (and which). */
function cellAt(r, c) {
  if (r % 2 === 0 && c % 2 === 0) return { kind: "dot" };
  if (r % 2 === 0) return { kind: "line", n: D.across(r / 2, (c - 1) / 2), dir: "across" };
  if (c % 2 === 0) return { kind: "line", n: D.down((r - 1) / 2, c / 2), dir: "down" };
  return { kind: "box", n: ((r - 1) / 2) * D.W + (c - 1) / 2 };
}

function buildBoard() {
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const cell = cellAt(r, c);
      let el;
      if (cell.kind === "dot") {
        el = document.createElement("span");
        el.className = "dot";
      } else {
        el = document.createElement("button");
        el.type = "button";
        el.className = "hl-plain " + cell.kind + (cell.dir ? " " + cell.dir : "");
        el.dataset.n = cell.n;
        el.dataset.kind = cell.kind;
        el.setAttribute("role", "gridcell");
      }
      boardEl.appendChild(el);
      cells.push({ ...cell, el });
    }
  }
}

/** Where a line runs, for people who can't see it: "Line across, top row, from dot 1 to dot 2". */
function lineName(n) {
  if (n < D.ACROSS) {
    const r = Math.floor(n / D.W), c = n % D.W;
    return `Line across, dot row ${r + 1}, from dot ${c + 1} to dot ${c + 2}`;
  }
  const k = n - D.ACROSS, r = Math.floor(k / (D.W + 1)), c = k % (D.W + 1);
  return `Line down, dot column ${c + 1}, from dot ${r + 1} to dot ${r + 2}`;
}

function render(minnie) {
  const { state, player } = shown(minnie);
  const s = D.symbolOf(player);
  const over = D.isOver(state);
  const winner = D.winner(state);
  const aiTurn = !editing && minnie.isAiTurn(); // MinnieMax is choosing its own move
  const best = !editing && !over && scores && scores.length ? scores[0].move : -1;

  for (const cell of cells) {
    const { el, kind, n } = cell;
    if (kind === "line") {
      const drawn = state.l[n] === "1";
      el.classList.toggle("drawn", drawn);
      el.classList.toggle("is-suggested", n === best);
      const playable = !over && !aiTurn && !drawn;
      el.disabled = !editing && (over || aiTurn);
      el.tabIndex = editing || playable ? 0 : -1;
      el.setAttribute("aria-disabled", String(!editing && !playable));
      el.setAttribute("aria-label", lineName(n) + (drawn ? ", drawn" : "") + (n === best ? ", best move" : "") + (editing ? ", tap to " + (drawn ? "erase" : "draw") : ""));
    } else if (kind === "box") {
      const owner = state.o[n];
      el.className = "hl-plain box" + (owner !== "." ? " " + owner : "") + (over && owner !== winner ? " dim" : "");
      el.innerHTML = owner !== "." ? `<span class="hl-dot ${COLOR_CLASS[owner]}"></span>` : "";
      // Only a finished box can be changed, and only while editing.
      const changeable = !!editing && owner !== ".";
      el.disabled = !changeable;
      el.tabIndex = changeable ? 0 : -1;
      const r = Math.floor(n / D.W) + 1, c = (n % D.W) + 1;
      el.setAttribute("aria-label", `Box, row ${r}, column ${c}: ` + (owner === "." ? "not finished" : D.NAMES[owner] + "'s") + (changeable ? ", tap to change" : ""));
    }
  }

  boardEl.classList.toggle("over", over);
  boardEl.classList.toggle("editing", !!editing);

  const red = D.count(state.o, "r"), blue = D.count(state.o, "b");
  tallyEl.textContent = `Red ${red} · Blue ${blue}`;
  statusEl.classList.toggle("is-over", over);
  if (over) statusEl.textContent = `${D.NAMES[winner]} wins, ${Math.max(red, blue)} to ${Math.min(red, blue)}!`;
  else statusEl.innerHTML = `<span class="hl-dot ${COLOR_CLASS[s]}"></span>${D.NAMES[s]} to move`;

  hintEl.textContent = hintText(state, player, over, minnie.aiPlayer !== 0, aiTurn);
  turnEl.textContent = D.NAMES[D.symbolOf(D.other(player))] + "'s turn instead";
  editEl.textContent = editing ? "Done" : "Edit board";
  editEl.disabled = aiTurn;
  editEl.classList.toggle("hl-btn--primary", !!editing);
  clearEl.hidden = !editing;
}

function hintText(state, player, over, playing, aiTurn) {
  if (editing) return "Tap a line to draw or erase it, and tap a finished box to change whose it is. Tap Done when the board matches yours.";
  if (over) return "Undo a move, edit the board or start a new game below.";
  const me = D.NAMES[D.symbolOf(player)];
  const them = D.NAMES[D.symbolOf(D.other(player))];
  if (aiTurn) return `MinnieMax is choosing ${me}'s move…`;
  if (playing) return "Your move: tap the gap between two dots to draw a line. Finish a box to take it and go again.";
  if (!scores) return "Thinking…";
  if (!scores.length) return "";
  const { move, score, depth } = scores[0];
  // Finishing a box earns another turn, unless that was the last line.
  const boxes = D.finishes(state.l, move);
  const last = D.isOver(D.getNextState(state, player, move).state);
  const again = boxes && !last ? ` It finishes ${boxes === 2 ? "two boxes" : "a box"}, so ${me} goes again.` : "";
  const kind = D.outcome(score);
  if (kind === "win") return `${me} can force a win: draw the highlighted line.` + again;
  if (kind === "lose") return `${them} can force a win from here. The highlighted line holds out longest.` + again;
  return `Best move, looking ${depth} moves ahead: the highlighted line.` + again;
}

/* ---------- thinking ---------- */

function think(minnie) {
  scores = null;
  render(minnie);
  if (editing || minnie.aiPlayer) return; // playing against MinnieMax: no advice, it plays its own moves
  const { state, player } = current(minnie);
  if (D.isOver(state)) return;
  minnie.getScoredMoves(state, player).then((scored) => {
    if (!scored || editing) return; // the board changed while it was waiting to think
    scores = scored;
    render(minnie);
  });
}

/* ---------- moves and tools ---------- */

function play(minnie, line) {
  if (editing || minnie.isAiTurn()) return;
  const { state, player } = current(minnie);
  if (D.isOver(state) || state.l[line] !== "0") return;
  const next = D.getNextState(state, player, line);
  minnie.pushState(next.state, next.player); // onChange thinks about the new board
}

/** Hand the turn to the other player without moving anything. */
function switchTurn(minnie) {
  if (editing) {
    editing.player = D.other(editing.player);
    return render(minnie);
  }
  const { state, player } = current(minnie);
  minnie.replaceState(state, D.other(player));
}

function startEditing(minnie) {
  const { state, player } = current(minnie);
  editing = { l: state.l, o: state.o, player, top: minnie.getState(), length: minnie.history.length };
  think(minnie);
}

/** Editing: a line is drawn or erased; a finished box changes hands. */
function editCell(minnie, kind, n) {
  if (kind === "line") {
    editing.l = editing.l.slice(0, n) + (editing.l[n] === "1" ? "0" : "1") + editing.l.slice(n + 1);
  } else if (editing.o[n] !== ".") {
    editing.o = editing.o.slice(0, n) + (editing.o[n] === "r" ? "b" : "r") + editing.o.slice(n + 1);
  }
  ({ o: editing.o } = D.stateFor(editing.l, editing.o)); // a newly finished box is red's until changed
  render(minnie);
}

/** Keep the edited board as a new step, so Undo brings back the old one. */
function stopEditing(minnie) {
  const { l, o, player } = editing;
  const { state, player: was } = current(minnie);
  editing = null;
  const next = D.stateFor(l, o);
  if (next.l !== state.l || next.o !== state.o) minnie.pushState(next, player);
  else if (player !== was) minnie.replaceState(state, player);
  else think(minnie); // nothing changed: just show the advice again
}

/** Arrow keys move between the lines (and the boxes, while editing), passing over the dots. */
function moveFocus(e) {
  const i = cells.findIndex((cell) => cell.el === e.target);
  if (i < 0) return;
  const skip = (j) => cells[j].kind === "dot" || cells[j].el.tabIndex < 0;
  const to = HLGrid.arrow(i, e.key, SIZE, SIZE, { skip });
  if (to < 0) return;
  e.preventDefault();
  if (to !== i) cells[to].el.focus();
}

buildBoard();

new MinnieMax({
  el: document.querySelector(".minniemax"),
  localStorageKey: STORAGE_KEY,
  players: { 1: "Red", 2: "Blue" }, // so the control bar offers to play against MinnieMax, or watch it play itself
  movesAhead: MOVES_AHEAD,
  timeLimit: TIME_LIMIT,
  initialState: D.initialState(),
  getMoves: ({ state }) => D.getMoves(state),
  getNextState: ({ state, player, move }) => D.getNextState(state, player, move),
  getStateScore: ({ state, player, movesRemaining }) => D.getStateScore(state, player, movesRemaining),
  isGameOver: ({ state }) => D.isOver(state),
  getStateKey: ({ state, player }) => state.l + state.o + player,
  isValidState: ({ state }) => {
    const fixed = D.normalize(state);
    return !!state && fixed.l === state.l && fixed.o === state.o;
  },
  onChange: ({ minnie }) => {
    // Undo and New Game drop an unfinished edit; changing how far to think keeps it.
    if (editing && (minnie.history.length !== editing.length || minnie.getState() !== editing.top)) editing = null;
    think(minnie);
  },
  onReady: ({ minnie }) => {
    boardEl.addEventListener("click", (e) => {
      const el = e.target.closest(".line, .box");
      if (!el) return;
      const n = Number(el.dataset.n);
      if (editing) editCell(minnie, el.dataset.kind, n);
      else if (el.dataset.kind === "line") play(minnie, n);
    });
    boardEl.addEventListener("keydown", moveFocus);
    turnEl.addEventListener("click", () => switchTurn(minnie));
    editEl.addEventListener("click", () => (editing ? stopEditing(minnie) : startEditing(minnie)));
    clearEl.addEventListener("click", () => {
      if (!editing) return;
      editing.l = "0".repeat(D.LINES);
      editing.o = ".".repeat(D.BOXES);
      render(minnie);
    });
    window.DotsBoxesApp = {
      minnie, play, switchTurn,
      get scores() { return scores; },
      get editing() { return !!editing; },
    };
  },
});
