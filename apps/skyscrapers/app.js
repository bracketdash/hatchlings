const inputs = [...document.querySelectorAll(".board input")];
const buildings = document.querySelectorAll(".city div");
const statusBar = document.querySelector(".hl-status-bar");
const said = document.querySelector("#said");
const note = document.querySelector("#note");
const clearButton = document.querySelector("#clear");

function isMissingClue(clue) {
  return clue === 0 || clue === false || clue === null || clue === undefined;
}

function countVisible(line) {
  let maxHeight = 0;
  let count = 0;
  for (let i = 0; i < line.length; i++) {
    if (line[i] > maxHeight) {
      maxHeight = line[i];
      count++;
    }
  }
  return count;
}

function validateSolution(grid, clues) {
  const SIZE = grid.length;
  for (let row = 0; row < SIZE; row++) {
    const leftClue = clues[5 + row];
    if (!isMissingClue(leftClue) && countVisible(grid[row]) !== leftClue) {
      return false;
    }
    const rightClue = clues[10 + row];
    if (
      !isMissingClue(rightClue) &&
      countVisible([...grid[row]].reverse()) !== rightClue
    ) {
      return false;
    }
  }
  for (let col = 0; col < SIZE; col++) {
    const colArray = Array(SIZE)
      .fill()
      .map((_, row) => grid[row][col]);
    const topClue = clues[col];
    if (!isMissingClue(topClue) && countVisible(colArray) !== topClue) {
      return false;
    }
    const bottomClue = clues[15 + col];
    if (
      !isMissingClue(bottomClue) &&
      countVisible([...colArray].reverse()) !== bottomClue
    ) {
      return false;
    }
  }
  return true;
}

/**
 * Can the start of a line (`prefix`, from the clue's side) still be seen as
 * `clue` buildings, once the rest is filled with the heights it hasn't used?
 */
function couldSee(prefix, clue, size) {
  if (isMissingClue(clue)) return true;
  const seen = countVisible(prefix);
  const top = Math.max(...prefix);
  // Each height taller than any so far, not yet used, could still come into view.
  let more = 0;
  for (let h = top + 1; h <= size; h++) if (!prefix.includes(h)) more++;
  more = Math.min(more, size - prefix.length);
  return seen <= clue && seen + more >= clue;
}

function isValid(grid, row, col, value, clues) {
  const SIZE = grid.length;
  const EMPTY = 0;
  for (let c = 0; c < SIZE; c++) {
    if (grid[row][c] === value) return false;
  }
  for (let r = 0; r < SIZE; r++) {
    if (grid[r][col] === value) return false;
  }
  const originalValue = grid[row][col];
  grid[row][col] = value;
  // Rows fill from the left and columns from the top, so the left and top clues
  // can be checked on the part filled so far.
  const rowPrefix = grid[row].slice(0, col + 1);
  const colPrefix = grid.slice(0, row + 1).map((r) => r[col]);
  if (!couldSee(rowPrefix, clues[5 + row], SIZE) || !couldSee(colPrefix, clues[col], SIZE)) {
    grid[row][col] = originalValue;
    return false;
  }
  const rowFilled = grid[row].every((cell) => cell !== EMPTY);
  if (rowFilled) {
    const leftClue = clues[5 + row];
    if (!isMissingClue(leftClue) && countVisible(grid[row]) !== leftClue) {
      grid[row][col] = originalValue;
      return false;
    }
    const rightClue = clues[10 + row];
    if (
      !isMissingClue(rightClue) &&
      countVisible([...grid[row]].reverse()) !== rightClue
    ) {
      grid[row][col] = originalValue;
      return false;
    }
  }
  const colArray = Array(SIZE)
    .fill()
    .map((_, r) => grid[r][col]);
  const colFilled = colArray.every((cell) => cell !== EMPTY);
  if (colFilled) {
    const topClue = clues[col];
    if (!isMissingClue(topClue) && countVisible(colArray) !== topClue) {
      grid[row][col] = originalValue;
      return false;
    }
    const bottomClue = clues[15 + col];
    if (
      !isMissingClue(bottomClue) &&
      countVisible([...colArray].reverse()) !== bottomClue
    ) {
      grid[row][col] = originalValue;
      return false;
    }
  }
  grid[row][col] = originalValue;
  return true;
}

/** Fill the grid square by square from (row, col), adding each answer found to `answers`, up to `limit`. */
function solveLoop(grid, row, col, clues, answers, limit) {
  const SIZE = grid.length;
  const EMPTY = 0;
  if (row === SIZE) {
    if (validateSolution(grid, clues)) answers.push(grid.flat());
    return;
  }
  const nextRow = col === SIZE - 1 ? row + 1 : row;
  const nextCol = col === SIZE - 1 ? 0 : col + 1;
  for (let value = 1; value <= SIZE && answers.length < limit; value++) {
    if (isValid(grid, row, col, value, clues)) {
      grid[row][col] = value;
      solveLoop(grid, nextRow, nextCol, clues, answers, limit);
      grid[row][col] = EMPTY;
    }
  }
}

