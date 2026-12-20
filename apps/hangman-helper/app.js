const H = window.HangmanSolver;
const P = window.HangmanPuzzles;
const boardTextarea = document.querySelector("textarea");
const lettersBox = document.querySelector(".letters");

const alphabet = H.LETTERS.split("");
const STORAGE_KEY = "hangman";

const CROSSED = "crossed-off";
const ONBOARD = "on-board";
const SUGGESTED = "suggested";

let dict = null;
let advice = null; // the solver's last answer, for the tests

renderLetters();
restore();

boardTextarea.addEventListener("input", handleBoardChange);
document.getElementById("random").addEventListener("click", fillRandom);
document.getElementById("clear").addEventListener("click", startOver);

// Unpacking the word lists takes a moment: let the page show first.
setTimeout(() => {
  dict = H.buildDictionary({
    all: HLWords.list("all"),
    ranked: HLWords.list("ranked"),
    contractions: H.CONTRACTIONS,
  });
  checkBoard();
}, 5);

/** Show each open letter's chance of being somewhere on the board, and suggest the best guess. */
function checkBoard() {
  save();
  const letterBoxes = Array.from(lettersBox.children);
  const crossed = [];
  letterBoxes.forEach((letterbox, index) => {
    letterbox.classList.remove(SUGGESTED);
    letterbox.querySelector(".probability").innerHTML = "-";
    if (letterbox.classList.contains(CROSSED)) crossed.push(alphabet[index]);
  });
  advice = null;
  if (!dict || !boardTextarea.value.includes("?")) return labelLetters();
  advice = H.analyze(dict, boardTextarea.value, crossed);
  alphabet.forEach((letter, index) => {
    const odds = advice.letters[letter];
    if (!odds || odds.p < 0.0005) return;
    letterBoxes[index].querySelector(".probability").innerHTML = (odds.p * 100).toFixed(1) + "%";
  });
  if (advice.best) letterBoxes[alphabet.indexOf(advice.best)].classList.add(SUGGESTED);
  labelLetters();
}

/** Say what each letter key shows: crossed off (pressed), on the board, its chance, the pick. */
function labelLetters() {
  Array.from(lettersBox.children).forEach((letterbox, index) => {
    const letter = alphabet[index].toUpperCase();
    const crossed = letterbox.classList.contains(CROSSED);
    const onBoard = letterbox.classList.contains(ONBOARD);
    const odds = letterbox.querySelector(".probability").textContent;
    letterbox.setAttribute("aria-pressed", crossed);
    letterbox.setAttribute("aria-label", onBoard ? `${letter}, on the board`
      : crossed ? `${letter}, crossed off`
      : `${letter}${odds !== "-" ? `, ${odds}` : ""}${letterbox.classList.contains(SUGGESTED) ? ", best guess" : ""}`);
  });
}

function handleClickLetter({ target }) {
  const letterbox = target.closest(".letterbox");
  if (letterbox.classList.contains(ONBOARD)) return;
  letterbox.classList.toggle(CROSSED);
  checkBoard();
}

function handleBoardChange() {
  const uppercased = boardTextarea.value.toUpperCase().replace(/_/g, "?");
  if (boardTextarea.value !== uppercased) {
    const at = boardTextarea.selectionStart;
    boardTextarea.value = uppercased;
    boardTextarea.setSelectionRange(at, at);
  }
  const letterBoxes = Array.from(lettersBox.children);
  alphabet.forEach((letter, index) => {
    if (uppercased.includes(letter.toUpperCase())) {
      letterBoxes[index].classList.add(ONBOARD);
      letterBoxes[index].classList.remove(CROSSED);
    } else {
      letterBoxes[index].classList.remove(ONBOARD);
    }
  });
  checkBoard();
}

function renderLetters() {
  let markup = "";
  alphabet.forEach((letter) => {
    markup += `<button type="button" class="letterbox"><span class="letter">${letter}</span><span class="probability">-</span></button>`;
  });
  lettersBox.innerHTML = markup;
  Array.from(lettersBox.children).forEach((letterbox) => {
    letterbox.addEventListener("click", handleClickLetter);
  });
  labelLetters();
}

let lastPuzzle = null;

/** Fill in a saying part way through a game: some letters showing, some crossed off. */
function fillRandom(event) {
  if (event) event.preventDefault(); // the link sits inside the board's label
  const puzzle = HLRandom.another(P.PUZZLES, lastPuzzle);
  lastPuzzle = puzzle;
  boardTextarea.value = P.board(puzzle);
  Array.from(lettersBox.children).forEach((letterbox, index) => {
    letterbox.classList.toggle(CROSSED, puzzle.missed.includes(alphabet[index].toUpperCase()));
  });
  handleBoardChange();
}

/** Start over: an empty board, nothing crossed off. */
function startOver(event) {
  if (event) event.preventDefault(); // the link sits inside the board's label
  boardTextarea.value = "";
  Array.from(lettersBox.children).forEach((letterbox) => letterbox.classList.remove(CROSSED));
  handleBoardChange();
  boardTextarea.focus();
}

/* ---------- saving: the board and the letters crossed off ---------- */

function save() {
  const crossed = alphabet.filter((letter, index) => lettersBox.children[index].classList.contains(CROSSED));
  HLStore.write(STORAGE_KEY, { board: boardTextarea.value, crossed: crossed.join("").toUpperCase() }); // private mode: carry on
}

/** A save made safe: a board of at most 60 characters, and the letters crossed off. */
function normalize(saved) {
  const s = saved && typeof saved === "object" ? saved : {};
  return {
    board: typeof s.board === "string" ? s.board.toUpperCase().replace(/_/g, "?").slice(0, 60) : "",
    crossed: typeof s.crossed === "string" ? s.crossed.toLowerCase() : "",
  };
}

function restore() {
  const { board, crossed } = normalize(HLStore.read(STORAGE_KEY)); // a broken save starts fresh
  boardTextarea.value = board;
  Array.from(lettersBox.children).forEach((letterbox, index) => {
    letterbox.classList.toggle(CROSSED, crossed.includes(alphabet[index]));
  });
  handleBoardChange(); // letters on the board can't be crossed off
}

window.HangmanApp = {
  checkBoard,
  fillRandom,
  get dict() { return dict; },
  get advice() { return advice; },
};
