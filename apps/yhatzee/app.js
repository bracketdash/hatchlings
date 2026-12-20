const dice = Array.from(document.querySelectorAll(".dice > input"));
const used = document.querySelector(".used");
const suggestion = document.querySelector(".suggestion");
const yourCombos = document.querySelector(".your-combos");
const startOver = document.querySelector("#start-over");
const STORAGE_KEY = "yhatzee";

/** A saved card, or a fresh one: the five dice (0 for an empty one) and which combos are used. */
function normalize(s) {
  const ok = (list, length, good) => s && Array.isArray(list) && list.length === length && list.every(good);
  return {
    dice: ok(s && s.dice, 5, (v) => Number.isInteger(v) && v >= 0 && v <= 6) ? s.dice.slice() : [0, 0, 0, 0, 0],
    used: ok(s && s.used, pointCombos.length, (v) => typeof v === "boolean") ? s.used.slice() : new Array(pointCombos.length).fill(false),
  };
}

/** What's on the page now, to save. */
function current() {
  return {
    dice: dice.map(({ value }) => Number(value) || 0),
    used: [...used.querySelectorAll("label > input")].map((box) => box.checked),
  };
}

function save() {
  HLStore.write(STORAGE_KEY, current()); // private mode: carry on
}

/** Put a card on the page. */
function show(card) {
  dice.forEach((input, i) => { input.value = card.dice[i] || ""; });
  used.querySelectorAll("label > input").forEach((box, i) => { box.checked = card.used[i]; });
  checkBoard();
}

function checkBoard() {
  save();
  const state = current();
  startOver.disabled = !state.dice.some(Boolean) && !state.used.some(Boolean);
  const diceArr = [];
  dice.forEach(({ value }) => {
    if (value) {
      diceArr.push(parseInt(value, 10));
    }
  });
  if (diceArr.length !== 5) {
    suggestion.innerHTML = "Enter all five dice for a suggestion.";
    suggestion.classList.add("no-suggestion");
    yourCombos.classList.add("hidden");
    return;
  }
  const usedCombos = [];
  used.querySelectorAll("label > input").forEach((usedCombo) => {
    if (usedCombo.checked) {
      usedCombos.push(parseInt(usedCombo.id.replace("combo-used-", ""), 10));
    }
  });
  suggestion.classList.remove("no-suggestion");
  yourCombos.classList.remove("hidden");
  const { combos, message } = getSuggestion(diceArr, usedCombos);
  yourCombos.querySelector("tbody").innerHTML = combos
    .map(
      ({ name, points, max }) =>
        `<tr><td>${name}</td><td>${points}</td><td>${max}</td></tr>`
    )
    .join("");
  suggestion.innerHTML = message;
}

function generateUsedOptions() {
  used.innerHTML = pointCombos
    .map(
      ({ name }, index) =>
        `<label><input type="checkbox" id="combo-used-${index}" /> ${name}</label>`
    )
    .join("");
  used.addEventListener("change", checkBoard);
}

function handleKeydown(event) {
  const input = event.target;
  const currentIndex = dice.indexOf(input);
  const isLastInput = currentIndex === 4;
  const isFirstInput = currentIndex === 0;
  const isEmpty = input.value === "";
  const controlKeys = [
    "ArrowRight",
    "ArrowLeft",
    "Backspace",
    "Delete",
    "Enter",
  ];
  if (controlKeys.includes(event.key) || event.key.length === 1) {
    event.preventDefault();
  }
  const asNumber = parseInt(event.key);
  if (!isNaN(asNumber) && asNumber > 0 && asNumber < 7) {
    input.value = event.key;
    if (!isLastInput) {
      dice[currentIndex + 1].focus();
    }
    checkBoard();
  } else if (controlKeys.includes(event.key)) {
    switch (event.key) {
      case "ArrowRight":
        if (!isLastInput) {
          dice[currentIndex + 1].focus();
        }
        break;
      case "ArrowLeft":
        if (!isFirstInput) {
          dice[currentIndex - 1].focus();
        }
        break;
      case "Backspace":
        if (isEmpty) {
          if (!isFirstInput) {
            const prevInput = dice[currentIndex - 1];
            prevInput.value = "";
            dice[currentIndex - 1].focus();
          }
        } else {
          input.value = "";
        }
        checkBoard();
        break;
      case "Delete":
        input.value = "";
        if (!isLastInput) {
          dice[currentIndex + 1].focus();
        }
        checkBoard();
        break;
    }
  }
}

generateUsedOptions();

// Phone keyboards often send no usable key on keydown; the digit arrives as
// input instead. Keep just one die face (1 to 6), and move on as typing does.
function handleInput(event) {
  const input = event.target;
  const faces = input.value.replace(/[^1-6]/g, "");
  input.value = faces.slice(-1);
  const i = dice.indexOf(input);
  if (input.value && i < 4) dice[i + 1].focus();
  checkBoard();
}

dice.forEach((input) => {
  input.addEventListener("keydown", handleKeydown);
  input.addEventListener("input", handleInput);
});

startOver.addEventListener("click", () => {
  show(normalize(null));
  dice[0].focus();
});

show(normalize(HLStore.read(STORAGE_KEY)));
// Ready for the next die: the first empty one, or the first if all five are in.
(dice.find((input) => !input.value) || dice[0]).focus();
