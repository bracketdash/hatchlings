const C = window.Cryptogram;
const W = window.CryptogramWords;
const STORAGE_KEY = "cryptogramhelper";
const limits = {
  solveMs: 12000, // stop searching after this long and show the best so far
  sliceMs: 30,    // search this long between screen updates
  maxNodes: 400000,
};

const $ = (id) => document.getElementById(id);
const puzzleEl = $("puzzle");
const boardEl = $("board");
const statusEl = $("status");
const solveEl = $("solve");
const hintEl = $("hint");
const checkEl = $("check");
const answersEl = $("answers");
const answerLabelEl = $("answer-label");
const keyEl = $("key");
const allowSelfEl = $("allow-self");
const lengthEl = $("length");

/* ---------- state ---------- */

let state = {
  text: "",       // the puzzle as typed
  guesses: {},    // cipher letter -> plain letter, typed in (or from a hint)
  solved: {},     // cipher letter -> plain letter, filled in by Solve
  answerKey: "",  // for an example puzzle: the real key, for Check and Hint
  allowSelf: false,
};
let dict = null;
let answers = [];       // the solver's answers for the current letters: [{ key, cost }]
let answerIndex = 0;
let complete = true;    // whether the last search looked at everything
let solving = null;     // { stop, started, nodes } while a search runs
let wrong = new Set();  // cipher letters Check found wrong
let message = "";       // a one-off note in the status line

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!saved || typeof saved !== "object") return;
    const letters = (map) => {
      const out = {};
      if (map && typeof map === "object") {
        for (const [c, p] of Object.entries(map)) if (/^[A-Z]$/.test(c) && /^[a-z]$/.test(p)) out[c] = p;
      }
      return out;
    };
    state = {
      text: typeof saved.text === "string" ? saved.text.slice(0, 2000) : "",
      guesses: letters(saved.guesses),
      solved: letters(saved.solved),
      answerKey: typeof saved.answerKey === "string" && /^[a-z]{26}$/.test(saved.answerKey) ? saved.answerKey : "",
      allowSelf: saved.allowSelf === true,
    };
  } catch (e) { /* a broken save: start fresh */ }
}

function save() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* private mode */ }
}

const letterOf = (c) => state.guesses[c] || state.solved[c] || "";
const lettersIn = () => [...new Set(C.clean(state.text).replace(/[^A-Z]/g, ""))];
const currentKey = () => {
  const key = C.BLANK_KEY.split("");
  for (const c of C.ALPHABET) if (letterOf(c)) key[C.ALPHABET.indexOf(c)] = letterOf(c);
  return key.join("");
};

/* ---------- the board ---------- */

/** Lay out the puzzle as tiles: a box for the answer over each cipher letter. */
function buildBoard() {
  boardEl.textContent = "";
  const text = C.clean(state.text);
  for (const chunk of text.split(/\s+/)) {
    if (!chunk) continue;
    const word = document.createElement("div");
    word.className = "word";
    for (const ch of chunk) {
      const tile = document.createElement("div");
      if (ch >= "A" && ch <= "Z") {
        tile.className = "tile";
        const input = document.createElement("input");
        input.className = "plain";
        input.dataset.c = ch;
        input.maxLength = 2;
        input.autocomplete = "off";
        input.spellcheck = false;
        input.setAttribute("autocapitalize", "characters");
        input.setAttribute("aria-label", "Letter " + ch);
        const cipher = document.createElement("span");
        cipher.className = "cipher";
        cipher.textContent = ch;
        tile.append(input, cipher);
      } else {
        tile.className = "tile punct";
        tile.textContent = ch;
      }
      word.appendChild(tile);
    }
    boardEl.appendChild(word);
  }
  buildKey();
}

