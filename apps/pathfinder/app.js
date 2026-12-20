const container = document.querySelector(".grid");
const button = document.querySelector(".button");
const statusBar = document.querySelector(".hl-status-bar");
const said = document.querySelector("#said");
const clearButton = document.querySelector("#clear");

/** The bar: "" (waiting), "is-busy", "is-done" or "is-error", with words for screen readers. */
function show(how) {
  statusBar.className = "hl-status-bar" + (how ? " " + how : "");
  said.textContent = how === "is-done" ? "Solved." : how === "is-error" ? "No path fits these numbers." : "";
}

/** Clear is only on while there's something to clear. */
function updateClear() {
  clearButton.disabled = [...document.querySelectorAll(".grid input")].every((input) => input.value === "");
}

function areAdjacent(index1, index2) {
  const row1 = Math.floor(index1 / 6);
  const col1 = index1 % 6;
  const row2 = Math.floor(index2 / 6);
  const col2 = index2 % 6;
  return (
    (row1 === row2 && Math.abs(col1 - col2) === 1) ||
    (col1 === col2 && Math.abs(row1 - row2) === 1)
  );
}

// Fills in value - 1, value - 2, ... down to minValue, then calls done() to
// carry on. If done() fails, the search tries another way back, so the two
// halves of the path are searched together.
function buildBackwards(puzzle, index, value, visited, minValue, done) {
  if (value === minValue) {
    puzzle[index] = value;
    return done();
  }
  const prevValue = value - 1;
  const prevIndex = puzzle.indexOf(prevValue);
  if (prevIndex !== -1) {
    if (areAdjacent(index, prevIndex)) {
      visited[prevIndex] = true;
      return buildBackwards(puzzle, prevIndex, prevValue, visited, minValue, done);
    } else {
      return false;
    }
  }
  const possibleMoves = getAdjacentCells(index).filter(
    (i) => !visited[i] && puzzle[i] === null
  );
  for (const prevIndex of possibleMoves) {
    puzzle[prevIndex] = prevValue;
    visited[prevIndex] = true;
    if (buildBackwards(puzzle, prevIndex, prevValue, visited, minValue, done)) {
      return true;
    }
    puzzle[prevIndex] = null;
    visited[prevIndex] = false;
  }
  return false;
}

function buildPath(puzzle, index, value, visited, maxValue) {
  if (value === maxValue) {
    puzzle[index] = value;
    return true;
  }
  const nextValue = value + 1;
  const nextIndex = puzzle.indexOf(nextValue);
  if (nextIndex !== -1) {
    if (areAdjacent(index, nextIndex)) {
      visited[nextIndex] = true;
      return buildPath(puzzle, nextIndex, nextValue, visited, maxValue);
    } else {
      return false;
    }
  }
  const possibleMoves = getAdjacentCells(index).filter(
    (i) => !visited[i] && puzzle[i] === null
  );
  for (const nextIndex of possibleMoves) {
    puzzle[nextIndex] = nextValue;
    visited[nextIndex] = true;
    if (buildPath(puzzle, nextIndex, nextValue, visited, maxValue)) {
      return true;
    }
    puzzle[nextIndex] = null;
    visited[nextIndex] = false;
  }
  return false;
}

function getAdjacentCells(index) {
  const row = Math.floor(index / 6);
  const col = index % 6;
  const adjacent = [];
  if (row > 0) adjacent.push(index - 6);
  if (col < 5) adjacent.push(index + 1);
  if (row < 5) adjacent.push(index + 6);
  if (col > 0) adjacent.push(index - 1);
  return adjacent;
}

function solvePuzzle(puzzle, minValue, maxValue) {
  const clues = puzzle
    .map((value, index) => ({ value, index }))
    .filter((item) => item.value !== null)
    .sort((a, b) => a.value - b.value);
  if (clues.length === 0) {
    puzzle[0] = minValue;
    const visited = new Array(36).fill(false);
    visited[0] = true;
    if (buildPath(puzzle, 0, minValue, visited, maxValue)) {
      return true;
    }
    puzzle[0] = null;
    return false;
  }
  const startingClues = clues.filter((clue) => clue.value === minValue);
  if (startingClues.length > 0) {
    const startingClue = startingClues[0];
    const visited = new Array(36).fill(false);
    visited[startingClue.index] = true;
    return buildPath(puzzle, startingClue.index, minValue, visited, maxValue);
  }
  const lowestClue = clues[0];
  const visited = new Array(36).fill(false);
  visited[lowestClue.index] = true;
  const forwards = () =>
    buildPath(puzzle, lowestClue.index, lowestClue.value, visited, maxValue);
  return buildBackwards(
    puzzle,
    lowestClue.index,
    lowestClue.value,
    visited,
    minValue,
    forwards
  );
}

