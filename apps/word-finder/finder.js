/* Word Finder's search, shared by the page and the tests.
 *
 * It walks the word list as a flat trie (HLWords.compileTrie, words/words.js)
 * depth first, A to Z, so words come out in alphabetical order and the search
 * can stop as soon as it has enough. A word must:
 *   - contain the clues somewhere ("?" is any one letter: "w?rd" fits "sword"),
 *   - be the right length (exact, at least or at most), and
 *   - use the letters as asked. The letters a word "uses" are the ones the
 *     clues don't account for: with clues "qu", QUIT uses I and T.
 */
(function (root) {
  "use strict";

  const LENGTH_TYPES = ["exact", "min", "max"];
  // somere: some or all, repeats allowed; someno: some or all, no repeats;
  // allre: all, repeats allowed; allno: every letter, none used more often than it's given; none: none of them.
  const LETTER_TYPES = ["somere", "someno", "allre", "allno", "none"];

  /** The word's letters, less one of each clue letter where the clues matched. */
  function removeMatchedLetters(word, pattern, lettersToRemove) {
    const match = pattern.exec(word);
    const matchIndex = match.index;
    const matchedPortion = match[0];
    const chars = word.split("");
    let searchStartIndex = 0;
    for (let i = 0; i < lettersToRemove.length; i++) {
      const letterToRemove = lettersToRemove[i];
      const letterPosition = matchedPortion.indexOf(letterToRemove, searchStartIndex);
      if (letterPosition !== -1) {
        const actualPosition = matchIndex + letterPosition;
        if (chars[actualPosition] === letterToRemove) chars[actualPosition] = "";
        searchStartIndex = letterPosition + 1;
      }
    }
    return chars.join("").split("");
  }

  /** Does the word use `letters` the way `lettersType` asks? `used` is what's left after the clues. */
  function usesLetters(used, letters, lettersType) {
    switch (lettersType) {
      case "somere":
        return used.every((c) => letters.includes(c));
      case "someno": {
        const left = [...letters];
        for (const c of used) {
          const i = left.indexOf(c);
          if (i === -1) return false;
          left.splice(i, 1);
        }
        return true;
      }
      case "allre":
        return letters.every((c) => used.includes(c)) && used.every((c) => letters.includes(c));
      case "allno": { // every letter shows up, in any order, and none more often than it's given
        if (!letters.every((c) => used.includes(c))) return false;
        const left = [...letters];
        for (const c of used) {
          const i = left.indexOf(c);
          if (i === -1) return false;
          left.splice(i, 1);
        }
        return true;
      }
      case "none":
        return !used.some((c) => letters.includes(c));
      default:
        return true;
    }
  }

  /**
   * The first `max` words that fit, A to Z, and whether there are more.
   * `clues` is lowercase letters and "?"; `length` a number or 0 for any;
   * `letters` a string of lowercase letters ("" for no limit).
   */
  function find(trie, { clues = "", length = 0, lengthType = "exact", letters = "", lettersType = "somere", max = 100 } = {}) {
    const pattern = new RegExp(clues.replaceAll("?", "."));
    const lettersToRemove = clues.replaceAll("?", "").split("");
    const tray = letters.split("");
    const len = Number.isInteger(length) && length > 0 ? length : 0;
    const fitsLength = (n) =>
      !len || (lengthType === "exact" && n === len) || (lengthType === "min" && n >= len) || (lengthType === "max" && n <= len);
    const words = [];
    let more = false;
    const stack = trie ? [[0, ""]] : [];
    while (stack.length) {
      const [node, prefix] = stack.pop();
      if (trie.end[node] && pattern.test(prefix) && fitsLength(prefix.length)) {
        const used = !tray.length ? [] : lettersToRemove.length ? removeMatchedLetters(prefix, pattern, lettersToRemove) : prefix.split("");
        if (!tray.length || usesLetters(used, tray, lettersType)) {
          if (words.length === max) { more = true; break; }
          words.push(prefix);
        }
      }
      // Longer words can't fit an exact or largest length that this one already reaches.
      if (!len || lengthType === "min" || prefix.length < len) {
        const children = [];
        for (let c = trie.child[node]; c >= 0; c = trie.next[c]) children.push(c);
        for (let i = children.length - 1; i >= 0; i--) {
          stack.push([children[i], prefix + String.fromCharCode(97 + trie.letter[children[i]])]);
        }
      }
    }
    return { words, more };
  }

  const api = { LENGTH_TYPES, LETTER_TYPES, find, usesLetters };
  root.WordFinder = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