/** The key: every cipher letter, how often it appears, and what it stands for. */
function buildKey() {
  keyEl.textContent = "";
  const counts = C.letterCounts(state.text);
  C.ALPHABET.split("").forEach((c, i) => {
    const cell = document.createElement("div");
    cell.className = "key-cell" + (counts[i] ? "" : " absent");
    const head = document.createElement("span");
    head.className = "cipher";
    head.textContent = c;
    const count = document.createElement("span");
    count.className = "count";
    count.textContent = counts[i] || "";
    cell.append(head);
    if (counts[i]) {
      const input = document.createElement("input");
      input.className = "plain";
      input.dataset.c = c;
      input.maxLength = 2;
      input.autocomplete = "off";
      input.setAttribute("autocapitalize", "characters");
      input.setAttribute("aria-label", "Letter " + c + ", appears " + counts[i] + " times");
      cell.append(input);
    } else {
      const gap = document.createElement("span");
      gap.className = "plain none";
      cell.append(gap);
    }
    cell.append(count);
    keyEl.appendChild(cell);
  });
}

/** Show the letters, and anything that breaks the rules. */
function render() {
  const key = currentKey();
  const clashes = C.clashes(key);
  const selves = state.allowSelf ? [] : C.selfMapped(key);
  for (const input of document.querySelectorAll("input.plain")) {
    const c = input.dataset.c;
    const p = letterOf(c);
    if (input.value !== p.toUpperCase()) input.value = p.toUpperCase();
    input.classList.toggle("solver", !state.guesses[c] && !!state.solved[c]);
    input.classList.toggle("clash", !!p && clashes.has(p));
    input.classList.toggle("self", selves.includes(c));
    input.classList.toggle("wrong", wrong.has(c));
  }

  const letters = lettersIn();
  const filled = letters.filter((c) => letterOf(c)).length;
  const done = !!state.answerKey && letters.length > 0 &&
    letters.every((c) => letterOf(c) === state.answerKey[C.ALPHABET.indexOf(c)]);
  let text;
  if (!dict) text = message || "Loading words…";
  else if (solving) text = "Thinking… (" + solving.nodes.toLocaleString() + " steps)";
  else if (!letters.length) text = "Type or paste a puzzle above, or tap New example.";
  else if (message) text = message;
  else if (clashes.size) text = "Two letters can't stand for the same letter: " + [...clashes].join(", ").toUpperCase() + ".";
  else if (selves.length) text = "By the usual rules no letter stands for itself: " + selves.join(", ") + ".";
  else if (done) text = "Solved!";
  else text = filled + " of " + letters.length + " letters filled in.";
  statusEl.textContent = text;
  statusEl.className = "status" + (done && !message ? " done" : clashes.size || selves.length ? " warn" : "");

  solveEl.textContent = solving ? "Stop" : "Solve";
  solveEl.disabled = !dict || (!letters.length && !solving);
  hintEl.disabled = !dict || !letters.length || !!solving || done;
  checkEl.hidden = !state.answerKey;
  checkEl.disabled = !!solving;
  allowSelfEl.checked = state.allowSelf;

  answersEl.hidden = answers.length < 2 || !!solving;
  if (answers.length) {
    answerLabelEl.textContent = "Answer " + (answerIndex + 1) + " of " + answers.length +
      (answerIndex === 0 ? " (likeliest)" : "") + (complete ? "" : " · stopped early");
  }
}

/* ---------- changing letters ---------- */

/** Forget the solver's answers: the letters they were for have changed. */
function dropAnswers() {
  answers = [];
  answerIndex = 0;
}

function setLetter(c, p) {
  message = "";
  wrong.delete(c);
  if (p) {
    state.guesses[c] = p;
    delete state.solved[c];
    // A solver letter that now clashes with this one gives way.
    for (const [sc, sp] of Object.entries(state.solved)) if (sp === p) delete state.solved[sc];
  } else {
    delete state.guesses[c];
    delete state.solved[c];
  }
  dropAnswers();
  save();
  render();
}

/** Move to the next box that still needs a letter. */
function focusNext(from) {
  const inputs = [...boardEl.querySelectorAll("input.plain")];
  const start = inputs.indexOf(from);
  if (start < 0) return;
  for (let k = 1; k <= inputs.length; k++) {
    const next = inputs[(start + k) % inputs.length];
    if (!letterOf(next.dataset.c)) { next.focus(); return; }
  }
}

