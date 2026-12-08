// Battleship Helper engine checks. Run with: node tests/engine.test.js   (GAMES=n for more simulated games)
"use strict";
const B = require("../engine.js");
const HLRandom = require("../../../logic/random.js");

let passed = 0, failed = 0;
function check(name, ok, detail) {
  if (ok) passed++;
  else { failed++; console.log("FAIL " + name + (detail !== undefined ? ": " + JSON.stringify(detail) : "")); }
}
const eq = (name, got, want) => check(name, JSON.stringify(got) === JSON.stringify(want), { got, want });

/** "E5" → 44. */
const at = (name) => B.COLS.indexOf(name[0]) + (Number(name.slice(1)) - 1) * B.SIZE;
/** A game from shots written like "E5 miss", "E6 hit", "E7 sunk 4" (ship index). */
function game(fleet, ...shots) {
  let g = B.newGame(fleet);
  for (const s of shots) {
    const [cell, what, ship] = s.split(" ");
    g = B.mark(g, at(cell), what === "sunk" ? Number(ship) : what);
  }
  return g;
}
const near = (a, b, tol) => Math.abs(a - b) <= tol;

/* ---------- the board ---------- */
eq("coordinates", [B.coord(0), B.coord(9), B.coord(44), B.coord(99)], ["A1", "J1", "E5", "J10"]);
eq("and back", [at("A1"), at("J1"), at("E5"), at("J10")], [0, 9, 44, 99]);
eq("placements of a five", B.placements(5).length, 2 * 10 * 6);
eq("placements of a two", B.placements(2).length, 2 * 10 * 9);
eq("a one-square ship isn't counted twice", B.placements(1).length, 100);
{
  const p = B.placements(2).find((q) => q.cells[0] === 0 && q.cells[1] === 1);
  eq("halo of a corner ship", p.halo.slice().sort((a, b) => a - b), [2, 10, 11, 12]);
}
eq("classic fleet", B.FLEETS.classic.ships.map((s) => s.size), [5, 4, 3, 3, 2]);
eq("sea battle fleet", B.FLEETS.seabattle.ships.map((s) => s.size), [4, 3, 3, 2, 2, 2, 1, 1, 1, 1]);
check("classic ships may touch; sea battle ships may not", B.newGame("classic").touch && !B.newGame("seabattle").touch);
check("the touch rule can be changed", B.newGame("classic", false).touch === false);

/* ---------- marking shots ---------- */
{
  let g = game("classic", "E5 miss", "E6 hit");
  eq("shots keep their order", g.shots.map((s) => [B.coord(s.cell), s.hit]), [["E5", false], ["E6", true]]);
  g = B.mark(g, at("E5"), "hit");
  eq("re-marking keeps its place", g.shots.map((s) => [B.coord(s.cell), s.hit]), [["E5", true], ["E6", true]]);
  g = B.mark(g, at("E6"), 4);
  eq("sunk is a hit that sank a ship", [g.shots[1].hit, g.shots[1].sunk], [true, 4]);
  g = B.mark(g, at("E5"), 4);
  eq("a ship sinks once: moving it clears the old square", g.shots.map((s) => s.sunk), [4, null]);
  g = B.mark(g, at("E5"), "clear");
  eq("clear removes the shot", g.shots.map((s) => B.coord(s.cell)), ["E6"]);
  const before = JSON.stringify(g);
  B.mark(g, at("A1"), "miss");
  eq("marking never changes the game it was given", JSON.stringify(g), before);
}
eq("fleet status", B.fleetStatus(game("classic", "A1 hit", "A2 sunk 4")).map((s) => s.sunk), [false, false, false, false, true]);

/* ---------- saved games ---------- */
eq("garbage starts a new game", B.normalize("nope"), B.newGame());
eq("an unknown fleet starts a new game", B.normalize({ fleet: "pirates", shots: [] }), B.newGame());
{
  const g = B.normalize({ fleet: "seabattle", touch: true, shots: [{ cell: 5, hit: true }, { cell: 5, hit: false }, { cell: 300 }, null, { cell: 6, sunk: 9 }, { cell: 7, sunk: 9 }] });
  eq("bad shots are dropped, a ship sinks once", g.shots, [{ cell: 5, hit: true, sunk: null }, { cell: 6, hit: true, sunk: 9 }, { cell: 7, hit: false, sunk: null }]);
  check("its rule is kept", g.touch === true && g.fleet === "seabattle");
}

