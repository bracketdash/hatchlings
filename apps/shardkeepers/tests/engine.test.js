"use strict";

/* The rules of Shardkeepers, checked against the rules as written (the How to play
   window and the engine's header), on positions built by hand. */
const assert = require("assert").strict;
const { check: test, done } = require("../../../tests/check.js").suite();
const E = require("../engine.js");

const COLORS = E.COLORS;
const pool = (spec = {}) => Object.assign(E.emptyPool(), spec);
const keyOf = (name) => Object.keys(E.CARDS).find((k) => E.CARDS[k].name === name);
const count = (list, key) => list.filter((k) => k === key).length;

/**
 * A game at the start of P1's turn, before the hand plays: then `hand` is played as
 * the turn starts (so tests see the shards and powers it gives), with `deck` on
 * top-last order (the last card is drawn first), a Hall, and market rows.
 */
function setup({ hand = [], deck = [], discard = [], hall = [], vault = {}, rival = {}, market, current = 0 } = {}) {
  const s = E.createGame({ seed: 11 });
  const take = (key) => {
    for (const t of [1, 2, 3]) {
      for (const list of [s.decks[t], s.market[t]]) {
        const i = list.indexOf(key);
        if (i >= 0) list.splice(i, 1);
      }
    }
  };
  const names = (list) => list.map((n) => (E.CARDS[n] ? n : keyOf(n)));
  [hand, deck, discard, hall, rival.hall || []].forEach((l) => names(l).forEach(take));
  if (market) {
    for (const t of [1, 2, 3]) { s.decks[t].push(...s.market[t]); s.market[t] = []; }
    names(market).forEach((k) => { take(k); s.market[E.CARDS[k].tier].push(k); });
  }
  const me = s.players[current];
  Object.assign(me, { deck: names(deck), hand: [], played: [], discard: names(discard), hall: names(hall), vault: pool(vault), renown: 0, purged: 0, bestPlay: 0 });
  const other = s.players[1 - current];
  Object.assign(other, { hall: names(rival.hall || []), vault: pool(rival.vault || {}), renown: rival.renown || 0 });
  s.current = current;
  s.log = [];
  s.realms = [];
  // Play the turn's opening again, with this hand.
  me.hand = names(hand);
  return restart(s);
}

/** Start the current player's turn over, with the hand set up: the engine's own turn start. */
function restart(s) {
  const t = E.clone(s);
  const me = t.players[t.current];
  const hand = me.hand.slice();
  me.played = [];
  me.pool = E.emptyPool();
  t.phase = "play";
  E.startTurn(t);
  return { s: t, hand };
}

/* ------------------------------------------------------------ the cards */

test("45 heroes: 9 of each color, 20 in tier I, 15 in tier II, 10 in tier III", () => {
  const heroes = Object.values(E.CARDS).filter((c) => !c.starter);
  assert.equal(heroes.length, 45);
  for (const c of COLORS) assert.equal(heroes.filter((h) => h.color === c).length, 9, c);
  assert.deepEqual([1, 2, 3].map((t) => heroes.filter((h) => h.tier === t).length), [20, 15, 10]);
});

test("every color's heroes cost the same overall, tier by tier, and never in their own color alone", () => {
  for (const t of [1, 2, 3]) {
    const totals = COLORS.map((c) => Object.values(E.CARDS).filter((h) => h.tier === t && h.color === c).map((h) => Object.values(h.cost).reduce((a, b) => a + b, 0)).sort().join());
    assert.equal(new Set(totals).size, 1, "tier " + t);
  }
  for (const h of Object.values(E.CARDS)) if (!h.starter) assert.ok(Object.keys(h.cost).some((c) => c !== h.color), h.name);
});

test("tier I heroes are deck cards: no Hall renown except Shrine Keeper's 1; higher tiers score more", () => {
  const renown = (t) => Object.values(E.CARDS).filter((h) => h.tier === t).map((h) => h.hall.renown);
  assert.deepEqual(Object.values(E.CARDS).filter((h) => h.tier === 1 && h.hall.renown).map((h) => h.name), ["Shrine Keeper"]);
  assert.ok(Math.min(...renown(2)) >= 2 && Math.min(...renown(3)) >= 3);
});

test("the starting deck: an Initiate of each color and three Wayfarers", () => {
  assert.deepEqual(E.STARTERS.slice().sort(), ["i-ember", "i-heart", "i-light", "i-shadow", "i-tide", "wayfarer", "wayfarer", "wayfarer"]);
  assert.deepEqual(E.CARDS["i-tide"].makes, { tide: 1 });
  assert.deepEqual(E.CARDS.wayfarer.makes, { prism: 1 });
});