function onLetterInput(e) {
  const input = e.target;
  if (!input.matches("input.plain")) return;
  const typed = input.value.replace(/[^a-z]/gi, "");
  const p = typed ? typed[typed.length - 1].toLowerCase() : "";
  setLetter(input.dataset.c, p);
  if (p && input.closest("#board")) focusNext(input);
}

function onLetterKey(e) {
  const input = e.target;
  if (!input.matches("input.plain")) return;
  const inputs = [...input.closest(".board, .key-grid").querySelectorAll("input.plain")];
  const i = inputs.indexOf(input);
  if (e.key === "ArrowRight" && i < inputs.length - 1) { e.preventDefault(); inputs[i + 1].focus(); }
  else if (e.key === "ArrowLeft" && i > 0) { e.preventDefault(); inputs[i - 1].focus(); }
  else if (e.key === "Backspace" && !input.value && i > 0) { e.preventDefault(); inputs[i - 1].focus(); }
}

/* ---------- solving ---------- */

/**
 * Search in short slices so the page keeps responding. `then` gets the
 * answers; with none given, the likeliest answer fills the board.
 */
function solve(then) {
  if (solving) { solving.stop = true; return; }
  if (!dict) return;
  message = "";
  const fixed = { ...state.guesses };
  const key = C.keyFrom(fixed);
  if (C.clashes(key).size || (!state.allowSelf && C.selfMapped(key).length)) {
    message = "Fix the letters marked in red first.";
    return render();
  }
  const text = state.text;
  const run = { stop: false, started: performance.now(), nodes: 0 };
  solving = run;
  const steps = C.solveSteps(text, {
    dict, fixed, allowSelf: state.allowSelf, maxNodes: limits.maxNodes,
    shouldStop: () => run.stop || performance.now() - run.started > limits.solveMs,
  });
  render();
  const slice = () => {
    const until = performance.now() + limits.sliceMs;
    let step;
    try {
      do { step = steps.next(); } while (!step.done && performance.now() < until);
    } catch (err) {
      step = { done: true, value: { solutions: [], complete: false, error: "failed" } };
    }
    if (!step.done) {
      run.nodes = step.value.nodes;
      render();
      return void setTimeout(slice, 0);
    }
    solving = null;
    const result = step.value;
    answers = result.solutions || [];
    complete = !!result.complete;
    answerIndex = 0;
    if (then) then(result);
    else if (answers.length) showAnswer(0);
    else {
      message = result.error === "failed" ? "Something went wrong while solving." : "No answer found with these letters.";
      render();
    }
  };
  setTimeout(slice, 0);
}

/** Fill the board with one of the answers; letters typed in stay as they are. */
function showAnswer(i) {
  if (!answers.length) return;
  answerIndex = (i + answers.length) % answers.length;
  const key = answers[answerIndex].key;
  state.solved = {};
  for (const c of lettersIn()) {
    const p = key[C.ALPHABET.indexOf(c)];
    if (!state.guesses[c] && p && p !== ".") state.solved[c] = p;
  }
  wrong.clear();
  message = "";
  save();
  render();
}

/** Give away one letter: the most used one that isn't right yet. */
function hint() {
  const reveal = (key) => {
    const counts = C.letterCounts(state.text);
    const open = lettersIn().filter((c) => {
      const right = key[C.ALPHABET.indexOf(c)];
      return right && right !== "." && state.guesses[c] !== right;
    });
    if (!open.length) { message = "No more hints: every letter is already right."; return render(); }
    open.sort((a, b) => counts[C.ALPHABET.indexOf(b)] - counts[C.ALPHABET.indexOf(a)]);
    const c = open[0];
    const p = key[C.ALPHABET.indexOf(c)];
    // The hinted letter can't stand for anything else.
    for (const [gc, gp] of Object.entries(state.guesses)) if (gp === p && gc !== c) delete state.guesses[gc];
    setLetter(c, p);
    message = "Hint: " + c + " stands for " + p.toUpperCase() + ".";
    render();
  };
  if (state.answerKey) return reveal(state.answerKey);
  if (answers.length) return reveal(answers[answerIndex].key);
  solve((result) => {
    if (result.solutions && result.solutions.length) reveal(result.solutions[0].key);
    else { message = "No answer found to take a hint from."; render(); }
  });
}