/** Up to `limit` answers, each the 25 heights row by row. Stop at 2 to learn whether the answer is the only one. */
function solveAll(clues, limit = 2) {
  const SIZE = 5;
  const EMPTY = 0;
  const grid = Array(SIZE)
    .fill()
    .map(() => Array(SIZE).fill(EMPTY));
  const answers = [];
  solveLoop(grid, 0, 0, clues, answers, limit);
  return answers;
}

/** One answer, the 25 heights row by row, or null if none fits. */
function solve(clues) {
  return solveAll(clues, 1)[0] || null;
}

/* ---------- the page: the clues are saved, with an undo history ---------- */

const STORAGE_KEY = "skyscrapers";
const HISTORY_LIMIT = 200;
const undoButton = document.querySelector("#undo");

/** Saved clues, or none: top (left to right), left (top to bottom), right, bottom, with 0 for no clue. */
function normalize(s) {
  const ok = s && Array.isArray(s.clues) && s.clues.length === 20 &&
    s.clues.every((v) => Number.isInteger(v) && v >= 0 && v <= 5);
  return { clues: ok ? s.clues.slice() : new Array(20).fill(0) };
}

let state = normalize(null);
let history = HLStore.history(HISTORY_LIMIT);

function clearCity() {
  buildings.forEach((building) => {
    building.innerHTML = "";
    delete building.dataset.height;
  });
}

let pending = 0; // so an answer for clues since changed is never shown

/** The bar: "" (waiting), "is-busy", "is-done" or "is-error", and any words to go with it. */
function show(how, words) {
  statusBar.className = "hl-status-bar" + (how ? " " + how : "");
  note.hidden = !words;
  note.textContent = words || "";
  said.textContent = how === "is-done" ? `Solved. ${words || ""}`.trim() : how === "is-error" ? words : "";
}

/** Put the clues in their boxes. */
function draw() {
  inputs.forEach((input, i) => {
    input.value = state.clues[i] || "";
  });
}

/** After each change: the buttons and the save, then solve from the clues and show the answer, or that there's none. */
function update(delay = 50) {
  const mine = ++pending;
  const { clues } = state;
  const blank = clues.every((clue) => !clue);
  clearButton.disabled = blank;
  undoButton.disabled = !history.canUndo();
  HLStore.write(STORAGE_KEY, { state, history: history.list }, { shrink: () => history.halve() }); // private mode: carry on
  if (blank) {
    show("");
    clearCity();
    return;
  }
  show("is-busy");
  setTimeout(() => {
    if (mine !== pending) return;
    const found = solveAll(clues.map((clue) => clue || false), 2);
    if (found.length) {
      buildings.forEach((building, index) => {
        building.innerHTML = found[0][index];
        building.dataset.height = found[0][index];
      });
      show("is-done", found.length > 1 ? "This puzzle has more than one answer. Here's one." : "");
    } else {
      clearCity();
      show("is-error", "No answer fits these clues.");
    }
  }, delay);
}

/** Replace the clues, keeping the old ones for Undo. False if nothing changed. */
function change(clues, delay) {
  if (clues.every((clue, i) => clue === state.clues[i])) return false;
  history.push(state);
  state = normalize({ clues });
  update(delay);
  return true;
}

/** Keep only the last digit typed, and only 1 to 5. */
function handleInput({ target }) {
  let value = target.value.replace(/[^1-5]/g, "");
  value = parseInt(value[value.length - 1], 10);
  if (isNaN(value)) {
    value = "";
  }
  target.value = value;
  const clues = state.clues.slice();
  clues[inputs.indexOf(target)] = value || 0;
  change(clues);
}

let lastPuzzle = null;

/** Fill the clue boxes with one of the puzzles in puzzles.js and solve it. */
function fillRandom() {
  const puzzle = HLRandom.another(SkyscrapersPuzzles, lastPuzzle);
  lastPuzzle = puzzle;
  // The last answer goes at once; the new one shows a moment later.
  if (change(puzzle.map((clue) => clue || 0), 500)) clearCity();
  draw();
}

// "input" covers typing on any keyboard, pasting and autofill alike.
inputs.forEach((input) => {
  input.addEventListener("input", handleInput);
});
document.querySelector("#random").addEventListener("click", fillRandom);
undoButton.addEventListener("click", () => {
  if (!history.canUndo()) return;
  state = normalize(history.undo());
  draw();
  update();
});
clearButton.addEventListener("click", () => {
  change(new Array(20).fill(0));
  draw();
  inputs[0].focus();
});

const saved = HLStore.read(STORAGE_KEY);
if (saved && typeof saved === "object") {
  state = normalize(saved.state);
  history = HLStore.history(HISTORY_LIMIT, saved.history, normalize);
}
draw();
update();

inputs[0].focus();
