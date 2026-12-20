const buttonMinus = document.getElementById("btn-minus");
const buttonPlus = document.getElementById("btn-plus");
const buttonCopy = document.getElementById("btn-copy");
const buttonClear = document.getElementById("btn-clear");
const STORAGE_KEY = "wordle";
const MAX_ROWS = 30;

const messageIncomplete = document.getElementById("msg-incomplete");
const messageUnavailable = document.getElementById("msg-unavailable");
const messageSuccess = document.getElementById("msg-success");

function getAISuggestion() {
  const history = [];
  let aiSuggestion = false;
  document.querySelectorAll(".row:not(.ai)").forEach((row) => {
    let word = "";
    const colors = [];
    row.querySelectorAll("input").forEach((input) => {
      word += input.value;
      colors.push(input.className || "gray");
    });
    history.push([word.toLowerCase(), colors]);
  });
  try {
    aiSuggestion = nextBestGuess(history);
  } catch (e) {
    console.error("Error from solver:", e);
  }
  return aiSuggestion;
}

function switchToMessage(whichOne) {
  messageIncomplete.classList.add("hidden");
  messageUnavailable.classList.add("hidden");
  messageSuccess.classList.add("hidden");
  if (whichOne) {
    switch (whichOne) {
      case "incomplete":
        messageIncomplete.classList.remove("hidden");
        break;
      case "unavailable":
        messageUnavailable.classList.remove("hidden");
        break;
      case "success":
        messageSuccess.classList.remove("hidden");
        break;
    }
  }
}

function resetAISuggestion() {
  document.querySelectorAll(".row.ai > .word > input").forEach((input) => {
    input.value = "";
  });
  buttonCopy.classList.add("disabled");
  buttonCopy.setAttribute("aria-disabled", "true");
  switchToMessage("incomplete");
}

function showAISuggestion(suggestion) {
  document.querySelectorAll(".row.ai input").forEach((input, index) => {
    input.value = suggestion[index];
  });
  buttonCopy.classList.remove("disabled");
  buttonCopy.removeAttribute("aria-disabled");
  switchToMessage(false);
}

function checkBoard() {
  save();
  const board = Array.from(document.querySelectorAll(".row:not(.ai) input"))
    .map((input) => input.value || "?")
    .join("");
  if (board.includes("?")) {
    if (board === "?????") {
      showAISuggestion("crate");
    } else {
      resetAISuggestion();
    }
    return;
  }
  if (
    Array.from(getLastRow().querySelectorAll("input")).every(
      (input) => input.className === "green"
    )
  ) {
    resetAISuggestion();
    switchToMessage("success");
    return;
  }
  const suggestion = getAISuggestion();
  if (suggestion) {
    showAISuggestion(suggestion);
  } else {
    resetAISuggestion();
    switchToMessage("unavailable");
  }
}

function handleClickColor() {
  const row = this.closest(".row");
  const column = this.parentElement;
  const columns = Array.from(row.querySelectorAll(".controls .column"));
  const columnIndex = columns.indexOf(column);
  const wordInputs = row.querySelectorAll(".word input");
  if (wordInputs[columnIndex]) {
    wordInputs[columnIndex].classList.remove("green", "yellow");
    if (this.classList[0] === "green" || this.classList[0] === "yellow") {
      wordInputs[columnIndex].classList.add(this.classList[0]);
    }
    checkBoard();
  }
}

function getNumRows() {
  return document.querySelectorAll(".row:not(.ai)").length;
}

function getLastRow() {
  const rows = document.querySelectorAll(".row:not(.ai)");
  return rows[rows.length - 1];
}

// Phone keyboards often send no usable key on keydown; the letter arrives as
// input instead. Keep one capital letter, and move on as typing does.
function handleInput(event) {
  const input = event.target;
  input.value = input.value.replace(/[^a-z]/gi, "").slice(-1).toUpperCase();
  const inputs = Array.from(input.closest(".row").querySelectorAll(".word input"));
  const i = inputs.indexOf(input);
  if (input.value && i < inputs.length - 1) inputs[i + 1].focus();
  checkBoard();
}

function addRowListeners() {
  const row = getLastRow();
  row.querySelectorAll("input").forEach((input) => {
    input.addEventListener("keydown", handleKeydown);
    input.addEventListener("input", handleInput);
  });
  row.querySelectorAll(".column").forEach((column) => {
    column.querySelectorAll("button").forEach((color) => {
      color.addEventListener("click", handleClickColor);
    });
  });
}

