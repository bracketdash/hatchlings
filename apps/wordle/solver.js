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

// The colors Wordle shows for `guess` when the answer is `answer`, from logic/codes.js
// (loaded before this file).
const feedback = HLCodes.colors;

// A word could still be the answer if every guess so far would have got
// exactly the colors the game gave it.
function fitsHistory(word, history) {
  return history.every(([guess, colors]) =>
    feedback(guess, word).every((color, i) => color === colors[i])
  );
}

// Wordle's own answers (shared from words/, loaded before this file): the original game's
// list, less the few the New York Times took out.
const answers = new Set(HLWords.list("answers"));

// Words this far down the list of most used words count as everyday ones.
const EVERYDAY = 10000;

// The words worth suggesting, each with how likely it is to be the answer: Wordle's own
// answers that still fit, all equally likely. If none fit (the Times sometimes picks a word
// from outside the list), the everyday words that fit, then any in the list of most used
// words, then any word at all, with common words likelier.
function pool(fits) {
  const real = fits.filter((word) => answers.has(word));
  if (real.length) return { pool: real, weight: () => 1 };
  const everyday = fits.filter((word) => commonness.get(word) < EVERYDAY);
  const known = fits.filter((word) => commonness.has(word));
  return { pool: everyday.length ? everyday : known.length ? known : fits, weight: likelihood };
}

// The best next guess: of the words worth suggesting, the one whose letters, and letters in
// their places, are shared by the most of them, weighted by how likely each is. Its colors
// then tell the most about the rest.
function nextBestGuess(history) {
  const fits = words.filter((word) => fitsHistory(word, history));
  if (!fits.length) {
    return false;
  }
  const { pool: candidates, weight } = pool(fits);
  const inPlace = Array.from({ length: 5 }, () => ({}));
  const anywhere = {};
  for (const word of candidates) {
    const w = weight(word);
    new Set(word).forEach((letter) => (anywhere[letter] = (anywhere[letter] || 0) + w));
    for (let i = 0; i < 5; i++) inPlace[i][word[i]] = (inPlace[i][word[i]] || 0) + w;
  }
  let best = candidates[0];
  let bestScore = -1;
  for (const word of candidates) {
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
  module.exports = { feedback, fitsHistory, nextBestGuess, words, commonness, answers };
}
