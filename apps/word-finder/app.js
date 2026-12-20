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
const moreButton = document.getElementById("more");

let trie = null; // the word list as a flat trie (HLWords.compileTrie)

const PAGE = 100; // words shown at a time; more on request
let shown = PAGE;

function displayWords() {
  moreButton.hidden = true;
  if (!template.value && !length.value && !tray.value) {
    results.innerHTML = '<p class="note">Type a clue, a length or some letters to see the words that fit.</p>';
    return;
  }
  // Read the word list the first time it's needed (it's usually read already, just after the page loads).
  if (!trie) trie = HLWords.compileTrie(HLWords.packed("all"));
  let len = parseInt(length.value, 10);
  if (isNaN(len)) len = 0;
  // The search itself is in finder.js.
  const { words, more } = WordFinder.find(trie, {
    clues: template.value,
    length: len,
    lengthType: lengthType.find(({ checked }) => checked).value,
    letters: tray.value,
    lettersType: trayType.find(({ checked }) => checked).value,
    max: shown,
  });
  let markup = "";
  words.forEach((word) => {
    markup += `<div>${word}</div>`;
  });
  if (!words.length) {
    markup = '<p class="note">No words match.</p>';
  }
  results.innerHTML = markup;
  moreButton.hidden = !more;
}

/** Something changed: start the list again from the top. */
function displayFirstWords() {
  shown = PAGE;
  displayWords();
}

moreButton.addEventListener("click", () => {
  shown += PAGE;
  displayWords();
});

function handleChangeTemplate() {
  const cleanValue = template.value.toLowerCase().replace(/[^a-z]/g, "?");
  if (template.value !== cleanValue) {
    template.value = cleanValue;
  }
  displayFirstWords();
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
  displayFirstWords();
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
  displayFirstWords();
}

// "input" covers typing on any keyboard, pasting and autofill alike.
template.addEventListener("input", handleChangeTemplate);

length.addEventListener("input", handleChangeLength);

lengthType.forEach((input) => {
  input.addEventListener("change", displayFirstWords);
});

tray.addEventListener("input", handleChangeTray);

trayType.forEach((input) => {
  input.addEventListener("change", displayFirstWords);
});

// Read the word list once the page has shown, and list words for anything typed before it was ready.
setTimeout(() => {
  if (!trie) trie = HLWords.compileTrie(HLWords.packed("all"));
  if (template.value || length.value || tray.value) displayWords();
});
