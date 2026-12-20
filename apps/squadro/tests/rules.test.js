// Squadro Helper rule checks. Run with: node tests/rules.test.js
const HLRandom = require("../../../logic/random.js");
const S = require("../squadro.js");
const game = S.config;

const { check, eq, done } = require("../../../tests/check.js").suite();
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
  const rand = HLRandom.seeded(11);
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
      if (!game.isValidState({ state: s })) ok = false;
    }
    if (game.isGameOver({ state: s })) finished++;
  }
  check("random games keep five pieces each, and every board reads as one a game can have", ok);
  check("random games finish", finished === 30, finished);
}

/* ---------- boards a game can have, and editing ---------- */
{
  eq("the start: every piece waiting on its own edge", S.placesOf(start()), { 1: [0, 0, 0, 0, 0], 2: [0, 0, 0, 0, 0] });
  eq("and every piece back on its edge draws the start", show(S.boardOf(S.startPlaces())), show(start()));
  const bad = (name, edit) => {
    const s = start();
    edit(s);
    check(name, !game.isValidState({ state: s }), show(s));
  };
  bad("a piece off its lane is no board", (s) => { s[1][0] = "-"; s[0][0] = ">"; });
  bad("nor a lane with two pieces", (s) => { s[1][3] = ">"; });
  bad("nor a lane with none", (s) => { s[2][0] = "-"; });
  bad("nor a piece going out at the far edge: it has turned there", (s) => { s[0][2] = "|"; s[6][2] = "v"; });
  bad("nor a piece of the wrong color in a lane", (s) => { s[3][0] = "v"; });
  bad("nor a stray mark on an empty square", (s) => { s[4][4] = "x"; });
  check("nor something that isn't a board at all", !game.isValidState({ state: [["v"]] }) && !game.isValidState({ state: null }));
}
{
  // Lime's top lane is row 1; orange's middle lane is column 3.
  let places = S.startPlaces();
  const row1 = () => S.boardOf(places)[1].join("");
  places = S.placePiece(places, 1, 0, 1, 3);
  eq("a piece put on a crossing of its lane goes there, still heading out", row1(), "-++>++-");
  places = S.placePiece(places, 1, 0, 1, 3);
  eq("put on its own square again, it turns around", row1(), "-++<++-");
  places = S.placePiece(places, 1, 0, 1, 1);
  eq("moved again, it keeps coming back", row1(), "-<++++-");
  places = S.placePiece(places, 1, 0, 1, 0);
  eq("coming back onto its own edge, it's home", [row1(), places[1][0]], ["<+++++-", S.HOME]);
  places = S.placePiece(places, 1, 0, 1, 0);
  eq("home turned around is waiting to go again", [row1(), places[1][0]], [">+++++-", 0]);
  places = S.placePiece(places, 1, 0, 1, 6);
  eq("on the far edge it has turned", row1(), "-+++++<");
  eq("a square off its lane can't be used", S.placePiece(places, 1, 0, 2, 3), null);
  places = S.placePiece(places, 2, 2, 1, 3);
  eq("orange's middle piece goes on row 1", S.boardOf(places)[1].join(""), "-++v++<");
  eq("a square with another piece on it can't be used", S.placePiece(places, 1, 0, 1, 3), null);
  eq("whose piece is on a square", [S.pieceAt(places, 1, 3), S.pieceAt(places, 1, 6), S.pieceAt(places, 3, 3)], [{ player: 2, k: 2 }, { player: 1, k: 0 }, null]);
  eq("each lane runs from its own edge to the far one", [S.laneOf(1, 4)[0], S.laneOf(1, 4)[6], S.laneOf(2, 0)[6]], [[5, 0], [5, 6], [6, 1]]);
  check("every edited board is one a game can have", game.isValidState({ state: S.boardOf(places) }));
  eq("and reads back as the same places", S.placesOf(S.boardOf(places)), places);
  // Places p and 12 - p are the same square, facing the other way, for every lane.
  let same = true;
  for (const player of [1, 2]) for (let k = 0; k < 5; k++) for (let p = 0; p <= 12; p++) {
    if (S.cellOf(player, k, p).join() !== S.cellOf(player, k, 12 - p).join()) same = false;
  }
  check("going out and coming back pass the same squares", same);
}
{
  const done4 = S.boardOf({ 1: [12, 12, 12, 12, 3], 2: [0, 6, 8, 0, 0] });
  check("four pieces home is a finished game", game.isGameOver({ state: done4 }) && S.winnerOf(done4) === 1);
  const orange4 = S.boardOf({ 1: [0, 3, 0, 0, 0], 2: [12, 12, 12, 0, 12] });
  check("for either player", game.isGameOver({ state: orange4 }) && S.winnerOf(orange4) === 2);
}

done();
