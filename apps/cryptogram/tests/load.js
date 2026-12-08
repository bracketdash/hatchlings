/* Load the word lists the way the page does, for tests and trials. */
const fs = require("fs");
const path = require("path");
const C = require("../cryptogram.js");
const W = require("../words.js");

function listFrom(file, name) {
  const src = fs.readFileSync(path.join(__dirname, "..", file), "utf-8");
  const m = src.match(new RegExp("window\\." + name + ' = "(.*)";'));
  return C.decompress(m[1]);
}

function rankedFrom(file) {
  const src = fs.readFileSync(path.join(__dirname, "..", file), "utf-8");
  return src.match(/window\.CRYPTOGRAM_WORDS_RANKED = "(.*)";/)[1].split(" ");
}

let dict = null;
function dictionary() {
  if (!dict) {
    dict = C.buildDictionary({
      all: listFrom("words-all.js", "CRYPTOGRAM_WORDS_ALL"),
      ranked: rankedFrom("words-ranked.js"),
      contractions: W.CONTRACTIONS,
      pairs: W.PAIRS,
    });
  }
  return dict;
}

module.exports = { C, W, dictionary, listFrom };
