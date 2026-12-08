const Q = window.Quixo;
const STORAGE_KEY = "quixohelper";
const ARROWS = { down: "▼", up: "▲", right: "▶", left: "◀" };
const NAMES = { x: "X", o: "O" };
const NEXT_CELL = { ".": "x", x: "o", o: "." };
const limits = {
  searchMs: 5000,   // stop looking deeper after this long
  watchdogMs: 2000, // then give up on a search that never answers
};

const boardEl = document.getElementById("board");
const statusEl = document.getElementById("status");
const hintEl = document.getElementById("hint");
const turnEl = document.getElementById("switch-turn");
const editEl = document.getElementById("edit");
const clearEl = document.getElementById("clear");

let selected = null;      // index of the cube picked up, if any
let suggestion = null;    // best move for the player to move
let note = "";            // why the suggestion is missing or rougher than usual
let thinkingToken = 0;
let search = null;        // { token, deadline, cutShort } for the search running now
let editing = null;       // { b, player, top, length } while the board is being edited

/* ---------- the board: a 7x7 grid of cubes with push arrows around it ---------- */

const cubes = [];
const slots = []; // { el, to, dir }

for (let R = 0; R < 7; R++) {
  for (let C = 0; C < 7; C++) {
    const el = document.createElement("div");
    const inside = R > 0 && R < 6 && C > 0 && C < 6;
    const corner = (R === 0 || R === 6) && (C === 0 || C === 6);
    if (inside) {
      const i = Q.idx(R - 1, C - 1);
      el.className = "cube";
      el.dataset.i = i;
      el.setAttribute("role", "button");
      cubes[i] = el;
    } else if (corner) {
      el.className = "corner";
    } else {
      let to, dir;
      if (R === 0) { to = Q.idx(0, C - 1); dir = "down"; }
      if (R === 6) { to = Q.idx(4, C - 1); dir = "up"; }
      if (C === 0) { to = Q.idx(R - 1, 0); dir = "right"; }
      if (C === 6) { to = Q.idx(R - 1, 4); dir = "left"; }
      el.className = "slot " + dir;
      el.textContent = ARROWS[dir];
      el.setAttribute("role", "button");
      el.dataset.slot = slots.length;
      slots.push({ el, to, dir });
    }
    boardEl.appendChild(el);
  }
}

const slotFor = (move) =>
  slots.find((s) => s.to === move.to && s.dir === Q.pushDirection(move.from, move.to));

/* ---------- MinnieMax ---------- */

const current = (minnie) => {
  const { state, player } = minnie.getState();
  return { state: Q.normalize(state), player: player === 2 ? 2 : 1 };
};

/** What the board shows: the game, or the board being edited. */
const shown = (minnie) =>
  editing ? { state: Q.stateFor(editing.b, editing.player), player: editing.player } : current(minnie);

function save(minnie) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(minnie.history)); } catch (e) { /* private mode */ }
}