/* ------------------------------------------------------------ a new game */

test("a new game: 3 heroes face up per tier, 4 realms, 5 cards each, P1 to move with its hand played", () => {
  const s = E.createGame({ seed: 3 });
  assert.deepEqual([1, 2, 3].map((t) => s.market[t].length), [3, 3, 3]);
  assert.deepEqual([1, 2, 3].map((t) => s.decks[t].length), [17, 12, 7]);
  assert.equal(s.realms.length, 4);
  assert.equal(new Set(s.realms.map((r) => r.key)).size, 4);
  assert.equal(s.current, 0);
  assert.equal(s.players[0].played.length, 5);
  assert.equal(s.players[1].hand.length, 5);
  assert.equal(E.poolTotal(s.players[0].pool), 5, "each starting card makes one shard");
  assert.equal(s.players[0].recruits, 2);
  assert.equal(s.target, 20);
});

test("P2 moves second, so it starts with a Prism in its vault", () => {
  const s = E.createGame({ seed: 3 });
  assert.equal(s.players[1].vault.prism, 1);
  const t = E.dispatch(s, { type: "end" });
  assert.equal(t.current, 1);
  assert.equal(t.players[1].pool.prism, 1 + count(t.players[1].played, "wayfarer"));
});

test("the same seed makes the same game, and a new seed (usually) a different one", () => {
  assert.deepEqual(E.createGame({ seed: 9 }), E.createGame({ seed: 9 }));
  assert.notDeepEqual(E.createGame({ seed: 9 }).market, E.createGame({ seed: 10 }).market);
});

/* ------------------------------------------------------------ playing a hand */

test("the hand plays itself: each card makes its shards", () => {
  const { s } = setup({ hand: ["i-tide", "i-tide", "wayfarer", "Coal Runner", "Lamp Lighter"] });
  assert.deepEqual(s.players[0].pool, pool({ tide: 2, prism: 1, ember: 3, light: 2 }));
  assert.equal(s.players[0].played.length, 5);
});

test("the vault opens into the pool at the start of the turn", () => {
  const { s } = setup({ hand: ["i-heart"], vault: { shadow: 2 } });
  assert.deepEqual(s.players[0].pool, pool({ heart: 1, shadow: 2 }));
  assert.equal(E.poolTotal(s.players[0].vault), 0);
});

test("Draw: the drawn cards play at once", () => {
  const { s } = setup({ hand: ["Net Mender"], deck: ["i-ember", "Coal Runner"] });
  assert.deepEqual(s.players[0].played.sort(), [keyOf("Coal Runner"), keyOf("Net Mender")].sort());
  assert.deepEqual(s.players[0].pool, pool({ tide: 1, ember: 3 }));
});

test("Draw shuffles the discards into a fresh deck when the deck runs out", () => {
  const { s } = setup({ hand: ["Tidecaller Mira"], deck: [], discard: ["i-light", "i-light"] });
  assert.equal(s.players[0].played.length, 3);
  assert.equal(s.players[0].pool.light, 2);
});

test("Ally works only with another hero of the same color played that turn (Initiates don't count)", () => {
  const alone = setup({ hand: ["Kiln Tender", "i-ember"] }).s;
  assert.deepEqual(alone.players[0].pool, pool({ ember: 3 }));
  const pair = setup({ hand: ["Kiln Tender", "Coal Runner"] }).s;
  assert.deepEqual(pair.players[0].pool, pool({ ember: 5, prism: 1 }));
});

test("Ally works both ways, and with heroes drawn by a power", () => {
  const both = setup({ hand: ["Kiln Tender", "Smith-Captain Brann"] }).s;
  assert.deepEqual(both.players[0].pool, pool({ ember: 2 + 3 + 2, prism: 1 }));
  const drawn = setup({ hand: ["Pearl Diver", "Net Mender"], deck: ["i-heart", "i-shadow"] }).s;
  // Net Mender draws one (i-shadow); Pearl Diver's Ally (Net Mender is Tide) draws another (i-heart).
  assert.deepEqual(drawn.players[0].pool, pool({ tide: 2, shadow: 1, heart: 1 }));
});

test("renown from powers counts at once", () => {
  const { s } = setup({ hand: ["Shield Squire", "Knight-Healer Amara"] });
  // Squire +1; Amara +1, and her Ally +1 (Squire is Heart).
  assert.equal(s.players[0].renown, 3);
});

