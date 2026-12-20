"use strict";

/* The AI: its moves are legal and leave the game alone, it spends its shards, it
   takes what wins, and the levels play as strong as their names say. */
const assert = require("assert").strict;
const { check: test, done } = require("../../../tests/check.js").suite();
const E = require("../engine.js");
const AI = require("../ai.js");

const keyOf = (name) => Object.keys(E.CARDS).find((k) => E.CARDS[k].name === name);
const pool = (spec = {}) => Object.assign(E.emptyPool(), spec);

/** A game with P1 to move, holding `spec` shards, and the market set to these heroes. */
function position(spec, market, more = {}) {
  const s = E.createGame({ seed: 21 });
  for (const t of [1, 2, 3]) { s.decks[t].push(...s.market[t]); s.market[t] = []; }
  for (const name of market) {
    const k = keyOf(name);
    const t = E.CARDS[k].tier;
    s.decks[t].splice(s.decks[t].indexOf(k), 1);
    s.market[t].push(k);
  }
  s.players[0].pool = pool(spec);
  s.realms = [];
  return Object.assign(s, more);
}

function play(levels, seed) {
  let s = E.createGame({ seed });
  while (s.phase === "play") s = E.dispatch(s, AI.chooseAction(s, levels[s.current]));
  return s;
}

test("every move it picks is legal, and picking it leaves the game alone", () => {
  for (const level of ["low", "medium", "high"]) {
    let s = E.createGame({ seed: 31 });
    for (let i = 0; i < 40 && s.phase === "play"; i++) {
      const copy = JSON.stringify(s);
      const m = AI.chooseAction(s, level);
      assert.equal(JSON.stringify(s), copy);
      assert.ok(E.moves(s).some((x) => JSON.stringify(x) === JSON.stringify(m)), JSON.stringify(m));
      s = E.dispatch(s, m);
    }
  }
});

test("it recruits when it can afford something good, rather than wasting its shards", () => {
  const s = position({ tide: 3, ember: 3, shadow: 3, heart: 3, light: 3 }, ["Coal Runner", "Oathsworn Bryn", "Harbor Lookout"]);
  for (const level of ["medium", "high"]) assert.equal(AI.chooseAction(s, level).type, "recruit", level);
});

test("with nothing it can afford, it ends its turn", () => {
  const s = position({}, ["The Ashen King"]);
  assert.deepEqual(AI.chooseAction(s, "high"), { type: "end" });
});

test("it takes the hero that wins the race", () => {
  const s = position({ tide: 9, ember: 9, shadow: 9, heart: 9, light: 9 }, ["The Iron Saint", "Coal Runner", "Harbor Lookout"]);
  s.players[0].renown = 15;
  s.players[1].renown = 19;
  s.players[0].recruits = 1;
  assert.deepEqual(AI.chooseAction(s, "high"), { type: "recruit", key: keyOf("The Iron Saint"), to: "hall" });
});

test("early on, it builds its deck as well as its Hall", () => {
  let deck = 0;
  let hall = 0;
  for (let g = 0; g < 6; g++) {
    let s = E.createGame({ seed: 40 + g });
    while (s.phase === "play" && s.turn <= 10) {
      const m = AI.chooseAction(s, "high");
      if (m.type === "recruit") (m.to === "deck" ? deck++ : hall++);
      s = E.dispatch(s, m);
    }
  }
  assert.ok(deck > hall, `${deck} to decks, ${hall} to Halls in the first five rounds`);
});

test("every game between AIs finishes, in a sensible number of rounds", () => {
  for (let g = 0; g < 8; g++) {
    const s = play(["medium", "medium"], 60 + g);
    assert.equal(s.phase, "over");
    assert.ok(s.turn / 2 >= 6 && s.turn / 2 <= 30, `${s.turn / 2} rounds`);
  }
});

test("Mid beats Low, and High beats Mid, most of the time", () => {
  const match = (a, b, n) => {
    let won = 0;
    for (let g = 0; g < n; g++) {
      const swap = g % 2;
      const s = play(swap ? [b, a] : [a, b], 200 + g);
      if (s.winner === (swap ? 1 : 0)) won++;
    }
    return won;
  };
  const mid = match("medium", "low", 24);
  assert.ok(mid >= 15, `Mid won ${mid} of 24 against Low`);
  const high = match("high", "medium", 24);
  assert.ok(high >= 13, `High won ${high} of 24 against Mid`);
});

done();
