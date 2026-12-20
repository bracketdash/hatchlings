const blankCells = document.querySelectorAll(".blank");
const operatorInputs = document.querySelectorAll(".operator > input");
const solutionInputs = document.querySelectorAll(".solution > input");
const statusBar = document.querySelector(".hl-status-bar");
const STORAGE_KEY = "crisscross";

const ops = {
  "+": (a, b) => a + b,
  "-": (a, b) => a - b,
  X: (a, b) => a * b,
  "/": (a, b) => a / b,
};

// The boxes show the real signs; the solver works with + - X /.
const SIGN = { "+": "+", "-": "−", X: "×", "/": "÷" };
const OP = { "+": "+", "−": "-", "×": "X", "÷": "/" };

const inputClass = {
  "+": "add",
  "−": "subtract",
  "×": "multiply",
  "÷": "divide",
};

function fitsAllClues(o, s, p) {
  const equations = [
    [p[0], o[0], p[1], o[1], p[2]],
    [p[3], o[5], p[4], o[6], p[5]],
    [p[6], o[10], p[7], o[11], p[8]],
    [p[0], o[2], p[3], o[7], p[6]],
    [p[1], o[3], p[4], o[8], p[7]],
    [p[2], o[4], p[5], o[9], p[8]],
  ];
  // Worked left to right (or top to bottom), ignoring the usual order of
  // operations, as these puzzles are. Division may pass through fractions.
  return equations.every((eq, i) => {
    return Math.abs(ops[eq[3]](ops[eq[1]](eq[0], eq[2]), eq[4]) - s[i]) < 1e-9;
  });
}

function solve(operators, solutions) {
  const perm = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  if (fitsAllClues(operators, solutions, [...perm])) {
    return perm;
  }
  const counts = new Array(9).fill(0);
  let i = 0;
  while (i < 9) {
    if (counts[i] < i) {
      if (i % 2 === 0) {
        const temp = perm[0];
        perm[0] = perm[i];
        perm[i] = temp;
      } else {
        const temp = perm[counts[i]];
        perm[counts[i]] = perm[i];
        perm[i] = temp;
      }
      if (fitsAllClues(operators, solutions, [...perm])) {
        return perm;
      }
      counts[i]++;
      i = 0;
    } else {
      counts[i] = 0;
      i++;
    }
  }
  return null;
}

function resetBlanks() {
  blankCells.forEach((cell) => {
    cell.innerHTML = "";
  });
}

let pending = 0; // so an answer for clues since changed is never shown

function checkBoard() {
  save();
  const mine = ++pending;
  const allFilledIn = [...operatorInputs, ...solutionInputs].every(
    ({ value }) => value.length
  );
  statusBar.className = "hl-status-bar is-busy";
  if (!allFilledIn) {
    resetBlanks();
    statusBar.className = "hl-status-bar";
    return;
  }
  const operators = [...operatorInputs].map(({ value }) => OP[value]);
  const solutions = [...solutionInputs].map(({ value }) => parseInt(value, 10));
  setTimeout(() => {
    if (mine !== pending) return;
    const winningPermutation = solve(operators, solutions);
    if (!winningPermutation) {
      resetBlanks();
      statusBar.className = "hl-status-bar is-error";
      return;
    }
    blankCells.forEach((cell, index) => {
      cell.innerHTML = winningPermutation[index];
    });
    statusBar.className = "hl-status-bar is-done";
  }, 500);
}

function handleKeyupOperator({ target }) {
  const value = target.value
    .replace(/[^-+*xX×−–\\/%÷]/g, "")
    .replace(/[*xX×]/, "×")
    .replace(/[-−–]/, "−")
    .replace(/[\\/%÷]/, "÷");
  if (target.value !== value) {
    target.value = value;
  }
  target.className = inputClass[value] || "";
  checkBoard();
}

function handleKeyupSolution({ target }) {
  let value = target.value;
  if (parseInt(value, 10) > 504) {
    value = 504;
    target.value = 504;
  }
  checkBoard();
}

let lastPuzzle = null;

/** Fill in one of the puzzles in puzzles.js; the solver then fills in the numbers. */
function fillRandom() {
  const puzzles = CrissCrossPuzzles;
  const puzzle = HLRandom.another(puzzles, lastPuzzle);
  lastPuzzle = puzzle;
  operatorInputs.forEach((input, i) => {
    input.value = SIGN[puzzle.ops[i]];
    input.className = inputClass[input.value];
  });
  solutionInputs.forEach((input, i) => {
    input.value = puzzle.totals[i];
  });
  // The last answer goes at once; the new one shows a moment later.
  resetBlanks();
  checkBoard();
}

/** Empty every sign and total. */
function clearGrid() {
  showClues({ signs: [], totals: [] });
  if (operatorInputs[0]) operatorInputs[0].focus();
}

/* ---------- saving: the signs and totals typed in ---------- */

function save() {
  HLStore.write(STORAGE_KEY, {
    signs: [...operatorInputs].map(({ value }) => OP[value] || ""),
    totals: [...solutionInputs].map(({ value }) => value),
  }); // private mode: carry on
}

/** A save made safe: 12 signs (+ - X / or "") and 6 totals (whole numbers up to 504, or ""). */
function normalizeClues(saved) {
  const s = saved && typeof saved === "object" ? saved : {};
  const signs = Array.isArray(s.signs) ? s.signs : [];
  const totals = Array.isArray(s.totals) ? s.totals : [];
  return {
    signs: Array.from({ length: 12 }, (_, i) => (Object.hasOwn(SIGN, signs[i]) ? signs[i] : "")),
    totals: Array.from({ length: 6 }, (_, i) => {
      const n = Number(totals[i]);
      return totals[i] !== "" && totals[i] !== null && Number.isInteger(n) && n >= -504 && n <= 504 ? String(n) : "";
    }),
  };
}

/** Put signs and totals in the boxes, then solve if they're all there. */
function showClues(saved) {
  const { signs, totals } = normalizeClues(saved);
  operatorInputs.forEach((input, i) => {
    input.value = signs[i] ? SIGN[signs[i]] : "";
    input.className = inputClass[input.value] || "";
  });
  solutionInputs.forEach((input, i) => {
    input.value = totals[i];
  });
  resetBlanks();
  checkBoard();
}

document.querySelector("#random").addEventListener("click", fillRandom);
document.querySelector("#clear").addEventListener("click", clearGrid);

// "input" covers typing on any keyboard, pasting and autofill alike.
operatorInputs.forEach((el) => {
  el.addEventListener("input", handleKeyupOperator);
});

solutionInputs.forEach((el) => {
  el.addEventListener("input", handleKeyupSolution);
});

// Names a screen reader can say: which problem each sign or total belongs to.
const SIGN_NAMES = [
  "Row 1, first sign", "Row 1, second sign",
  "Column 1, first sign", "Column 2, first sign", "Column 3, first sign",
  "Row 2, first sign", "Row 2, second sign",
  "Column 1, second sign", "Column 2, second sign", "Column 3, second sign",
  "Row 3, first sign", "Row 3, second sign",
];
const TOTAL_NAMES = ["Row 1 total", "Row 2 total", "Row 3 total", "Column 1 total", "Column 2 total", "Column 3 total"];
operatorInputs.forEach((el, i) => el.setAttribute("aria-label", SIGN_NAMES[i] || "Sign"));
solutionInputs.forEach((el, i) => el.setAttribute("aria-label", TOTAL_NAMES[i] || "Total"));

showClues(HLStore.read(STORAGE_KEY)); // a broken save starts fresh

if (operatorInputs[0]) {
  operatorInputs[0].focus();
}
