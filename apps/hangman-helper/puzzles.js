/* Puzzles for "fill with a random puzzle": a saying part way through a game.
 * answer: the whole phrase. shown: letters already guessed right, so they
 * show on the board. missed: letters already tried that aren't in it.
 * tests/solver.test.js checks every one can be solved. */
(function (root) {
  "use strict";
  const PUZZLES = [
    { answer: "A PICTURE IS WORTH A THOUSAND WORDS", shown: "AT", missed: "LM" },
    { answer: "ACTIONS SPEAK LOUDER THAN WORDS", shown: "EO", missed: "MY" },
    { answer: "BETTER LATE THAN NEVER", shown: "TE", missed: "SO" },
    { answer: "EVERY CLOUD HAS A SILVER LINING", shown: "EI", missed: "T" },
    { answer: "THE EARLY BIRD CATCHES THE WORM", shown: "AE", missed: "N" },
    { answer: "PRACTICE MAKES PERFECT", shown: "E", missed: "OU" },
    { answer: "TWO HEADS ARE BETTER THAN ONE", shown: "TE", missed: "I" },
    { answer: "LOOK BEFORE YOU LEAP", shown: "O", missed: "ST" },
    { answer: "DON'T JUDGE A BOOK BY ITS COVER", shown: "OE", missed: "L" },
    { answer: "TIME FLIES WHEN YOU'RE HAVING FUN", shown: "EI", missed: "D" },
    { answer: "THE BEST THINGS IN LIFE ARE FREE", shown: "E", missed: "O" },
    { answer: "ALL THAT GLITTERS IS NOT GOLD", shown: "LT", missed: "U" },
    { answer: "WHERE THERE IS SMOKE THERE IS FIRE", shown: "E", missed: "A" },
    { answer: "THE PEN IS MIGHTIER THAN THE SWORD", shown: "TH", missed: "U" },
    { answer: "A PENNY SAVED IS A PENNY EARNED", shown: "N", missed: "TO" },
    { answer: "KILL TWO BIRDS WITH ONE STONE", shown: "O", missed: "A" },
    { answer: "BREAK A LEG", shown: "E", missed: "S" },
    { answer: "ONCE IN A BLUE MOON", shown: "N", missed: "T" },
    { answer: "THE BALL IS IN YOUR COURT", shown: "L", missed: "D" },
    { answer: "PIECE OF CAKE", shown: "E", missed: "T" },
    { answer: "BITE OFF MORE THAN YOU CAN CHEW", shown: "O", missed: "S" },
    { answer: "UNDER THE WEATHER", shown: "E", missed: "O" },
    { answer: "HIT THE NAIL ON THE HEAD", shown: "HT", missed: "R" },
    { answer: "EASY COME EASY GO", shown: "E", missed: "T" },
    { answer: "BEAUTY IS IN THE EYE OF THE BEHOLDER", shown: "E", missed: "M" },
  ];

  /** The board as it looks: letters guessed so far, "?" for the rest. */
  const board = (p) => p.answer.replace(/[A-Z]/g, (ch) => (p.shown.includes(ch) ? ch : "?"));

  const api = { PUZZLES, board };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.HangmanPuzzles = api;
})(this);
