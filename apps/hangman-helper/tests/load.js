/* Load the word lists the way the page does, for tests and simulations. */
const fs = require("fs");
const path = require("path");
const H = require("../solver.js");

const read = (file) => fs.readFileSync(path.join(__dirname, "..", file), "utf-8");

let all = null;
let dict = null;
function allWords() {
  if (!all) all = H.decompress(read("compressedTrie.js").match(/const compressedTrie = "(.*)";/)[1]);
  return all;
}
function rankedWords() {
  return read("words-ranked.js").match(/window\.HANGMAN_WORDS_RANKED = "(.*)";/)[1].split(" ");
}
function dictionary() {
  if (!dict) dict = H.buildDictionary({ all: allWords(), ranked: rankedWords(), contractions: H.CONTRACTIONS });
  return dict;
}

/** The solver this one replaces: every word that fits counts the same, letters tallied over blanks. */
function oldSuggest(words, board, used) {
  const tallies = {};
  for (const pattern of board.split(" ").filter((w) => w.includes("?"))) {
    for (const w of words) {
      if (w.length !== pattern.length) continue;
      let ok = true;
      for (let i = 0; i < w.length && ok; i++) {
        if (pattern[i] === "?") ok = !used.includes(w[i]);
        else ok = pattern[i] === w[i];
      }
      if (!ok) continue;
      for (let i = 0; i < w.length; i++) if (pattern[i] === "?") tallies[w[i]] = (tallies[w[i]] || 0) + 1;
    }
  }
  let best = "", most = 0;
  for (const l of H.LETTERS) if (!used.includes(l) && (tallies[l] || 0) > most) { most = tallies[l]; best = l; }
  return best || H.LETTERS.split("").find((l) => !used.includes(l));
}

/** Play a game: returns how many wrong guesses it took to fill in the phrase. */
function play(secret, suggest) {
  const answer = secret.toLowerCase();
  const tried = [];
  let misses = 0;
  const board = () => answer.replace(/[a-z]/g, (c) => (tried.includes(c) ? c : "?"));
  while (board().includes("?")) {
    const shown = new Set(board().replace(/[^a-z]/g, ""));
    const crossed = tried.filter((l) => !shown.has(l));
    const guess = suggest(board(), crossed, tried);
    if (!guess || tried.includes(guess)) throw new Error("bad guess " + guess + " for " + board());
    tried.push(guess);
    if (!answer.includes(guess)) misses++;
  }
  return misses;
}

module.exports = { H, allWords, rankedWords, dictionary, oldSuggest, play };