test("Rally: one more recruit this turn", () => {
  assert.equal(setup({ hand: ["Furnace Monk Daro"] }).s.players[0].recruits, 3);
  assert.equal(setup({ hand: ["i-ember"] }).s.players[0].recruits, 2);
});

test("Pilfer takes from the rival's vault, most-held color first, and a Prism for each it lacks", () => {
  const { s } = setup({ hand: ["Nightblade Sefa"], rival: { vault: { heart: 3, tide: 1 } } });
  assert.deepEqual(s.players[0].pool, pool({ shadow: 2, heart: 2 }));
  assert.deepEqual(s.players[1].vault, pool({ heart: 1, tide: 1 }));
  const empty = setup({ hand: ["Lockpick"], rival: { vault: {} } }).s;
  assert.deepEqual(empty.players[0].pool, pool({ shadow: 1, prism: 1 }));
});

test("Purge: a starting card played this turn leaves the game, an Initiate before a Wayfarer, and its shard still counts", () => {
  const { s } = setup({ hand: ["Archive Scribe", "wayfarer", "i-tide"] });
  const pl = s.players[0];
  assert.equal(pl.purged, 1);
  assert.ok(!pl.played.includes("i-tide") && pl.played.includes("wayfarer"));
  assert.deepEqual(pl.pool, pool({ prism: 2, tide: 1 }));
  assert.equal(E.owned(s, 0).length, 2);
});

test("Purge falls back to the discards, and does nothing with no starting card left", () => {
  const a = setup({ hand: ["Archive Scribe"], discard: ["i-heart", "Coal Runner"] }).s;
  assert.deepEqual(a.players[0].discard, [keyOf("Coal Runner")]);
  const b = setup({ hand: ["Archive Scribe"], discard: ["Coal Runner"] }).s;
  assert.equal(b.players[0].purged, 0);
});

/* ------------------------------------------------------------ the Hall */

test("Hall powers: dawn shards, a bigger hand (at most 7), a bigger vault, more recruits, pilfer each turn", () => {
  assert.equal(setup({ hand: [], hall: ["Torchbearer"] }).s.players[0].pool.ember, 1);
  assert.equal(setup({ hand: [], hall: ["The Prism Throne"] }).s.players[0].pool.prism, 1);
  const big = setup({ hall: ["Lighthouse Keeper", "Kelp Warden Toma", "Queen of the Undertow"] }).s;
  assert.equal(E.handSize(big, 0), 7, "5 + 3, capped at 7");
  assert.equal(E.vaultSize(setup({ hall: ["Rumor Broker", "Veil Witch Oona"] }).s, 0), 6);
  assert.equal(setup({ hall: ["Bell Ringer", "Clockwork Sage"] }).s.players[0].recruits, 4);
  const thief = setup({ hall: ["The Unseen Hand"], rival: { vault: { light: 1 } } }).s;
  assert.equal(thief.players[0].pool.light, 1);
});

/* ------------------------------------------------------------ recruiting */

const rich = { tide: 9, ember: 9, shadow: 9, heart: 9, light: 9 };

test("recruiting to the deck pays the cost and puts the hero on top of the deck, to be drawn next", () => {
  let { s } = setup({ market: ["Harbor Lookout"] });
  s.players[0].pool = pool({ ember: 1, shadow: 1, heart: 1, light: 1 });
  s = E.dispatch(s, { type: "recruit", key: keyOf("Harbor Lookout"), to: "deck" });
  assert.deepEqual(s.players[0].pool, pool({ light: 1 }));
  assert.equal(s.players[0].deck[s.players[0].deck.length - 1], keyOf("Harbor Lookout"));
  assert.equal(s.players[0].recruits, 1);
  assert.equal(s.players[0].renown, 0);
});

test("recruiting to the Hall costs 1 shard more, of any color, and scores its renown", () => {
  let { s } = setup({ market: ["Oathsworn Bryn"] });
  const cost = E.CARDS[keyOf("Oathsworn Bryn")].cost;
  s.players[0].pool = pool(cost);
  assert.equal(E.shortfall(s, 0, keyOf("Oathsworn Bryn"), "deck"), 0);
  assert.equal(E.shortfall(s, 0, keyOf("Oathsworn Bryn"), "hall"), 1);
  assert.throws(() => E.dispatch(s, { type: "recruit", key: keyOf("Oathsworn Bryn"), to: "hall" }), /1 shard short/);
  s.players[0].pool.heart += 1;
  s = E.dispatch(s, { type: "recruit", key: keyOf("Oathsworn Bryn"), to: "hall" });
  assert.equal(E.poolTotal(s.players[0].pool), 0);
  assert.deepEqual(s.players[0].hall, [keyOf("Oathsworn Bryn")]);
  assert.equal(s.players[0].renown, 3);
});

