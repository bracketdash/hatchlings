/* Dice Sandbox: rows of colored dice to roll, nudge and take away.
   The tray is saved, with an undo history, under one key. */
const STORAGE_KEY = "dicesandbox";
const HISTORY_LIMIT = 200;
const COLORS = ["yellow", "blue", "pink", "black"];

const rows = Object.fromEntries(COLORS.map((color) => [color, document.querySelector(`.row.${color}`)]));
const undoButton = document.querySelector("#undo");
const clearButton = document.querySelector("#clear");

/** A saved tray, or an empty one: each color's faces, 1 to 6, in order. */
function normalize(s) {
  const tray = {};
  COLORS.forEach((color) => {
    const list = s && s[color];
    tray[color] = Array.isArray(list) ? list.filter((v) => Number.isInteger(v) && v >= 1 && v <= 6) : [];
  });
  return tray;
}

let history = HLStore.history(HISTORY_LIMIT);

/** The tray as it is on the page; a die fading out after × is gone already. */
function current() {
  const tray = {};
  COLORS.forEach((color) => {
    tray[color] = [...rows[color].querySelectorAll(".dice > div:not(.removing) > span")].map((span) => Number(span.textContent));
  });
  return tray;
}

const isEmpty = (tray) => COLORS.every((color) => !tray[color].length);

/** Keep the tray as it is now, for Undo: call it before each change. */
function remember() {
  history.push(current());
}

/** After each change: the buttons, and the save. */
function update() {
  const tray = current();
  undoButton.disabled = !history.canUndo();
  clearButton.disabled = isEmpty(tray);
  HLStore.write(STORAGE_KEY, { tray, history: history.list }, { shrink: () => history.halve() }); // private mode: carry on
}

// The die's small buttons draw their symbols, so they sit dead center (a typed + or − sits on the baseline).
const SYMBOL = {
  increase: '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M1.5 5h7M5 1.5v7" /></svg>',
  remove: '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M2 2l6 6M8 2l-6 6" /></svg>',
  decrease: '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M1.5 5h7" /></svg>',
};

/** Show `value` on a die: a 6 has no +, and a 1 has no −. */
function setFace(die, value) {
  die.querySelector("span").textContent = value;
  die.querySelector(".increase").classList.toggle("hidden", value > 5);
  die.querySelector(".decrease").classList.toggle("hidden", value < 2);
}

/** Add a die to the end of a row. Just the new one: rebuilding the row would bring back one that's still fading out. */
function addDie(color, value) {
  rows[color].querySelector(".dice").insertAdjacentHTML("beforeend", `
    <div>
      <span></span>
      <button type="button" class="hl-plain increase" title="Up one" aria-label="Up one">${SYMBOL.increase}</button>
      <button type="button" class="hl-plain remove" title="Remove" aria-label="Remove">${SYMBOL.remove}</button>
      <button type="button" class="hl-plain decrease" title="Down one" aria-label="Down one">${SYMBOL.decrease}</button>
    </div>
  `);
  setFace(rows[color].querySelector(".dice").lastElementChild, value);
}

/** Lay out a whole tray, as after a reload or Undo. */
function show(tray) {
  COLORS.forEach((color) => {
    rows[color].querySelector(".dice").textContent = "";
    tray[color].forEach((value) => addDie(color, value));
  });
}

COLORS.forEach((color) => {
  rows[color].querySelector(".add-button").addEventListener("click", () => {
    remember();
    addDie(color, HLDice.roll()); // 1 to 6, logic/dice.js
    update();
  });
  // A die's buttons, by delegation, so dice laid out later work too.
  rows[color].querySelector(".dice").addEventListener("click", (event) => {
    const button = event.target.closest("button");
    const die = button && button.parentNode;
    if (!die || die.classList.contains("removing")) return;
    const value = Number(die.querySelector("span").textContent);
    if (button.classList.contains("remove")) {
      remember();
      die.classList.add("removing");
      setTimeout(() => die.remove(), 400);
    } else {
      const next = value + (button.classList.contains("increase") ? 1 : -1);
      if (next < 1 || next > 6) return;
      remember();
      setFace(die, next);
    }
    update();
  });
});

undoButton.addEventListener("click", () => {
  if (!history.canUndo()) return;
  show(normalize(history.undo()));
  update();
});

clearButton.addEventListener("click", () => {
  if (isEmpty(current())) return;
  remember();
  show(normalize(null));
  update();
});

const saved = HLStore.read(STORAGE_KEY);
if (saved && typeof saved === "object") {
  show(normalize(saved.tray));
  history = HLStore.history(HISTORY_LIMIT, saved.history, normalize);
}
update();