function removeRowListeners() {
  const row = getLastRow();
  row.querySelectorAll("input").forEach((input) => {
    input.removeEventListener("keydown", handleKeydown);
    input.removeEventListener("input", handleInput);
  });
  row.querySelectorAll(".column").forEach((column) => {
    column.querySelectorAll("button").forEach((color) => {
      color.removeEventListener("click", handleClickColor);
    });
  });
}

function handleClickMinus() {
  if (getNumRows() === 1) {
    return;
  }
  removeRowListeners();
  getLastRow().remove();
  if (getNumRows() === 1) {
    buttonMinus.classList.remove("minus");
    buttonMinus.classList.add("disabled");
    buttonMinus.setAttribute("aria-disabled", "true");
  }
  checkBoard();
  getLastRow().querySelector("input:last-child").focus();
}

function handleClickPlus() {
  const original = getLastRow();
  const clone = original.cloneNode(true);
  original.parentNode.insertBefore(clone, original.nextSibling);
  clone.querySelectorAll("input").forEach((input) => {
    input.classList.remove("yellow");
    if (input.className !== "green") {
      input.value = "";
    }
  });
  addRowListeners();
  resetAISuggestion();
  save();
  if (getNumRows() > 1) {
    buttonMinus.classList.remove("disabled");
    buttonMinus.removeAttribute("aria-disabled");
    buttonMinus.classList.add("minus");
  }
  getLastRow().querySelector("input").focus();
}

function handleClickCopy() {
  const aiSuggestion = Array.from(
    document.querySelectorAll(".row.ai > .word > input")
  )
    .map((input) => input.value)
    .join("");
  if (aiSuggestion.length !== 5) {
    return;
  }
  const lastRowWord = Array.from(getLastRow().querySelectorAll("input"))
    .map((input) => input.value)
    .join("");
  if (lastRowWord.length) {
    handleClickPlus();
  } else {
    resetAISuggestion();
  }
  getLastRow()
    .querySelectorAll("input")
    .forEach((input, index) => {
      input.value = aiSuggestion[index];
    });
  checkBoard();
}

/* ---------- saving: the guesses and their colors ---------- */

/** The guesses as they stand: each row's five letters ("" for a blank) and colors ("green", "yellow" or "" for gray). */
function readRows() {
  return Array.from(document.querySelectorAll(".row:not(.ai)")).map((row) => {
    const inputs = Array.from(row.querySelectorAll(".word input"));
    return {
      letters: inputs.map((input) => input.value.toUpperCase()),
      colors: inputs.map((input) => (input.className === "green" || input.className === "yellow" ? input.className : "")),
    };
  });
}

function save() {
  HLStore.write(STORAGE_KEY, { rows: readRows() }); // private mode: carry on
}

/** A save made safe: at least one row, each of five letters or blanks and five colors. */
function normalize(saved) {
  const rows = saved && typeof saved === "object" && Array.isArray(saved.rows) ? saved.rows.slice(0, MAX_ROWS) : [];
  const clean = rows.map((row) => {
    const r = row && typeof row === "object" ? row : {};
    const letters = Array.isArray(r.letters) ? r.letters : [];
    const colors = Array.isArray(r.colors) ? r.colors : [];
    return {
      letters: Array.from({ length: 5 }, (_, i) => (typeof letters[i] === "string" && /^[a-z]$/i.test(letters[i]) ? letters[i].toUpperCase() : "")),
      colors: Array.from({ length: 5 }, (_, i) => (colors[i] === "green" || colors[i] === "yellow" ? colors[i] : "")),
    };
  });
  return clean.length ? clean : [{ letters: ["", "", "", "", ""], colors: ["", "", "", "", ""] }];
}

/** Put the rows on the board, replacing what's there. */
function showRows(rows) {
  while (getNumRows() > 1) handleClickMinus();
  rows.forEach((row, r) => {
    if (r) handleClickPlus();
    getLastRow().querySelectorAll(".word input").forEach((input, i) => {
      input.value = row.letters[i];
      input.className = row.colors[i];
    });
  });
  checkBoard();
}

/** Clear: one empty row, nothing saved but that. */
function handleClickClear() {
  showRows(normalize(null));
  getLastRow().querySelector("input").focus();
}

buttonMinus.addEventListener("click", handleClickMinus);
buttonPlus.addEventListener("click", handleClickPlus);
buttonCopy.addEventListener("click", handleClickCopy);
buttonClear.addEventListener("click", handleClickClear);

addRowListeners();
showRows(normalize(HLStore.read(STORAGE_KEY))); // a broken save starts fresh
getLastRow().querySelector("input").focus();
