// Squadro Helper rule checks. Run with: node tests/rules.test.js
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

let passed = 0;
let failed = 0;
function check(name, ok, detail) {
  if (ok) passed++;
  else {
    failed++;
    console.log("FAIL", name, detail === undefined ? "" : "\n" + detail);
  }
}
const show = (s) => s.map((r) => r.join("")).join("\n");
const play = (s, player, ri, ci) => game.getNextState({ state: s, player, move: { ri, ci } });
const clone = (s) => s.map((r) => r.slice());
const start = () => clone(game.initialState);
// Where a piece is, searching one lane.
const findInRow = (s, r, p) => s[r].indexOf(p);
const findInCol = (s, c, p) => s.findIndex((row) => row[c] === p);

{
  const s = start();
  check("five pieces each", s.flat().filter((c) => c === ">").length === 5 && s.flat().filter((c) => c === "v").length === 5);
  check("player one has five moves", game.getMoves({ state: s, player: 1 }).length === 5);
  check("player two has five moves", game.getMoves({ state: s, player: 2 }).length === 5);
}

// Outward speeds 3 1 2 1 3 across, 1 3 2 3 1 down; return speeds are 4 minus those.
{
  const speeds = [1, 2, 3, 4, 5].map((r) => findInRow(play(start(), 1, r, 0).state, r, ">"));
  check("horizontal outward speeds are 3 1 2 1 3", speeds.join() === "3,1,2,1,3", speeds.join());
  const down = [1, 2, 3, 4, 5].map((c) => findInCol(play(start(), 2, 0, c).state, c, "v"));
  check("vertical outward speeds are 1 3 2 3 1", down.join() === "1,3,2,3,1", down.join());
}
{
  // A piece stops at the far edge, turns round, then comes back at the other speed.
  let s = start();
  s[1][0] = "-";
  s[1][4] = ">"; // speed 3, two steps from the edge
  let { state: n } = play(s, 1, 1, 4);
  check("stops at the far edge and turns", n[1][6] === "<" && n[1][4] === "+", show(n));
  ({ state: n } = play(n, 1, 1, 6));
  check("comes back at speed 1", n[1][5] === "<", show(n));
}
{
  // Jumping: hop over an opponent's piece, land just past it, and send it back to the start of its leg.
  let s = start();
  s[0][2] = " ";
  s[2][2] = "v"; // column 2's outward piece, sitting in row 2
  const { state: n } = play(s, 1, 2, 0); // row 2 has speed 1: one step to column 1... it's not in the way
  check("speed-1 piece stops short of the opponent", n[2][1] === ">" && n[2][2] === "v", show(n));
  s = start();
  s[0][1] = " ";
  s[1][1] = "v"; // right in front of row 1's piece
  const { state: j } = play(s, 1, 1, 0);
  check("jumped piece goes back to its start", j[0][1] === "v" && j[1][1] === "+", show(j));
  check("the jumping piece lands just past it and stops", j[1][2] === ">" && j[1][3] === "+" && j[1][4] === "+", show(j));
}
{
  // Several pieces in a row are all jumped; a returning piece goes back to the far edge.
  let s = start();
  s[0][1] = " ";
  s[0][2] = " ";
  s[1][1] = "v";
  s[1][2] = "^";
  s[6][2] = "|";
  const { state: j } = play(s, 1, 1, 0);
  check("a line of pieces is jumped together", j[1][3] === ">" && j[1][1] === "+" && j[1][2] === "+", show(j));
  check("outward piece back to the top, returning piece back to the bottom", j[0][1] === "v" && j[6][2] === "^", show(j));
}
{
  // Pieces already home can't move, and the game ends at four home.
  let s = start();
  for (const r of [1, 2, 3, 4]) {
    s[r][0] = "<";
  }
  check("home pieces aren't moves", game.getMoves({ state: s, player: 1 }).length === 1);
  check("four home wins", game.isGameOver({ state: s }));
  const same = play(s, 1, 1, 0);
  check("moving a home piece changes nothing", same.state === s && same.player === 1);
  s[4][0] = ">";
  check("three home is not yet a win", !game.isGameOver({ state: s }));
}
{
  // Random games: every move is legal, pieces are never lost, and games finish.
  let seed = 11;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  let ok = true;
  let finished = 0;
  for (let g = 0; g < 30; g++) {
    let s = start();
    let player = 1;
    for (let t = 0; t < 400 && !game.isGameOver({ state: s }); t++) {
      const moves = game.getMoves({ state: s, player });
      const m = moves[Math.floor(rand() * moves.length)];
      ({ state: s, player } = play(s, player, m.ri, m.ci));
      const flat = s.flat();
      const ones = flat.filter((c) => c === ">" || c === "<").length;
      const twos = flat.filter((c) => c === "v" || c === "^").length;
      if (ones !== 5 || twos !== 5) ok = false;
    }
    if (game.isGameOver({ state: s })) finished++;
  }
  check("random games keep five pieces each", ok);
  check("random games finish", finished === 30, finished);
}

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
