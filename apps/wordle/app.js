const buttonMinus = document.getElementById("btn-minus");
const buttonPlus = document.getElementById("btn-plus");
const buttonCopy = document.getElementById("btn-copy");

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

buttonMinus.addEventListener("click", handleClickMinus);
buttonPlus.addEventListener("click", handleClickPlus);
buttonCopy.addEventListener("click", handleClickCopy);

addRowListeners();
getLastRow().querySelector("input").focus();