/* ---------- which ship sank ---------- */
{
  // Hits at E5 and E6, then the shot at E7 sinks something: a two (E6–E7) or a three (E5–E7).
  const g = game("classic", "E5 hit", "E6 hit");
  eq("a sinking shot could be the three-long ships or the destroyer", B.sinkChoices(g, at("E7")), [2, 3, 4]);
  eq("a shot with no hits next to it can't sink anything bigger than one", B.sinkChoices(g, at("A1")), []);
  eq("in sea battle a lone shot can sink a one", B.sinkChoices(game("seabattle"), at("A1")), [6, 7, 8, 9]);
  // E7 was fired first, then E5, then E6: only the last of a ship's hits can sink it.
  const later = game("classic", "E7 hit", "E5 hit", "E6 hit");
  eq("the last hit in the line can sink any ship that fits", B.sinkChoices(later, at("E6")), [2, 3, 4]);
  eq("an earlier one can't", [B.sinkChoices(later, at("E7")), B.sinkChoices(later, at("E5"))], [[], []]);
  const sunk = game("classic", "E5 hit", "E6 sunk 4");
  eq("a sunk ship isn't offered again", B.sinkChoices(sunk, at("E7")).includes(4), false);
  eq("but is offered for its own square", B.sinkChoices(sunk, at("E6")).includes(4), true);
}

/* ---------- odds ---------- */
{
  const a = B.analyse(B.newGame(), { samples: 6000 });
  const sum = a.odds.reduce((s, x) => s + x, 0);
  check("an empty board has advice", a.ok && a.best !== null && !a.done);
  check("the odds add up to the fleet's 17 squares", near(sum, 17, 1e-6), sum);
  check("the middle beats the corner", a.odds[at("E5")] > a.odds[at("A1")] * 1.5, [a.odds[at("E5")], a.odds[at("A1")]]);
  check("the board is close to symmetric", near(a.odds[at("A1")], a.odds[at("J10")], 0.05) && near(a.odds[at("E5")], a.odds[at("F6")], 0.05));
  check("the best square is near the middle", Math.abs((a.best % 10) - 4.5) <= 2 && Math.abs(Math.floor(a.best / 10) - 4.5) <= 2, B.coord(a.best));
  eq("the same board gives the same advice", B.analyse(B.newGame()).best, B.analyse(B.newGame()).best);
}
{
  const a = B.analyse(game("classic", "E5 miss"));
  eq("a miss is empty", a.odds[at("E5")], 0);
  check("and the advice never repeats a shot", a.best !== at("E5") && !a.ranked.includes(at("E5")));
}
{
  // A hit with nothing else known: the next shot goes beside it.
  const a = B.analyse(game("classic", "E5 hit"));
  const beside = ["E4", "E6", "D5", "F5"].map(at);
  check("after a hit, fire beside it", beside.includes(a.best), B.coord(a.best));
  check("the squares beside a hit are likely ships", beside.every((c) => a.odds[c] > 0.3), beside.map((c) => a.odds[c].toFixed(2)));
  eq("the hit belongs to a ship afloat", a.hitsAfloat, [at("E5")]);
}
{
  // Two hits in a column: keep going along the line.
  const a = B.analyse(game("classic", "E5 hit", "E6 hit"));
  check("two hits in a line: carry on along it", [at("E4"), at("E7")].includes(a.best), B.coord(a.best));
  check("the line's ends beat its sides", a.odds[at("E4")] > a.odds[at("D5")] && a.odds[at("E7")] > a.odds[at("F6")]);
}
{
  // Blocked on one end: the other end is the place.
  const a = B.analyse(game("classic", "E5 hit", "E6 hit", "E7 miss"));
  eq("blocked at one end, try the other", B.coord(a.best), "E4");
}
{
  // A sunk destroyer: its squares are known, and the hunt starts over.
  const a = B.analyse(game("classic", "E5 hit", "E6 sunk 4"));
  eq("the sunk ship's squares are known", a.sunkCells.sort((x, y) => x - y), [at("E5"), at("E6")]);
  eq("no hits are left afloat", a.hitsAfloat, []);
  eq("four ships still to find", a.afloat, [0, 1, 2, 3]);
  const sum = [...a.odds].reduce((s, x, c) => s + (a.sunkCells.includes(c) ? 0 : x), 0);
  check("the other ships still fill 15 squares", near(sum, 15, 1e-6), sum);
}
{
  // Three hits in a row and the destroyer sunk at the end: the other hit belongs to another ship.
  const a = B.analyse(game("classic", "E4 hit", "E5 hit", "E6 sunk 4"));
  eq("the destroyer is the last two", a.sunkCells.sort((x, y) => x - y), [at("E5"), at("E6")]);
  eq("so E4 is a ship still afloat", a.hitsAfloat, [at("E4")]);
  check("so fire around E4", ["E3", "D4", "F4"].map(at).includes(a.best), B.coord(a.best));
}
{
  // When ships can't touch, the squares around a sunk ship are empty.
  const a = B.analyse(game("seabattle", "E5 hit", "E6 sunk 3"));
  const around = ["D4", "E4", "F4", "D5", "F5", "D6", "F6", "D7", "E7", "F7"].map(at);
  check("no ship touches a sunk one", around.every((c) => a.odds[c] === 0), around.filter((c) => a.odds[c] > 0).map(B.coord));
  check("the ring is never suggested", !around.includes(a.best));
  const touching = B.analyse(B.mark(game("seabattle", "E5 hit", "E6 sunk 3"), 0, "miss"));
  check("and a game that allows touching doesn't rule them out", B.analyse({ ...game("seabattle", "E5 hit", "E6 sunk 3"), touch: true }).odds[at("E7")] > 0 && touching.ok);
}
{
  // Diagonal neighbours of a hit can't hold a ship when ships don't touch.
  const a = B.analyse(game("seabattle", "E5 hit"));
  check("no touching: a hit's corners are empty", ["D4", "F4", "D6", "F6"].map(at).every((c) => a.odds[c] === 0));
}

