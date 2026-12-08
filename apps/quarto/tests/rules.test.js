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

let passed = 0;
let failed = 0;
function check(name, ok) {
  if (ok) passed++;
  else {
    failed++;
    console.log("FAIL", name);
  }
}
const empty = () => [0, 1, 2, 3].map(() => ["e", "e", "e", "e"]);
const pool = game.getMoves({ state: game.initialState });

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
  // Turn order: giving a piece keeps the turn; placing it passes the turn.
  const given = game.getNextState({ state: game.initialState, player: 1, move: ["pool", 0, 0] });
  check("giving keeps the turn with the giver", given.player === 1 && given.state.selectedPiece);
  check("only squares are moves while a piece is in hand", game.getMoves({ state: given.state }).every((m) => m[0] === "board") && game.getMoves({ state: given.state }).length === 16);
  const placed = game.getNextState({ state: given.state, player: 1, move: ["board", 1, 2] });
  check("placing passes the turn", placed.player === 2 && placed.state.selectedPiece === null);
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
    check("nobody wins a draw", game.getStateScore({ minnie: game, state, player: 1, movesRemaining: 0, currPlayer: 1 }) === 0);
    check("no moves are left", game.getMoves({ state }).length === 0);
  }
}
{
  // The player who places the winning piece wins; the one who must move next loses.
  const b = empty();
  pick((p) => p[3] === "s").slice(0, 4).forEach((p, i) => (b[0][i] = p));
  const state = { board: b, selectedPiece: null };
  const self = { isGameOver: game.isGameOver };
  check("the next player has lost", game.getStateScore({ minnie: self, state, player: 2, movesRemaining: 0, currPlayer: 2 }) < 0);
  check("the placer has won", game.getStateScore({ minnie: self, state, player: 1, movesRemaining: 0, currPlayer: 2 }) > 0);
}

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
