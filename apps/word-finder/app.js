const template = document.querySelector('input[name="template"]');
const length = document.querySelector('input[name="length"]');
const tray = document.querySelector('input[name="tray"]');

const lengthType = Array.from(
  document.querySelectorAll('input[name="lengthtype"]')
);

const trayType = Array.from(
  document.querySelectorAll('input[name="traytype"]')
);

const results = document.querySelector(".results");

let trie = null; // the word list as a flat trie (HLWords.compileTrie), once it has loaded

const MAX_WORDS = 100;

function displayWords() {
  let len = parseInt(length.value, 10);
  if (isNaN(len)) len = 0;
  // The search itself is in finder.js.
  const { words, more } = WordFinder.find(trie, {
    clues: template.value,
    length: len,
    lengthType: lengthType.find(({ checked }) => checked).value,
    letters: tray.value,
    lettersType: trayType.find(({ checked }) => checked).value,
    max: MAX_WORDS,
  });
  let markup = "";
  words.forEach((word) => {
    markup += `<div>${word}</div>`;
  });
  if (!words.length) {
    markup = '<p class="note">No words match.</p>';
  } else if (more) {
    markup += `<p class="note">Showing the first ${MAX_WORDS}. Add clues to narrow the list.</p>`;
  }
  results.innerHTML = markup;
}

function handleChangeTemplate() {
  const cleanValue = template.value.toLowerCase().replace(/[^a-z]/g, "?");
  if (template.value !== cleanValue) {
    template.value = cleanValue;
  }
  displayWords();
}

function handleChangeLength() {
  const cleanValue = length.value.replace(/[^0-9]/g, "");
  if (length.value !== cleanValue) {
    length.value = cleanValue;
  }
  if (cleanValue.length) {
    lengthfieldset.className = "open";
  } else {
    lengthfieldset.className = "closed";
  }
  displayWords();
}

function handleChangeTray() {
  const cleanValue = tray.value.toLowerCase().replace(/[^a-z]/g, "");
  if (tray.value !== cleanValue) {
    tray.value = cleanValue;
  }
  if (cleanValue.length) {
    trayfieldset.className = "open";
  } else {
    trayfieldset.className = "closed";
  }
  displayWords();
}

// "input" covers typing on any keyboard, pasting and autofill alike.
template.addEventListener("input", handleChangeTemplate);

length.addEventListener("input", handleChangeLength);

lengthType.forEach((input) => {
  input.addEventListener("change", displayWords);
});

tray.addEventListener("input", handleChangeTray);

trayType.forEach((input) => {
  input.addEventListener("change", displayWords);
});

setTimeout(() => {
  trie = HLWords.compileTrie(HLWords.packed("all"));
});
