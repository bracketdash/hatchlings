const addButtons = document.querySelectorAll(".add-button");

const controlFunctions = {
  increase: ({ target }) => {
    const span = target.parentNode.querySelector("span");
    const newValue = parseInt(span.innerHTML, 10) + 1;
    if (newValue === 6) {
      target.classList.add("hidden");
    } else if (newValue === 2) {
      target.parentNode.querySelector(".decrease").classList.remove("hidden");
    }
    if (newValue < 7) {
      span.innerHTML = newValue;
    }
  },
  decrease: ({ target }) => {
    const span = target.parentNode.querySelector("span");
    const newValue = parseInt(span.innerHTML, 10) - 1;
    if (newValue === 1) {
      target.classList.add("hidden");
    } else if (newValue === 5) {
      target.parentNode.querySelector(".increase").classList.remove("hidden");
    }
    if (newValue > 0) {
      span.innerHTML = newValue;
    }
  },
  remove: ({ target }) => {
    target.parentNode.classList.add("removing");
    setTimeout(() => {
      target.parentNode.remove();
    }, 400);
  },
};

function registerControl(die, control) {
  die.querySelector(`.${control}`).addEventListener("click", controlFunctions[control]);
}

function handleClickAddButton({ target }) {
  const row = target.closest(".row");
  const randomValue = HLDice.roll(); // 1 to 6, logic/dice.js
  // Add just the new die: rebuilding the row would bring back one that's still fading out.
  row.querySelector(".dice").insertAdjacentHTML("beforeend", `
    <div>
      <span>${randomValue}</span>
      <button type="button" class="hl-plain increase${randomValue > 5 ? " hidden" : ""}" title="Up one" aria-label="Up one">+</button>
      <button type="button" class="hl-plain remove" title="Remove" aria-label="Remove">&times;</button>
      <button type="button" class="hl-plain decrease${randomValue < 2 ? " hidden" : ""}" title="Down one" aria-label="Down one">&minus;</button>
    </div>
  `);
  const die = row.querySelector(".dice").lastElementChild;
  registerControl(die, "increase");
  registerControl(die, "decrease");
  registerControl(die, "remove");
}

addButtons.forEach((addButton) => {
  addButton.addEventListener("click", handleClickAddButton);
});