test("Prisms cover any color, and pay the Hall's fee only when no other shard is left", () => {
  let { s } = setup({ market: ["Harbor Lookout"] });
  s.players[0].pool = pool({ ember: 1, prism: 3 });
  assert.equal(E.shortfall(s, 0, keyOf("Harbor Lookout"), "hall"), 0);
  s = E.dispatch(s, { type: "recruit", key: keyOf("Harbor Lookout"), to: "hall" });
  assert.deepEqual(s.players[0].pool, pool());
  let t = setup({ market: ["Harbor Lookout"] }).s;
  t.players[0].pool = pool({ ember: 1, shadow: 1, heart: 1, light: 1, prism: 1 });
  t = E.dispatch(t, { type: "recruit", key: keyOf("Harbor Lookout"), to: "hall" });
  assert.deepEqual(t.players[0].pool, pool({ prism: 1 }), "the fee took the spare Light, not the Prism");
});

test("a recruited hero's place in the market is refilled from its tier", () => {
  let { s } = setup();
  const key = s.market[2][0];
  const left = s.decks[2].length;
  s.players[0].pool = pool(rich);
  s = E.dispatch(s, { type: "recruit", key, to: "deck" });
  assert.equal(s.market[2].length, 3);
  assert.ok(!s.market[2].includes(key));
  assert.equal(s.decks[2].length, left - 1);
});