/** For an example puzzle: mark the letters that are wrong. */
function check() {
  if (!state.answerKey) return;
  wrong = new Set(lettersIn().filter((c) => letterOf(c) && letterOf(c) !== state.answerKey[C.ALPHABET.indexOf(c)]));
  const letters = lettersIn();
  const filled = letters.filter((c) => letterOf(c)).length;
  if (wrong.size) message = wrong.size + (wrong.size === 1 ? " letter is" : " letters are") + " wrong.";
  else if (filled < letters.length) message = "So far so good: no wrong letters.";
  else message = "";
  render();
}

/* ---------- puzzles ---------- */

function setPuzzle(text, answerKey = "") {
  state.text = text;
  state.guesses = {};
  state.solved = {};
  state.answerKey = answerKey;
  puzzleEl.value = text;
  wrong.clear();
  message = "";
  dropAnswers();
  save();
  buildBoard();
  render();
}

let lastQuote = null;

/** A saying, scrambled with a random key in which no letter stands for itself. */
function newExample() {
  if (solving) return;
  const size = (q) => (q.text + q.by).replace(/[^a-z]/gi, "").length;
  const pick = W.QUOTES.filter((q) => lengthEl.value === "short" ? size(q) <= 40
    : lengthEl.value === "long" ? size(q) >= 60 : true);
  let quote;
  do { quote = pick[Math.floor(Math.random() * pick.length)]; }
  while (pick.length > 1 && quote === lastQuote);
  lastQuote = quote;
  const plain = quote.text + (quote.by ? " — " + quote.by : "");
  const key = C.randomKey();
  setPuzzle(C.encrypt(plain, key).toUpperCase(), key);
}

/* ---------- start ---------- */

load();
puzzleEl.value = state.text;
buildBoard();
render();

puzzleEl.addEventListener("input", () => {
  if (solving) solving.stop = true;
  state.text = puzzleEl.value;
  state.answerKey = ""; // the puzzle changed, so the example's answer no longer fits
  state.solved = {};
  wrong.clear();
  message = "";
  dropAnswers();
  save();
  buildBoard();
  render();
});
for (const el of [boardEl, keyEl]) {
  el.addEventListener("input", onLetterInput);
  el.addEventListener("keydown", onLetterKey);
  el.addEventListener("focusin", (e) => { if (e.target.matches("input.plain")) e.target.select(); });
}
solveEl.addEventListener("click", () => solve());
hintEl.addEventListener("click", hint);
checkEl.addEventListener("click", check);
$("clear-letters").addEventListener("click", () => {
  if (solving) solving.stop = true;
  state.guesses = {};
  state.solved = {};
  wrong.clear();
  message = "";
  dropAnswers();
  save();
  render();
});
$("clear-puzzle").addEventListener("click", () => { if (solving) solving.stop = true; setPuzzle(""); });
$("example").addEventListener("click", newExample);
$("prev").addEventListener("click", () => showAnswer(answerIndex - 1));
$("next").addEventListener("click", () => showAnswer(answerIndex + 1));
allowSelfEl.addEventListener("change", () => {
  state.allowSelf = allowSelfEl.checked;
  dropAnswers();
  message = "";
  save();
  render();
});

// Unpacking the word lists takes a moment: let the page show first.
setTimeout(() => {
  try {
    dict = C.buildDictionary({
      all: C.decompress(window.CRYPTOGRAM_WORDS_ALL),
      ranked: window.CRYPTOGRAM_WORDS_RANKED.split(" "),
      contractions: W.CONTRACTIONS,
      pairs: W.PAIRS,
    });
  } catch (e) {
    message = "The word lists didn't load, so Solve and Hint can't work.";
  }
  render();
}, 30);

window.CryptogramApp = {
  limits, solve, hint, check, showAnswer, newExample, setPuzzle,
  get state() { return state; },
  get dict() { return dict; },
  get answers() { return answers; },
  get answerIndex() { return answerIndex; },
  get solving() { return !!solving; },
  get complete() { return complete; },
  get wrong() { return wrong; },
  get message() { return message; },
};
