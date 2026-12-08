// Boop Helper rule checks. Run with: node tests/rules.test.js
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
function check(name, ok) {
  if (ok) passed++;
  else {
    failed++;
    console.log("FAIL", name);
  }
}
// Boards are written as six strings of six; "." is empty.
const board = (...rows) => rows.map((r) => r.replace(/\./g, "e").split(""));
const show = (b) => b.map((r) => r.join("").replace(/e/g, ".")).join("/");
const play = (state, player, move) => game.getNextState({ state, player, move });

// Placing boops neighbours one space away.
{
  const state = { board: board("......", "......", "..t...", "......", "......", "......"), pieces: [8, 0, 7, 0] };
  const { state: s, player } = play(state, 1, [3, 3, "o"]);
  check("kitten boops a kitten diagonally", show(s.board) === "....../.t..../....../...o../....../......");
  check("turn passes", player === 2);
  check("one kitten leaves the hand", s.pieces[0] === 7);
}
{
  const state = { board: board("......", "......", "..T...", "......", "......", "......"), pieces: [8, 0, 7, 0] };
  const { state: s } = play(state, 1, [3, 3, "o"]);
  check("a kitten can't boop a cat", s.board[2][2] === "T");
}
{
  const state = { board: board("......", "......", "..T...", "......", "......", "......"), pieces: [7, 1, 7, 0] };
  const { state: s } = play(state, 1, [3, 3, "O"]);
  check("a cat boops a cat", s.board[1][1] === "T" && s.board[2][2] === "e");
}
{
  const state = { board: board("......", ".o....", "..t...", "......", "......", "......"), pieces: [7, 0, 7, 0] };
  const { state: s } = play(state, 1, [3, 3, "o"]);
  check("a piece behind blocks the boop", s.board[2][2] === "t" && s.board[1][1] === "o");
}
{
  const state = { board: board("t.....", "......", "......", "......", "......", "......"), pieces: [8, 0, 7, 0] };
  const { state: s } = play(state, 1, [1, 1, "o"]);
  check("booped off the bed goes back to its owner", s.board[0][0] === "e" && s.pieces[2] === 8);
}
{
  const state = { board: board("......", "......", "...o..", "......", "......", "......"), pieces: [7, 0, 8, 0] };
  const { state: s } = play(state, 1, [2, 2, "o"]);
  check("your own piece gets booped too", s.board[2][4] === "o" && s.board[2][3] === "e");
}

// Lines of three graduate.
{
  const state = { board: board("......", "......", "oo....", "......", "......", "......"), pieces: [6, 0, 8, 0] };
  const { state: s } = play(state, 1, [2, 2, "o"]);
  check("three kittens leave the bed", show(s.board) === "....../....../....../....../....../......");
  check("and come back as three cats", s.pieces[0] === 5 && s.pieces[1] === 3);
}
{
  const state = { board: board("......", "......", "O.....", "......", "......", "......"), pieces: [6, 0, 8, 0] };
  // o at (2,2) then (2,1) pushes nothing; set up O o o in a row directly.
  state.board[2][1] = "o";
  const { state: s } = play(state, 1, [2, 2, "o"]);
  check("a mixed line graduates: the cat stays a cat", s.pieces[1] === 3 && s.board[2].every((c) => c === "e"));
}
{
  const state = { board: board("......", "......", "OO....", "......", "......", "......"), pieces: [6, 0, 8, 0] };
  const { state: s } = play(state, 1, [2, 2, "O"]);
  check("three cats in a row stay on the bed", s.board[2][0] === "O" && s.board[2][2] === "O");
  check("and the game is over", game.isGameOver({ state: s }));
}
{
  // Player 1 boops a kitten of player 2's into line: player 2's line graduates.
  const state = { board: board("......", "......", "tt.t..", "......", "......", "......"), pieces: [8, 0, 5, 0] };
  const { state: s } = play(state, 1, [2, 4, "o"]);
  check("an opponent's line made by your boop graduates for them", s.board[2].slice(0, 3).every((c) => c === "e") && s.pieces[3] === 3);
}
{
  // Before the fix, a line of three cats was cleared off the bed and the win was missed.
  const state = { board: board("......", "......", "TT....", "......", "......", "......"), pieces: [8, 0, 5, 1] };
  const { state: s } = play(state, 2, [2, 2, "T"]);
  check("player two's cat line wins", game.isGameOver({ state: s }));
}

// All eight on the bed with nothing in hand: one kitten graduates.
{
  const state = {
    board: board("o.o.o.", "......", "o.o.o.", "......", "o.....", "......"),
    pieces: [1, 0, 8, 0],
  };
  const { state: s, player } = play(state, 2, [5, 5, "t"]);
  check("no boop needed for this test", s.board[4][0] === "o");
  check("player one gets nothing back yet", s.pieces[0] + s.pieces[1] === 1);
  const after = play(s, player, [5, 3, "o"]).state; // places the eighth kitten
  const kittens = after.board.flat().filter((c) => c === "o").length;
  check("the eighth kitten goes on the bed", kittens === 8 && after.pieces[0] + after.pieces[1] === 0);
  const back = play(after, 2, [0, 5, "t"]).state;
  check("player one has a cat in hand at the start of their turn", back.pieces[1] === 1 && back.board.flat().filter((c) => c === "o").length === 7);
}

// Eight cats on the bed also wins.
{
  const state = {
    board: board("O.O.O.", "......", "O.O.O.", "......", "O.O...", "......"),
    pieces: [0, 0, 8, 0],
  };
  check("all eight cats on the bed wins", game.isGameOver({ state }));
}

// Moves: every empty square, for each kind of piece in hand.
{
  const state = { board: board("......", "......", "......", "......", "......", "......"), pieces: [8, 2, 8, 0] };
  check("36 squares × 2 kinds", game.getMoves({ state, player: 1 }).length === 72);
  check("player two only has kittens", game.getMoves({ state, player: 2 }).length === 36);
}

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
