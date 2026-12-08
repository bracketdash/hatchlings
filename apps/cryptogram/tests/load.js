/* Load the word lists the way the page does, for tests and trials. */
const HLWords = require("../../../words/words.js");
const C = require("../cryptogram.js");
const W = require("../words.js");

let dict = null;
function dictionary() {
  if (!dict) {
    dict = C.buildDictionary({
      all: HLWords.list("all"),
      ranked: HLWords.list("ranked"),
      contractions: W.CONTRACTIONS,
      pairs: W.PAIRS,
    });
  }
  return dict;
}

module.exports = { C, W, HLWords, dictionary };
