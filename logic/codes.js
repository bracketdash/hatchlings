/* Hatchlings codes: the arithmetic of code-breaking games like Mastermind.

   A code is a string ("abcd") or an array (["a", "b", "c", "d"]) of symbols.
   A guess is scored as [exact, near]: symbols in the right place, and
   symbols in the code but in another place (each symbol counted once).

   In a page:  <script src="../../logic/codes.js"></script>  then HLCodes.score(...)
   In Node:    const HLCodes = require("../../logic/codes.js"); */
(function (root) {
  "use strict";

  /** Score a guess against a code: [exact, near]. */
  function score(guess, code) {
    let exact = 0;
    const left = {};
    const missed = [];
    for (let i = 0; i < guess.length; i++) {
      if (guess[i] === code[i]) exact++;
      else {
        left[code[i]] = (left[code[i]] || 0) + 1;
        missed.push(guess[i]);
      }
    }
    let near = 0;
    for (const s of missed) {
      if (left[s]) {
        near++;
        left[s]--;
      }
    }
    return [exact, near];
  }

  /** Every code of `length` symbols drawn from `symbols`, in order, as arrays. */
  function allCodes(symbols, length) {
    let codes = [[]];
    for (let i = 0; i < length; i++) {
      const next = [];
      for (const code of codes) for (const s of symbols) next.push([...code, s]);
      codes = next;
    }
    return codes;
  }

  /** Whether `code` could be the secret, given clues of the form [guess, exact, near]. */
  function fits(clues, code) {
    return clues.every(([guess, exact, near]) => {
      const [e, n] = score(guess, code);
      return e === exact && n === near;
    });
  }

  /** Every score a guess of `length` symbols can get. [length - 1, 1] can't happen. */
  function scores(length) {
    const out = [];
    for (let exact = 0; exact <= length; exact++) {
      for (let near = 0; exact + near <= length; near++) {
        if (exact === length - 1 && near === 1) continue;
        out.push([exact, near]);
      }
    }
    return out;
  }

  const api = { score, allCodes, fits, scores };
  root.HLCodes = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