function render(minnie) {
  const { state, player } = shown(minnie);
  const symbol = Q.symbolOf(player);
  const over = !!state.w;
  const winLines = over ? Q.linesOf(state.b, state.w) : [];
  const winCells = new Set([].concat(...winLines));
  const sug = editing ? null : suggestion;

  cubes.forEach((el, i) => {
    const cell = state.b[i];
    el.className = "cube" + (cell !== "." ? " " + cell : "");
    const takeable = !editing && !over && Q.canTake(state.b, i, player);
    el.classList.toggle("takeable", takeable);
    el.classList.toggle("editable", !!editing);
    el.classList.toggle("selected", selected === i);
    el.classList.toggle("suggested", !!sug && selected === null && sug.from === i);
    el.classList.toggle("won", winCells.has(i));
    const name = (cell === "." ? "blank" : NAMES[cell]) + " cube";
    el.setAttribute("aria-label", editing ? name + ", tap to change" : name + (takeable ? ", can be taken" : ""));
    if (takeable || editing) el.tabIndex = 0; else el.removeAttribute("tabindex");
  });

  slots.forEach((s) => {
    const legal = !editing && selected !== null && Q.isLegal(state, player, { from: selected, to: s.to }) &&
      Q.pushDirection(selected, s.to) === s.dir;
    s.el.classList.toggle("active", legal);
    const suggested = !!sug && slotFor(sug) === s && (selected === null || selected === sug.from);
    s.el.classList.toggle("suggested", suggested);
    s.el.setAttribute("aria-label", "Push in " + s.dir + (legal ? "" : ", not available"));
    if (legal) s.el.tabIndex = 0; else s.el.removeAttribute("tabindex");
  });

  boardEl.classList.toggle("over", over);
  boardEl.classList.toggle("editing", !!editing);
  statusEl.className = "status" + (over ? " done" : "");
  if (over) {
    const mover = Q.symbolOf(Q.other(player));
    statusEl.textContent = state.w === mover
      ? NAMES[state.w] + " wins with five in a row!"
      : NAMES[mover] + " made a line of " + NAMES[state.w] + ", so " + NAMES[state.w] + " wins.";
  } else {
    statusEl.innerHTML = '<span class="mark ' + symbol + '"></span>' + NAMES[symbol] + " to move";
  }

  if (editing) hintEl.textContent = "Tap a cube to change it: blank, X, O. Tap Done when the board matches yours.";
  else if (over) hintEl.textContent = "Undo a move, edit the board or start a new game below.";
  else if (selected !== null) hintEl.textContent = "Tap an arrow to push the cube back in, or tap the cube again to put it down.";
  else if (note) hintEl.textContent = note;
  else if (suggestion) hintEl.textContent = "Best move: take the highlighted cube and push it in at the blue arrow.";
  else hintEl.textContent = "Thinking…";

  turnEl.textContent = NAMES[Q.symbolOf(Q.other(player))] + "'s turn instead";
  editEl.textContent = editing ? "Done" : "Edit board";
  editEl.classList.toggle("primary", !!editing);
  clearEl.hidden = !editing;
}

/** Use the search's ranking when it ran to the end, a quick one otherwise. */
function finish(minnie, token, state, player, scored, cutShort) {
  if (token !== thinkingToken) return; // the board changed while thinking
  search = null;
  minnie.el.shadowRoot.querySelector(".thinking-orb").classList.remove("active");
  thinkingToken++; // a late answer from this search is ignored
  let ranked = scored;
  note = "";
  if (cutShort || !Array.isArray(ranked)) {
    ranked = Q.quickScoredMoves(state, player);
    note = "This position took too long to think through, so this is a quicker suggestion. Try thinking fewer moves ahead.";
  }
  // The full search already avoids handing over a win; the quick ranking needs pickMove for that.
  suggestion = note ? Q.pickMove(ranked, state, player) : ranked.length ? ranked[0].move : null;
  if (!suggestion) note = NAMES[Q.symbolOf(player)] + " has no edge cube it can take, so there is no move to suggest.";
  render(minnie);
}

function think(minnie) {
  const token = ++thinkingToken;
  suggestion = null;
  note = "";
  search = null;
  render(minnie);
  if (editing) return;
  const { state, player } = current(minnie);
  if (state.w) return;
  if (!Q.getMoves(state, player).length) return finish(minnie, token, state, player, [], false);
  search = { token, deadline: 0, cutShort: false };
  const running = search;
  let answered = false;
  let promise;
  try {
    promise = minnie.getScoredMoves(state, player);
  } catch (e) {
    return finish(minnie, token, state, player, null, true);
  }
  promise.then(
    (scored) => { answered = true; finish(minnie, token, state, player, scored, running.cutShort); },
    () => { answered = true; finish(minnie, token, state, player, null, true); }
  );
  // If the search fails part-way it never answers: fall back once it has had its time.
  setTimeout(function watch() {
    if (answered || token !== thinkingToken) return;
    const wait = running.deadline + limits.watchdogMs - performance.now();
    if (running.deadline && wait > 0) return void setTimeout(watch, wait);
    finish(minnie, token, state, player, null, true);
  }, limits.searchMs + limits.watchdogMs);
}

/** MinnieMax asks for moves at every step of its search: once time is up, say there are none. */
function movesFor(state, player) {
  if (search) {
    const now = performance.now();
    if (!search.deadline) search.deadline = now + limits.searchMs;
    else if (now > search.deadline) { search.cutShort = true; return []; }
  }
  return Q.getMoves(Q.normalize(state), player === 2 ? 2 : 1);
}

