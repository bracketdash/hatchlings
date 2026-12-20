// Every five-letter word Wordle accepts as a guess, and how common each one is (its place in
// the list of most used words), both shared from words/ (loaded before this file). Wordle's
// answers are everyday words, so a common word is a likelier answer than a rare one.
const words = HLWords.list("wordle");
const commonness = (() => {
  const accepted = new Set(words);
  const rank = new Map();
  HLWords.list("ranked").forEach((word, i) => {
    if (word.length === 5 && accepted.has(word) && !rank.has(word)) rank.set(word, i);
  });
  return rank;
})();

// How likely a word is to be the answer: common words most, words that aren't in the list of
// most used words hardly at all.
function likelihood(word) {
  return commonness.has(word) ? 1 / Math.log2(commonness.get(word) + 2) : 0.02;
}

// The colors Wordle shows for `guess` when the answer is `answer`. Greens are
// marked first; each other letter turns yellow only while the answer still has
// an unclaimed copy of it, so repeated letters come out the way the game does them.
function feedback(guess, answer) {
  const colors = new Array(5).fill("gray");
  const unclaimed = {};
  for (let i = 0; i < 5; i++) {
    if (guess[i] === answer[i]) {
      colors[i] = "green";
    } else {
      unclaimed[answer[i]] = (unclaimed[answer[i]] || 0) + 1;
    }
  }
  for (let i = 0; i < 5; i++) {
    if (colors[i] !== "green" && unclaimed[guess[i]] > 0) {
      colors[i] = "yellow";
      unclaimed[guess[i]]--;
    }
  }
  return colors;
}

// A word could still be the answer if every guess so far would have got
// exactly the colors the game gave it.
function fitsHistory(word, history) {
  return history.every(([guess, colors]) =>
    feedback(guess, word).every((color, i) => color === colors[i])
  );
}

// Words this far down the list of most used words count as everyday ones.
const EVERYDAY = 10000;

// The best next guess: of the words that could still be the answer (the everyday ones when
// there are any, then any in the list of most used words), the one whose letters, and letters in their places, are shared by the most
// of them, weighted by how likely each is. Its colors then tell the most about the rest.
function nextBestGuess(history) {
  const fits = words.filter((word) => fitsHistory(word, history));
  if (!fits.length) {
    return false;
  }
  const everyday = fits.filter((word) => commonness.get(word) < EVERYDAY);
  const known = fits.filter((word) => commonness.has(word));
  const pool = everyday.length ? everyday : known.length ? known : fits;
  const inPlace = Array.from({ length: 5 }, () => ({}));
  const anywhere = {};
  for (const word of pool) {
    const weight = likelihood(word);
    new Set(word).forEach((letter) => (anywhere[letter] = (anywhere[letter] || 0) + weight));
    for (let i = 0; i < 5; i++) inPlace[i][word[i]] = (inPlace[i][word[i]] || 0) + weight;
  }
  let best = pool[0];
  let bestScore = -1;
  for (const word of pool) {
    let score = 0;
    new Set(word).forEach((letter) => (score += anywhere[letter]));
    for (let i = 0; i < 5; i++) score += inPlace[i][word[i]];
    if (score > bestScore) {
      bestScore = score;
      best = word;
    }
  }
  return best;
}

if (typeof module !== "undefined") {
  module.exports = { feedback, fitsHistory, nextBestGuess, words, commonness };
}