test("at most 2 recruits a turn, and nothing that isn't in the market or can't be paid for", () => {
  let { s } = setup();
  s.players[0].pool = pool(rich);
  s = E.dispatch(s, { type: "recruit", key: s.market[1][0], to: "deck" });
  s = E.dispatch(s, { type: "recruit", key: s.market[1][0], to: "deck" });
  assert.throws(() => E.dispatch(s, { type: "recruit", key: s.market[1][0], to: "deck" }), /No recruits left/);
  const t = setup().s;
  t.players[0].pool = pool(rich);
  assert.throws(() => E.dispatch(t, { type: "recruit", key: t.decks[3][0], to: "deck" }), /isn't in the market/);
  assert.throws(() => E.dispatch(t, { type: "recruit", key: t.market[1][0], to: "table" }), /deck or your Hall/);
  t.players[0].pool = pool();
  assert.throws(() => E.dispatch(t, { type: "recruit", key: t.market[1][0], to: "deck" }), /short/);
});

test("moves lists every recruit that can be paid for, to the Hall and the deck, and ending the turn", () => {
  let { s } = setup({ market: ["Harbor Lookout", "The Ashen King"] });
  s.players[0].pool = pool({ ember: 1, shadow: 1, heart: 1 });
  assert.deepEqual(E.moves(s), [{ type: "recruit", key: keyOf("Harbor Lookout"), to: "deck" }, { type: "end" }]);
  s.players[0].pool.light = 1;
  assert.deepEqual(E.moves(s).length, 3);
});

test("dispatch never changes the state it was given", () => {
  const { s } = setup();
  s.players[0].pool = pool(rich);
  const copy = JSON.stringify(s);
  E.dispatch(s, { type: "recruit", key: s.market[1][0], to: "hall" });
  E.dispatch(s, { type: "end" });
  assert.equal(JSON.stringify(s), copy);
});

/* ------------------------------------------------------------ ending a turn */

test("ending the turn: 2 shards go to the vault (Prisms first, then the most-held color), the rest are lost", () => {
  let { s } = setup();
  s.players[0].pool = pool({ tide: 1, ember: 3, prism: 1 });
  s = E.dispatch(s, { type: "end" });
  assert.deepEqual(s.players[0].vault, pool({ prism: 1, ember: 1 }));
});

test("ending the turn: hand and played cards go to the discards and a new hand is drawn", () => {
  let { s } = setup({ hand: ["i-tide", "i-ember"], deck: ["i-heart", "i-light", "i-shadow", "wayfarer", "wayfarer", "wayfarer"] });
  s = E.dispatch(s, { type: "end" });
  const pl = s.players[0];
  assert.equal(pl.hand.length, 5);
  assert.deepEqual(pl.discard.sort(), ["i-ember", "i-tide"]);
  assert.equal(pl.deck.length, 1);
  assert.equal(s.current, 1);
});

/* ------------------------------------------------------------ realms */

test("a realm joins the first player to meet it, with its renown", () => {
  let { s } = setup({ hall: ["Harbor Lookout", "Net Mender", "Pearl Diver", "Lamp Lighter", "Archive Scribe"], market: ["Bell Ringer"] });
  s.realms = [{ key: "skyharbor", owner: null }];
  s.players[0].pool = pool(rich);
  s = E.dispatch(s, { type: "recruit", key: keyOf("Bell Ringer"), to: "hall" });
  assert.equal(s.realms[0].owner, 0);
  assert.equal(s.players[0].renown, 4);
  // Already taken: the rival can't win it over too.
  assert.equal(E.meetsRealm(s, 0, "skyharbor"), true);
});

test("the realms' needs: a Hall of every color, a 14-card deck, 3 purged, 8 played in a turn, 8 in the Hall", () => {
  const { s } = setup({ hall: ["Harbor Lookout", "Coal Runner", "Lockpick", "Field Medic"] });
  assert.equal(E.meetsRealm(s, 0, "library"), false);
  s.players[0].hall.push(keyOf("Lamp Lighter"));
  assert.equal(E.meetsRealm(s, 0, "library"), true);
  s.players[0].discard = Array(14 - E.owned(s, 0).length).fill("i-tide");
  assert.equal(E.meetsRealm(s, 0, "bazaar"), true);
  s.players[0].purged = 3;
  assert.equal(E.meetsRealm(s, 0, "citadel"), true);
  s.players[0].bestPlay = 8;
  assert.equal(E.meetsRealm(s, 0, "parade"), true);
  assert.equal(E.meetsRealm(s, 0, "hall"), false);
  assert.equal(E.realmProgress(s, 0, "hall"), 5 / 8);
});

test("The Grand Parade counts a turn of 8 cards played", () => {
  const big = setup({ hand: ["Tidecaller Mira", "The Drowned Admiral", "Net Mender"], deck: ["i-tide", "i-ember", "i-heart", "i-light", "i-shadow", "wayfarer"] }).s;
  assert.equal(big.players[0].played.length, 3 + 2 + 2 + 1);
  assert.equal(big.players[0].bestPlay, 8);
});

/* ------------------------------------------------------------ the end */

function race(renown, current) {
  const { s } = setup({ current });
  s.players[0].renown = renown[0];
  s.players[1].renown = renown[1];
  return s;
}

test("reaching the target on P1's turn: P2 still gets its turn, then the game ends", () => {
  let s = race([20, 5], 0);
  s = E.dispatch(s, { type: "end" });
  assert.equal(s.phase, "play");
  assert.equal(s.current, 1);
  s = E.dispatch(s, { type: "end" });
  assert.equal(s.phase, "over");
  assert.equal(s.winner, 0);
});

test("reaching the target on P2's turn ends the game at once, and P2 can overtake on that last turn", () => {
  let s = race([21, 22], 1);
  s = E.dispatch(s, { type: "end" });
  assert.equal(s.phase, "over");
  assert.equal(s.winner, 1);
  assert.throws(() => E.dispatch(s, { type: "end" }), /over/);
});

test("ties go to the most realms, then the smaller Hall, then a draw", () => {
  let s = race([20, 20], 1);
  s.realms = [{ key: "library", owner: 1 }];
  assert.equal(E.dispatch(s, { type: "end" }).winner, 1);
  s = race([20, 20], 1);
  s.players[0].hall = [keyOf("Coal Runner")];
  assert.equal(E.dispatch(s, { type: "end" }).winner, 1);
  s = race([20, 20], 1);
  assert.equal(E.dispatch(s, { type: "end" }).winner, null);
});

test("a shorter race ends sooner", () => {
  let s = E.createGame({ seed: 4, target: 15 });
  assert.equal(s.target, 15);
  s.players[0].renown = 15;
  s = E.dispatch(E.dispatch(s, { type: "end" }), { type: "end" });
  assert.equal(s.phase, "over");
});

test("random games, recruiting the first thing affordable, always end with 45 heroes accounted for", () => {
  for (let g = 0; g < 30; g++) {
    let s = E.createGame({ seed: 100 + g });
    let steps = 0;
    while (s.phase === "play" && steps++ < 3000) {
      const m = E.moves(s);
      s = E.dispatch(s, m[(g + steps) % m.length]);
      const where = [1, 2, 3].flatMap((t) => s.market[t].concat(s.decks[t])).concat(...s.players.flatMap((p) => [p.deck, p.hand, p.played, p.discard, p.hall]));
      const heroes = where.filter((k) => !E.CARDS[k].starter);
      assert.equal(new Set(heroes).size, heroes.length, "no hero in two places");
      if (s.phase === "play") assert.equal(heroes.length, 45);
    }
    assert.equal(s.phase, "over", "game " + g + " ended");
  }
});

done();
