/* Dots and Boxes rules and scoring for MinnieMax, shared by the page and the tests.
 *
 * The board is 3 × 3 boxes: 4 × 4 dots and 24 lines between them. A state is { l, o }:
 *   l  the lines, "1" drawn or "0" not: first the 12 across (4 rows of 3, from the top),
 *      then the 12 down (3 rows of 4, from the top)
 *   o  each box's owner, row by row: "r" red, "b" blue, "." not finished yet
 * Player 1 plays red and moves first; player 2 plays blue. A move is a line's number.
 * Drawing the fourth side of a box wins it, and the same player moves again.
 * With 9 boxes there are no draws.
 *
 * A finished game scores WIN plus the moves left to look ahead for the winner, so a sooner
 * win scores higher. A position the search stops short of scores by the boxes each player has.
 */
(function (root) {
  "use strict";

  const W = 3; // boxes across
  const H = 3; // boxes down
  const ACROSS = (H + 1) * W; // 12 lines across
  const LINES = ACROSS + H * (W + 1); // 24 lines in all
  const BOXES = W * H;
  const WIN = 1000;
  const SYMBOLS = { 1: "r", 2: "b" };
  const NAMES = { r: "Red", b: "Blue" };

  /** The line across the top of box row r (0 to H), column c; and the line down at row r, column c (0 to W). */
  const across = (r, c) => r * W + c;
  const down = (r, c) => ACROSS + r * (W + 1) + c;

  /** Each box's four sides, and each line's one or two boxes. */
  const SIDES = Array.from({ length: BOXES }, (_, i) => {
    const r = Math.floor(i / W), c = i % W;
    return [across(r, c), across(r + 1, c), down(r, c), down(r, c + 1)];
  });
  const BOXES_OF = Array.from({ length: LINES }, (_, line) => SIDES.map((sides, box) => (sides.includes(line) ? box : -1)).filter((box) => box >= 0));

  const symbolOf = (player) => SYMBOLS[player];
  const other = (player) => (player === 1 ? 2 : 1);

  function initialState() {
    return { l: "0".repeat(LINES), o: ".".repeat(BOXES) };
  }

  const isOver = (state) => state.l.indexOf("0") === -1;
  const sidesDrawn = (l, box) => SIDES[box].reduce((n, line) => n + (l[line] === "1" ? 1 : 0), 0);
  const count = (o, s) => o.split(s).length - 1;

  /** How many boxes drawing this line finishes: 0, 1 or 2. */
  const finishes = (l, line) => BOXES_OF[line].filter((box) => sidesDrawn(l, box) === 3).length;
  /** Does drawing this line leave a box with three sides, for the other player to take? */
  const givesAway = (l, line) => BOXES_OF[line].some((box) => sidesDrawn(l, box) === 2);

  /**
   * The lines not drawn yet. Moves that finish a box come first, then ones that give
   * nothing away, then the rest: good moves come up sooner, so the search prunes more.
   */
  function getMoves(state) {
    if (isOver(state)) return [];
    const takes = [], safe = [], risky = [];
    for (let line = 0; line < LINES; line++) {
      if (state.l[line] === "1") continue;
      if (finishes(state.l, line)) takes.push(line);
      else if (givesAway(state.l, line)) risky.push(line);
      else safe.push(line);
    }
    return takes.concat(safe, risky);
  }

  function getNextState(state, player, line) {
    if (isOver(state) || state.l[line] !== "0") return { state, player };
    const l = state.l.slice(0, line) + "1" + state.l.slice(line + 1);
    let o = state.o;
    let won = false;
    for (const box of BOXES_OF[line]) {
      if (sidesDrawn(l, box) === 4) {
        o = o.slice(0, box) + symbolOf(player) + o.slice(box + 1);
        won = true;
      }
    }
    return { state: { l, o }, player: won ? player : other(player) };
  }

  /**
   * A state for a board set by hand: a finished box keeps the owner it was given
   * (red if none), and a box that isn't finished has no owner.
   */
  function stateFor(l, o = ".".repeat(BOXES)) {
    let owners = "";
    for (let box = 0; box < BOXES; box++) {
      owners += sidesDrawn(l, box) === 4 ? (o[box] === "b" ? "b" : "r") : ".";
    }
    return { l, o: owners };
  }

  /** A saved state from an older or broken copy: keep what makes sense, or start fresh. */
  function normalize(state) {
    if (!state || typeof state !== "object") return initialState();
    const ok = typeof state.l === "string" && /^[01]{24}$/.test(state.l) && typeof state.o === "string" && /^[.rb]{9}$/.test(state.o);
    return ok ? stateFor(state.l, state.o) : initialState();
  }

  /** The winner of a finished game, "r" or "b"; "" while it's going. */
  function winner(state) {
    if (!isOver(state)) return "";
    return count(state.o, "r") > count(state.o, "b") ? "r" : "b";
  }

  /** MinnieMax's scorer: what the position is worth to `player`. */
  function getStateScore(state, player, movesRemaining) {
    const s = symbolOf(player);
    if (isOver(state)) return winner(state) === s ? WIN + movesRemaining : 0;
    return count(state.o, s);
  }

  /** What a score from MinnieMax means for the player it was asked for. */
  function outcome(score) {
    if (score >= WIN) return "win";
    if (score <= -WIN) return "lose";
    return "even";
  }

  const api = {
    W, H, ACROSS, LINES, BOXES, WIN, NAMES, SIDES, BOXES_OF, across, down, initialState, isOver, sidesDrawn,
    count, finishes, givesAway, getMoves, getNextState, stateFor, normalize, winner, getStateScore, outcome,
    symbolOf, other,
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.DotsBoxes = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