function validateCluesWithRange(clues, minValue, maxValue, sequenceLength) {
  if (maxValue - minValue + 1 > sequenceLength) {
    return false;
  }
  if (clues.some((clue) => !Number.isInteger(clue.value))) {
    return false;
  }
  if (clues.some((clue) => clue.value < minValue || clue.value > maxValue)) {
    return false;
  }
  const values = clues.map((clue) => clue.value);
  if (new Set(values).size !== values.length) {
    return false;
  }
  clues.sort((a, b) => a.value - b.value);
  const row = (i) => Math.floor(i / 6);
  const col = (i) => i % 6;
  for (let i = 0; i < clues.length - 1; i++) {
    const a = clues[i];
    const b = clues[i + 1];
    // Each step moves one square, so two numbers k apart can be at most k
    // squares apart, and (like a chessboard) on the same color only when k is even.
    const steps = b.value - a.value;
    const distance =
      Math.abs(row(a.index) - row(b.index)) + Math.abs(col(a.index) - col(b.index));
    if (distance > steps || (steps - distance) % 2 !== 0) {
      return false;
    }
  }
  return true;
}

function validateSolution(puzzle, minValue, maxValue) {
  for (let i = minValue; i <= maxValue; i++) {
    if (!puzzle.includes(i)) {
      return false;
    }
  }
  for (let i = minValue; i < maxValue; i++) {
    const index1 = puzzle.indexOf(i);
    const index2 = puzzle.indexOf(i + 1);
    if (!areAdjacent(index1, index2)) {
      return false;
    }
  }
  if (puzzle.includes(null)) {
    return false;
  }
  return true;
}

function solve(grid) {
  const puzzle = [...grid];
  for (let i = 0; i < puzzle.length; i++) {
    if (isNaN(puzzle[i])) {
      puzzle[i] = null;
    }
  }
  if (puzzle.length !== 36) {
    return null;
  }
  const clues = puzzle
    .map((value, index) => ({ value, index }))
    .filter((item) => item.value !== null);
  if (clues.length === 0) {
    return null;
  }
  // The path always runs 1 to 36, one number per square.
  if (!validateCluesWithRange(clues, 1, 36, 36)) {
    return null;
  }
  if (solvePuzzle(puzzle, 1, 36) && validateSolution(puzzle, 1, 36)) {
    return puzzle;
  }
  return null;
}

function handleClick() {
  const inputs = [...document.querySelectorAll("input")];
  // Numbers the solver filled in last time aren't clues: the person may have changed one.
  const clues = inputs.map((input) => (input.classList.contains("solved") ? NaN : parseInt(input.value, 10)));
  if (clues.every((clue) => isNaN(clue))) {
    show("");
    return;
  }
  show("is-busy");
  setTimeout(() => {
    const solution = solve(clues);
    if (!solution) {
      show("is-error");
      return;
    }
    inputs.forEach((input, index) => {
      // Numbers the solver found are shown in the accent color.
      input.classList.toggle("solved", isNaN(clues[index]));
      input.value = solution[index];
    });
    show("is-done");
    updateClear();
  }, 50);
}

container.innerHTML = Array.from({ length: 36 }, (_, i) =>
  `<input type="number" inputmode="numeric" aria-label="Row ${Math.floor(i / 6) + 1}, column ${(i % 6) + 1}" />`).join("");
container.addEventListener("input", (event) => {
  event.target.classList.remove("solved");
  updateClear();
});

button.addEventListener("click", handleClick);

let lastPuzzle = null;

/** Fill the grid with one of the puzzles in puzzles.js, ready to complete. */
function fillRandom() {
  const puzzles = PathfinderPuzzles;
  const puzzle = HLRandom.another(puzzles, lastPuzzle);
  lastPuzzle = puzzle;
  document.querySelectorAll(".grid input").forEach((input, i) => {
    input.value = puzzle[i] || "";
    input.classList.remove("solved");
  });
  show("");
  updateClear();
}

document.querySelector("#random").addEventListener("click", fillRandom);

clearButton.addEventListener("click", () => {
  document.querySelectorAll(".grid input").forEach((input) => {
    input.value = "";
    input.classList.remove("solved");
  });
  show("");
  updateClear();
  container.querySelector("input").focus();
});
updateClear();

if (typeof module !== "undefined") {
  module.exports = { solve, areAdjacent };
}
