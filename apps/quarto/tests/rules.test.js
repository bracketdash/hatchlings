// Quarto Helper rule checks. Run with: node tests/rules.test.js
// app.js is loaded with a stand-in MinnieMax that just keeps the game's rules.
const fs = require("fs");
const path = require("path");
const vm = require("vm");

let game;
const sandbox = {
  MinnieMax: function (config) {
    game = config;
  },
  document: { querySelector: () => null, querySelectorAll: () => [] },
};
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8"), sandbox);
const { hasQuarto } = sandbox;

const { check, done } = require("../../../tests/check.js").suite();
const empty = () => [0, 1, 2, 3].map(() => ["e", "e", "e", "e"]);
const pool = game.getMoves({ state: game.initialState });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

check("sixteen pieces to give at the start", pool.length === 16 && pool.every((m) => m[0] === "pool"));

// Read each piece's code by giving it and placing it.
const codeOf = ([, r, c]) => {
  const given = game.getNextState({ state: game.initialState, player: 1, move: ["pool", r, c] }).state;
  return game.getNextState({ state: given, player: 1, move: ["board", 0, 0] }).state.board[0][0];
};
const codes = pool.map(codeOf);
check("every piece is different", new Set(codes).size === 16);
check("each piece has four two-way traits", [0, 1, 2, 3].every((i) => new Set(codes.map((p) => p[i])).size === 2));
check("each trait splits the set in half", [0, 1, 2, 3].every((i) => codes.filter((p) => p[i] === codes[0][i]).length === 8));

{
  // Turn order: the giver hands the turn over; the other player places the piece, then gives one.
  const given = game.getNextState({ state: game.initialState, player: 1, move: ["pool", 0, 0] });
  check("giving passes the turn to the placer", given.player === 2 && given.state.selectedPiece);
  check("the board says who places", sandbox.playerFor(given.state) === 2);
  check("only squares are moves while a piece is in hand", game.getMoves({ state: given.state }).every((m) => m[0] === "board") && game.getMoves({ state: given.state }).length === 16);
  const placed = game.getNextState({ state: given.state, player: 2, move: ["board", 1, 2] });
  check("the placer gives next", placed.player === 2 && placed.state.selectedPiece === null);
  check("the board says who gives", sandbox.playerFor(placed.state) === 2 && sandbox.playerFor(game.initialState) === 1);
  check("a placed piece leaves the pool", game.getMoves({ state: placed.state }).length === 15);
}

// Lines of four sharing a trait.
const pick = (pred) => codes.filter(pred);
{
  const tall = pick((p) => p[0] === "b").slice(0, 4);
  const b = empty();
  tall.forEach((p, i) => (b[2][i] = p));
  check("a row sharing a trait wins", hasQuarto(b));
  const col = empty();
  tall.forEach((p, i) => (col[i][1] = p));
  check("a column sharing a trait wins", hasQuarto(col));
  const diag = empty();
  tall.forEach((p, i) => (diag[i][i] = p));
  check("a diagonal sharing a trait wins", hasQuarto(diag));
  const anti = empty();
  tall.forEach((p, i) => (anti[i][3 - i] = p));
  check("the other diagonal wins too", hasQuarto(anti));
  const three = empty();
  tall.slice(0, 3).forEach((p, i) => (three[0][i] = p));
  check("three in a row is not a win", !hasQuarto(three));
}
{
  // Four pieces with nothing in common: each trait appears both ways.
  const mixed = ["llhs", "lohc", "blsc", "boss"].filter((p) => codes.includes(p));
  const b = empty();
  mixed.forEach((p, i) => (b[0][i] = p));
  check("four with no shared trait is not a win", mixed.length === 4 && !hasQuarto(b));
}
{
  // A full board with no line is a draw: the game is over and nobody has won.
  // Fill row by row with a known Quarto-free arrangement found by search.
  const free = (() => {
    const b = empty();
    const used = new Set();
    const cells = [];
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) cells.push([r, c]);
    const go = (k) => {
      if (k === 16) return true;
      const [r, c] = cells[k];
      for (const p of codes) {
        if (used.has(p)) continue;
        b[r][c] = p;
        used.add(p);
        if (!hasQuarto(b) && go(k + 1)) return true;
        used.delete(p);
        b[r][c] = "e";
      }
      return false;
    };
    return go(0) ? b : null;
  })();
  check("a drawn board exists", !!free);
  if (free) {
    const state = { board: free, selectedPiece: null };
    check("a full board ends the game", game.isGameOver({ state }));
    check("nobody wins a draw", game.getStateScore({ minnie: game, state, player: 1, movesRemaining: 0, lastPlayer: 1 }) === 0);
    check("no moves are left", game.getMoves({ state }).length === 0);
  }
}
{
  // The player who places the winning piece wins.
  const b = empty();
  pick((p) => p[3] === "s").slice(0, 4).forEach((p, i) => (b[0][i] = p));
  const state = { board: b, selectedPiece: null };
  check("the placer has won", game.getStateScore({ state, player: 2, movesRemaining: 0, lastPlayer: 2 }) > 0);
  check("the other player has lost", game.getStateScore({ state, player: 1, movesRemaining: 0, lastPlayer: 2 }) < 0);
}

/* ---------- the advice, from MinnieMax's search ---------- */
const MinnieMax = require("../../../logic/minnie-max.js");
// The game's own rules and settings, without the control bar or the saved game.
const { el, localStorageKey, onChange, onReady, ...rules } = game;
// Exactly movesAhead moves ahead, with no time limit.
const best = (state, player, movesAhead = 4) => new MinnieMax({ ...rules, maxMovesAhead: movesAhead, efforts: { medium: Infinity } }).getScoredMoves(state, player);
(async () => {
  check("positions are named, so each is worked out once", typeof game.getStateKey === "function");
  check("how long a suggestion takes is left to the effort the player picks", !("timeLimit" in game) && !("movesAhead" in game), Object.keys(game));
  // Three tall pieces in row 0; a fourth tall piece in hand wins at (0, 3).
  const talls = pick((p) => p[0] === "b");
  const shorts = pick((p) => p[0] === "l");
  const b = empty();
  talls.slice(0, 3).forEach((p, i) => (b[0][i] = p));
  const inHand = pool.find((m) => codeOf(m) === talls[3]);
  const state = { board: b, selectedPiece: [inHand[1], inHand[2]] };
  const placing = await best(state, sandbox.playerFor(state));
  check("places the winning piece on the winning square", same(placing[0].move, ["board", 0, 3]) && placing[0].score > 0);
  // With no piece in hand, giving any tall piece loses at once: give a short one.
  const giving = { board: b.map((r) => r.slice()), selectedPiece: null };
  giving.board[3][3] = shorts[0];
  const g = await best(giving, sandbox.playerFor(giving));
  const given = codeOf(g[0].move);
  check("never gives away a winning piece", given[0] === "l");
  check("knows that giving a tall piece loses", g.filter((m) => codeOf(m.move)[0] === "b").every((m) => m.score < 0));
  done();
})();
