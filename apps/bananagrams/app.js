"use strict";

const tilesInput = document.getElementById("tiles");
const blacklistInput = document.getElementById("blacklist");
const solveButton = document.getElementById("solve");
const boardBox = document.getElementById("board");
const trayBox = document.getElementById("tray");
const messageBox = document.getElementById("message");
const output = document.getElementById("output");

const dictionary = HLWords.compileTrie(HLWords.packed("bananagrams"), { parents: true });

const MESSAGES = {
  [STEP_SOLVED]: "Solved!",
  [STEP_NO_SOLUTION]: "No grid uses every tile. Wait for the next peel, or dump a hard letter.",
};

// How long the solver may run before letting the browser draw and handle
// input. The board is redrawn with the solver's current attempt every frame.
const SLICE_MS = 12;

// Pacing, so the search can be watched: the solver starts at about one
// attempt per frame and doubles its pace every DOUBLING_MS. Easy hands play
// out over a fraction of a second; hard ones reach full speed within about a
// second.
const FRAME_MS = 1000 / 60;
const DOUBLING_MS = 100;
const PACE_SCALE = DOUBLING_MS / FRAME_MS / Math.LN2; // ~1 step/frame at start
function allowedSteps(elapsedMs) {
  return Math.floor(PACE_SCALE * (Math.pow(2, elapsedMs / DOUBLING_MS) - 1));
}

let job = null; // { solver, result, stopped, startTime }
let sliceQueued = false;
let renderQueued = false;

// MessageChannel callbacks run as soon as possible, without the minimum
// delay that chained setTimeout calls get.
const channel = new MessageChannel();
channel.port1.onmessage = runSlice;

function queueSlice() {
  if (sliceQueued) return;
  sliceQueued = true;
  channel.port2.postMessage(null);
}

function runSlice() {
  sliceQueued = false;
  const current = job;
  if (!current || current.stopped) return;
  const solver = current.solver;
  const now = performance.now();
  const deadline = now + SLICE_MS;
  const limit = allowedSteps(now - current.startTime);
  let result = STEP_CONTINUE;
  while (solver.steps < limit) {
    result = solver.step();
    if (result !== STEP_CONTINUE) break;
    if ((solver.steps & 7) === 0 && performance.now() >= deadline) break;
  }
  if (result !== STEP_CONTINUE) {
    current.stopped = true;
    current.result = result;
  } else if (solver.steps < limit) {
    queueSlice(); // still allowed to run, just out of time this slice
  } else {
    // Ahead of the pace: wait for the next frame.
    sliceQueued = true;
    setTimeout(() => {
      sliceQueued = false;
      queueSlice();
    }, FRAME_MS);
  }
  queueRender();
}

function queueRender() {
  if (renderQueued) return;
  renderQueued = true;
  requestAnimationFrame(render);
}

// Board DOM: rebuilt when its size changes, otherwise only changed cells are
// touched.
let shownRows = 0;
let shownCols = -1;
let shownCells = [];
let cellEls = [];

function renderBoard({ rows, cols, cells }) {
  if (rows !== shownRows || cols !== shownCols) {
    let html = "";
    for (let r = 0; r < rows; r++) {
      html += '<div class="row">';
      for (let c = 0; c < cols; c++) {
        const cell = cells[r * cols + c];
        html += `<div class="cell${cell === " " ? " empty" : ""}">${cell}</div>`;
      }
      html += "</div>";
    }
    boardBox.innerHTML = html;
    cellEls = Array.from(boardBox.getElementsByClassName("cell"));
    shownRows = rows;
    shownCols = cols;
    shownCells = cells;
    return;
  }
  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i];
    if (cell !== shownCells[i]) {
      const el = cellEls[i];
      el.textContent = cell;
      el.className = cell === " " ? "cell empty" : "cell";
    }
  }
  shownCells = cells;
}

function render() {
  renderQueued = false;
  if (!job) return;
  const snap = job.solver.snapshot();
  renderBoard(snap);
  trayBox.textContent = snap.tray;
  messageBox.textContent = MESSAGES[job.result] || (job.stopped ? "Stopped." : "Solving…");
  setMessageState(
    job.result === STEP_SOLVED ? "is-done" : job.result === STEP_NO_SOLUTION ? "is-error" : job.stopped ? "is-quiet" : "is-busy"
  );
}

/** Color the status line to match what the solver is doing. */
function setMessageState(state) {
  messageBox.className = "message hl-status " + state;
  // Room is held for the growing board only while the search runs, so the
  // result sits right under the finished board.
  boardBox.parentElement.classList.toggle("is-solving", state === "is-busy");
  output.hidden = false;
}

function solveBoard() {
  const currLetters = tilesInput.value.replace(/[^A-Z]/gi, "").toLowerCase();
  tilesInput.value = currLetters;
  // Words split at commas, spaces or anything else that isn't a letter.
  const currBlacklist = blacklistInput.value
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter(Boolean)
    .join(",");
  blacklistInput.value = currBlacklist;
  if (job) job.stopped = true;
  if (!currLetters) {
    // Nothing to play: clear the last board rather than call it unsolvable.
    job = null;
    renderBoard({ rows: 0, cols: 0, cells: [] });
    trayBox.textContent = "";
    messageBox.textContent = "Type your tiles first.";
    setMessageState("is-quiet");
    tilesInput.focus();
    return;
  }
  messageBox.textContent = "Solving…";
  setMessageState("is-busy");
  job = {
    solver: createSolver(dictionary, currLetters, currBlacklist.split(",")),
    result: STEP_CONTINUE,
    stopped: false,
    startTime: performance.now(),
  };
  queueSlice();
}

function handleEnter(event) {
  if (event.key === "Enter") {
    solveBoard();
  }
}

tilesInput.addEventListener("keydown", handleEnter);
blacklistInput.addEventListener("keydown", handleEnter);
solveButton.addEventListener("click", solveBoard);

// Escape stops a long search (unless it's closing the How to play window).
window.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape" && job && !job.stopped && !document.querySelector("dialog[open]")) {
    job.stopped = true;
    messageBox.textContent = "Stopped.";
    setMessageState("is-quiet");
    queueRender();
  }
});