function play(minnie, move) {
  if (editing) return;
  const { state, player } = current(minnie);
  if (!Q.isLegal(state, player, move)) return;
  const next = Q.getNextState(state, player, move);
  selected = null;
  minnie.pushState(next.state, next.player);
  think(minnie);
}

/** Hand the turn to the other player without moving anything. */
function switchTurn(minnie) {
  selected = null;
  if (editing) {
    editing.player = Q.other(editing.player);
    return render(minnie);
  }
  const top = minnie.getState();
  const player = Q.other(top.player === 2 ? 2 : 1);
  const b = Q.normalize(top.state).b;
  minnie.history[minnie.history.length - 1] = { state: Q.stateFor(b, player), player };
  save(minnie);
  think(minnie);
}

function startEditing(minnie) {
  const { state, player } = current(minnie);
  selected = null;
  editing = { b: state.b, player, top: minnie.getState(), length: minnie.history.length };
  think(minnie);
}

/** Keep the edited board as a new step, so Undo brings back the old one. */
function stopEditing(minnie) {
  const { b, player } = editing;
  const { state, player: was } = current(minnie);
  editing = null;
  if (b !== state.b) minnie.pushState(Q.stateFor(b, player), player);
  else if (player !== was) {
    minnie.history[minnie.history.length - 1] = { state: Q.stateFor(b, player), player };
    save(minnie);
  }
  think(minnie);
}

new MinnieMax({
  el: document.querySelector(".minniemax"),
  localStorageKey: STORAGE_KEY,
  initialMovesAhead: 4,
  mode: "minimax",
  getStateKey: ({ state, player }) => state.b + player,
  initialState: Q.initialState(),
  getMoves: ({ state, player }) => movesFor(state, player),
  getNextState: ({ state, player, move }) => Q.getNextState(state, player, move),
  getStateScore: ({ state, player, movesRemaining }) => Q.getStateScore(state, player, movesRemaining),
  isGameOver: ({ state }) => !!state.w,
  onChange: ({ minnie }) => {
    selected = null;
    // Undo and New Game drop an unfinished edit; changing how far to think keeps it.
    if (editing && (minnie.history.length !== editing.length || minnie.getState() !== editing.top)) editing = null;
    think(minnie);
  },
  onReady: ({ minnie }) => {
    // A saved game from an older or broken copy: keep what makes sense, or start fresh.
    const saved = Array.isArray(minnie.history) ? minnie.history.filter((h) => h && typeof h === "object") : [];
    minnie.history = saved.length
      ? saved.map((h) => {
          const player = h.player === 2 ? 2 : 1;
          return { state: Q.stateFor(Q.normalize(h.state).b, player), player };
        })
      : [{ state: Q.initialState(), player: 1 }];
    boardEl.addEventListener("keydown", (e) => {
      if ((e.key === "Enter" || e.key === " ") && e.target.matches(".cube, .slot")) {
        e.preventDefault();
        e.target.click();
      }
    });
    boardEl.addEventListener("click", (e) => {
      const cube = e.target.closest(".cube");
      const slot = e.target.closest(".slot");
      if (editing) {
        if (!cube) return;
        const i = Number(cube.dataset.i);
        editing.b = editing.b.slice(0, i) + NEXT_CELL[editing.b[i]] + editing.b.slice(i + 1);
        return render(minnie);
      }
      const { state, player } = current(minnie);
      if (cube) {
        const i = Number(cube.dataset.i);
        if (selected === i) selected = null;
        else if (!state.w && Q.canTake(state.b, i, player)) selected = i;
        else selected = null;
        render(minnie);
      } else if (slot && selected !== null) {
        const s = slots[Number(slot.dataset.slot)];
        if (Q.pushDirection(selected, s.to) === s.dir) play(minnie, { from: selected, to: s.to });
      } else if (selected !== null) {
        selected = null;
        render(minnie);
      }
    });
    turnEl.addEventListener("click", () => switchTurn(minnie));
    editEl.addEventListener("click", () => (editing ? stopEditing(minnie) : startEditing(minnie)));
    clearEl.addEventListener("click", () => {
      if (!editing) return;
      editing.b = Q.EMPTY;
      render(minnie);
    });
    window.QuixoApp = {
      minnie, play, switchTurn, limits,
      get suggestion() { return suggestion; },
      get selected() { return selected; },
      get editing() { return !!editing; },
      get note() { return note; },
    };
    think(minnie);
  },
});