/* ---------- impossible boards ---------- */
{
  const boxed = game("classic", "E5 hit", "E4 miss", "E6 miss", "D5 miss", "F5 miss");
  const a = B.analyse(boxed);
  check("a hit boxed in by misses fits no ship", !a.ok && a.best === null);
  check("not in sea battle either, unless it was sunk", !B.analyse({ ...boxed, fleet: "seabattle", touch: false }).ok);
  check("a one sunk there is fine", B.analyse(B.mark({ ...boxed, fleet: "seabattle", touch: false }, at("E5"), 6)).ok);
  check("two hits boxed in, not sunk, can't be the destroyer", !B.analyse(game("classic", "A1 hit", "A2 hit", "A3 miss", "B1 miss", "B2 miss")).ok);
  check("a sinking shot with no ship that fits", !B.analyse(game("classic", "E5 sunk 0")).ok);
}

/* ---------- the end ---------- */
{
  const g = game("seabattle", "A1 sunk 6", "C1 sunk 7", "E1 sunk 8", "G1 sunk 9",
    "A3 hit", "B3 sunk 3", "D3 hit", "E3 sunk 4", "G3 hit", "H3 sunk 5",
    "A5 hit", "B5 hit", "C5 sunk 1", "E5 hit", "F5 hit", "G5 sunk 2",
    "A7 hit", "B7 hit", "C7 hit", "D7 sunk 0");
  const a = B.analyse(g);
  check("every ship sunk: done", a.ok && a.done && a.best === null, { ok: a.ok, done: a.done });
}

/* ---------- full games ---------- */
function play(fleet, rng, samples) {
  const layout = B.randomLayout(fleet, B.FLEETS[fleet].touch, rng);
  const shipAt = new Map();
  layout.forEach((cells, i) => cells.forEach((c) => shipAt.set(c, i)));
  const left = layout.map((cells) => cells.length);
  let g = B.newGame(fleet);
  for (let shot = 0; shot < 100; shot++) {
    const a = B.analyse(g, { samples });
    if (!a.ok) return { error: "no layout fits", shots: g.shots };
    if (a.done) return { shots: g.shots.length };
    if (g.shots.some((s) => s.cell === a.best)) return { error: "repeated a shot" };
    let result = "miss";
    if (shipAt.has(a.best)) {
      const i = shipAt.get(a.best);
      result = --left[i] === 0 ? i : "hit";
    }
    g = B.mark(g, a.best, result);
  }
  return { error: "never finished" };
}
{
  const rng = HLRandom.seeded(2024);
  const games = Number(process.env.GAMES || 5);
  const lengths = [];
  const errors = [];
  for (let i = 0; i < games; i++) {
    const r = play("classic", rng, 1000);
    if (r.error) errors.push(r.error); else lengths.push(r.shots);
  }
  eq("classic games end without a hitch", errors, []);
  const avg = lengths.reduce((s, x) => s + x, 0) / lengths.length;
  check("and sink the fleet in well under 65 shots on average (random firing takes about 95)", avg < 65, { avg, lengths });
  const sea = play("seabattle", rng, 1000);
  check("a sea battle game ends too", !sea.error && sea.shots < 100, sea);
  const t = performance.now();
  B.analyse(game("classic", "E5 hit", "C3 miss", "H8 miss"));
  const ms = performance.now() - t;
  check("advice takes well under a second", ms < 1000, Math.round(ms));
}

console.log(passed + " passed, " + failed + " failed");
process.exit(failed ? 1 : 0);
