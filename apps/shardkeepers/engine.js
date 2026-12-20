/*
 * Shardkeepers: the rules. No page here: the cards, the turn and the scoring, as
 * plain functions on a state that is plain data (so it saves as JSON, and Undo is
 * just the state before). Works as a page script (window.SK.engine) and in Node.
 *
 * The game in short: each player has a deck. Every turn your hand of 5 plays
 * itself, making shards; spend them to recruit up to 2 heroes from the market,
 * each either into your deck (it makes shards and uses its power each time you
 * draw it; it goes on top, so you draw it next turn) or into your Hall (for one
 * shard more: its renown, and a lasting Hall power). First to 20 renown, and the round is finished so both have had as
 * many turns.
 *
 * Shuffles use HLRandom.shuffle fed by HLRandom.seeded, with the next seed kept in
 * state.rng, so a saved game carries on exactly.
 */
(function (root, factory) {
  const node = typeof module === "object" && module.exports;
  const mod = factory(node ? require("../../logic/random.js") : root.HLRandom);
  if (node) module.exports = mod;
  else {
    root.SK = root.SK || {};
    root.SK.engine = mod;
  }
})(typeof self !== "undefined" ? self : this, function (HLRandom) {
  "use strict";

  /** The five shard colors, in the order they're always shown. Prism shards are wild. */
  const COLORS = ["tide", "ember", "shadow", "heart", "light"];
  const SHARD = {
    tide: { name: "Tide" }, ember: { name: "Ember" }, shadow: { name: "Shadow" },
    heart: { name: "Heart" }, light: { name: "Light" }, prism: { name: "Prism" },
  };
  const COLOR_GIFT = {
    tide: "Tide heroes draw more cards.",
    ember: "Ember heroes make the most shards, and more at dawn.",
    shadow: "Shadow heroes pilfer from your rival's vault, and keep more in yours.",
    heart: "Heart heroes earn the most renown.",
    light: "Light heroes make wild Prism shards and purge your starting cards.",
  };

  const TARGET = 20;        // renown to win
  const HAND = 5;           // cards drawn each turn
  const MAX_HAND = 7;
  const RECRUITS = 2;       // heroes a turn
  const VAULT = 2;          // shards kept from one turn to the next
  const HALL_FEE = 1;       // a hero placed in the Hall costs this many more shards, of any color

  /* ------------------------------------------------------------ the cards */

  // What each slot costs, as offsets into COLORS from the hero's own color (0 is its
  // own, 1 to 4 the others in turn), so every color's heroes cost the same overall.
  const COSTS = {
    1: [{ 1: 1, 2: 1, 3: 1 }, { 1: 2, 4: 1 }, { 2: 2, 3: 2 }, { 4: 3 }],
    2: [{ 1: 2, 2: 2, 3: 2 }, { 0: 2, 1: 2, 4: 2 }, { 3: 4, 4: 2 }],
    3: [{ 1: 3, 2: 3, 3: 3 }, { 0: 4, 4: 5 }],
  };

  // Each color's heroes, slot by slot: [name, makes, play, ally, hall].
  // makes: { own, prism } shards when played. play: what it does when played.
  // ally: what it does when another hero of its color is played the same turn.
  // hall: renown, and any lasting power, while it stands in your Hall.
  const HEROES = {
    tide: [
      ["Harbor Lookout", { own: 2 }, null, null, { renown: 0 }],
      ["Net Mender", { own: 1 }, { draw: 1 }, null, { renown: 0 }],
      ["Pearl Diver", { own: 1 }, null, { draw: 1 }, { renown: 0 }],
      ["Lighthouse Keeper", { own: 1 }, null, null, { renown: 0, hand: 1 }],
      ["Tidecaller Mira", { own: 2 }, { draw: 2 }, null, { renown: 2 }],
      ["Stormglass Sage", { own: 3 }, null, { draw: 1 }, { renown: 2 }],
      ["Kelp Warden Toma", { own: 2 }, null, null, { renown: 2, hand: 1 }],
      ["The Drowned Admiral", { own: 3 }, { draw: 2 }, null, { renown: 4 }],
      ["Queen of the Undertow", { own: 2, prism: 2 }, null, null, { renown: 3, hand: 1 }],
    ],
    ember: [
      ["Bellows Apprentice", { own: 2 }, null, null, { renown: 0 }],
      ["Coal Runner", { own: 3 }, null, null, { renown: 0 }],
      ["Kiln Tender", { own: 2 }, null, { prism: 1 }, { renown: 0 }],
      ["Torchbearer", { own: 1 }, null, null, { renown: 0, dawn: { own: 1 } }],
      ["Smith-Captain Brann", { own: 3 }, null, { own: 2 }, { renown: 2 }],
      ["Furnace Monk Daro", { own: 2 }, { rally: 1 }, null, { renown: 2 }],
      ["Magma Dancer Ves", { own: 2 }, null, null, { renown: 2, dawn: { prism: 1 } }],
      ["The Ashen King", { own: 5 }, null, null, { renown: 4 }],
      ["Phoenix Matron", { own: 3 }, { rally: 1 }, null, { renown: 3, dawn: { own: 2 } }],
    ],
    shadow: [
      ["Alley Lookout", { own: 2 }, null, null, { renown: 0 }],
      ["Lockpick", { own: 1 }, { pilfer: 1 }, null, { renown: 0 }],
      ["Candle Thief", { own: 2 }, null, { pilfer: 1 }, { renown: 0 }],
      ["Rumor Broker", { own: 1 }, null, null, { renown: 0, hoard: 2 }],
      ["Nightblade Sefa", { own: 2 }, { pilfer: 2 }, null, { renown: 2 }],
      ["Spymaster Corvin", { own: 3 }, null, { prism: 2 }, { renown: 2 }],
      ["Veil Witch Oona", { own: 2 }, null, null, { renown: 2, hoard: 2 }],
      ["The Velvet Regent", { own: 3, prism: 1 }, { pilfer: 2 }, null, { renown: 4 }],
      ["The Unseen Hand", { own: 2, prism: 1 }, null, null, { renown: 3, hoard: 2, pilfer: 1 }],
    ],
    heart: [
      ["Field Medic", { own: 2 }, null, null, { renown: 0 }],
      ["Shield Squire", { own: 1 }, { renown: 1 }, null, { renown: 0 }],
      ["Banner Runner", { own: 2 }, null, { renown: 1 }, { renown: 0 }],
      ["Shrine Keeper", { own: 1 }, null, null, { renown: 1 }],
      ["Knight-Healer Amara", { own: 2 }, { renown: 1 }, { renown: 1 }, { renown: 2 }],
      ["Oathsworn Bryn", { own: 3 }, null, null, { renown: 3 }],
      ["Lionheart Tavo", { own: 1 }, null, null, { renown: 4 }],
      ["The Iron Saint", { own: 2 }, { renown: 2 }, null, { renown: 5 }],
      ["Lord Protector Hale", { own: 3 }, null, { renown: 2 }, { renown: 4 }],
    ],
    light: [
      ["Lamp Lighter", { own: 2 }, null, null, { renown: 0 }],
      ["Archive Scribe", { prism: 1 }, { purge: 1 }, null, { renown: 0 }],
      ["Star Counter", { own: 1, prism: 1 }, null, { purge: 1 }, { renown: 0 }],
      ["Bell Ringer", { own: 1 }, null, null, { renown: 0, rally: 1 }],
      ["Lightweaver Sol", { own: 1, prism: 2 }, null, null, { renown: 2 }],
      ["Dawn Cantor Lia", { own: 2 }, { purge: 1 }, { prism: 1 }, { renown: 2 }],
      ["Clockwork Sage", { own: 2 }, null, null, { renown: 2, rally: 1 }],
      ["The Gilded Oracle", { own: 2, prism: 2 }, { purge: 1 }, null, { renown: 4 }],
      ["The Prism Throne", { prism: 4 }, null, null, { renown: 3, dawn: { prism: 1 } }],
    ],
  };

  /** Turn { own, prism } into real shard colors for a hero of `color`. */
  function shards(spec, color) {
    if (!spec) return null;
    const out = {};
    for (const [k, n] of Object.entries(spec)) {
      if (k === "own") out[color] = (out[color] || 0) + n;
      else if (k === "prism" || COLORS.includes(k)) out[k] = (out[k] || 0) + n;
      else out[k] = n;
    }
    return out;
  }

  const CARDS = {};
  const HERO_KEYS = { 1: [], 2: [], 3: [] };
  COLORS.forEach((color, ci) => {
    let slot = 0;
    [1, 2, 3].forEach((tier) => {
      COSTS[tier].forEach((pattern) => {
        const [name, makes, play, ally, hall] = HEROES[color][slot++];
        const cost = {};
        COLORS.forEach((c, k) => {
          const n = pattern[(k - ci + 5) % 5];
          if (n) cost[c] = n;
        });
        const key = color[0] + tier + "-" + slot;
        const h = Object.assign({}, hall);
        if (h.dawn) h.dawn = shards(h.dawn, color);
        CARDS[key] = { key, tier, color, name, cost, makes: shards(makes, color), play: shards(play, color), ally: shards(ally, color), hall: h };
        HERO_KEYS[tier].push(key);
      });
    });
  });
  // The starting cards: an Initiate of each color, and three Wayfarers who make a Prism.
  COLORS.forEach((color) => {
    CARDS["i-" + color] = { key: "i-" + color, tier: 0, color, name: SHARD[color].name + " Initiate", cost: {}, makes: { [color]: 1 }, play: null, ally: null, hall: { renown: 0 }, starter: true };
  });
  CARDS.wayfarer = { key: "wayfarer", tier: 0, color: "prism", name: "Wayfarer", cost: {}, makes: { prism: 1 }, play: null, ally: null, hall: { renown: 0 }, starter: true };
  const STARTERS = COLORS.map((c) => "i-" + c).concat(["wayfarer", "wayfarer", "wayfarer"]);

  /* ------------------------------------------------------------ the realms */

  const hallCount = (s, p, color) => s.players[p].hall.filter((k) => CARDS[k].color === color).length;
  const pair = (a, b) => (s, p) => [Math.min(1, hallCount(s, p, a) / 3), Math.min(1, hallCount(s, p, b) / 3)];
  const REALMS = [
    { key: "skyharbor", name: "Skyharbor", renown: 4, text: "3 Tide and 3 Light heroes in your Hall", parts: pair("tide", "light") },
    { key: "forge", name: "The Ember Forge", renown: 4, text: "3 Ember and 3 Heart heroes in your Hall", parts: pair("ember", "heart") },
    { key: "market", name: "The Night Market", renown: 4, text: "3 Ember and 3 Shadow heroes in your Hall", parts: pair("ember", "shadow") },
    { key: "keep", name: "Tidewatch Keep", renown: 4, text: "3 Tide and 3 Shadow heroes in your Hall", parts: pair("tide", "shadow") },
    { key: "heartwood", name: "Heartwood", renown: 4, text: "3 Heart and 3 Light heroes in your Hall", parts: pair("heart", "light") },
    { key: "library", name: "The Sunken Library", renown: 3, text: "A hero of every color in your Hall", parts: (s, p) => COLORS.map((c) => Math.min(1, hallCount(s, p, c))) },
    { key: "bazaar", name: "Lantern Bazaar", renown: 3, text: "14 cards in your deck (not counting your Hall)", parts: (s, p) => [Math.min(1, deckSize(s, p) / 14)] },
    { key: "citadel", name: "The Glass Citadel", renown: 3, text: "Purge 3 starting cards", parts: (s, p) => [Math.min(1, s.players[p].purged / 3)] },
    { key: "parade", name: "The Grand Parade", renown: 4, text: "Play 8 cards in one turn", parts: (s, p) => [Math.min(1, s.players[p].bestPlay / 8)] },
    { key: "hall", name: "The High Hall", renown: 4, text: "8 heroes in your Hall", parts: (s, p) => [Math.min(1, s.players[p].hall.length / 8)] },
  ];
  const REALM_BY_KEY = Object.fromEntries(REALMS.map((r) => [r.key, r]));
  /** How close player p is to a realm, 0 to 1. */
  function realmProgress(s, p, key) {
    const parts = REALM_BY_KEY[key].parts(s, p);
    return parts.reduce((a, b) => a + b, 0) / parts.length;
  }
  const meetsRealm = (s, p, key) => REALM_BY_KEY[key].parts(s, p).every((x) => x >= 1);

  /* ------------------------------------------------------------ helpers */

  const clone = (s) => JSON.parse(JSON.stringify(s));
  const emptyPool = () => ({ tide: 0, ember: 0, shadow: 0, heart: 0, light: 0, prism: 0 });
  const poolTotal = (pool) => Object.values(pool).reduce((a, b) => a + b, 0);

  function rand(s) {
    const next = HLRandom.seeded(s.rng);
    next();
    const value = next();
    s.rng = Math.floor(next() * 2147483646) + 1;
    return value;
  }
  const shuffleInPlace = (s, list) => HLRandom.shuffle(list, () => rand(s));

  /** Every card a player owns outside the Hall: deck, hand, played and discards. */
  const owned = (s, p) => { const pl = s.players[p]; return pl.deck.concat(pl.hand, pl.played, pl.discard); };
  const deckSize = (s, p) => owned(s, p).length;
  const hallPower = (s, p, power) => s.players[p].hall.reduce((a, k) => a + (CARDS[k].hall[power] || 0), 0);
  const handSize = (s, p) => Math.min(MAX_HAND, HAND + hallPower(s, p, "hand"));
  const vaultSize = (s, p) => VAULT + hallPower(s, p, "hoard");
  const renownOf = (s, p) => s.players[p].renown;

  /** What a hero costs: { color: n }. (A function, so a later rule could change prices.) */
  const costFor = (s, p, key) => Object.assign({}, CARDS[key].cost);

  /**
   * How many shards short player p is of recruiting this hero to "deck" or "hall":
   * Prisms cover any color, and the Hall's fee takes any shard left over.
   */
  function shortfall(s, p, key, to = "deck") {
    const pool = s.players[p].pool;
    let need = 0;
    let spare = pool.prism;
    for (const c of COLORS) {
      const n = costFor(s, p, key)[c] || 0;
      need += Math.max(0, n - pool[c]);
      spare += Math.max(0, pool[c] - n);
    }
    const short = Math.max(0, need - pool.prism);
    if (to !== "hall") return short;
    return short + Math.max(0, HALL_FEE - (spare - need));
  }

  const inMarket = (s, key) => [1, 2, 3].some((t) => s.market[t].includes(key));

  /** Can the player whose turn it is recruit this hero now (to "deck" or "hall")? */
  function canRecruit(s, key, to = "deck") {
    if (s.phase !== "play") return false;
    const pl = s.players[s.current];
    return inMarket(s, key) && pl.recruits > 0 && shortfall(s, s.current, key, to) === 0;
  }

  function log(s, text, kind = "info") {
    s.log.push({ text, kind, turn: s.turn, p: s.current });
    if (s.log.length > 60) s.log.splice(0, s.log.length - 60);
  }

  const NAMES = ["P1", "P2"];
  const plural = (n, word) => n + " " + word + (n === 1 ? "" : "s");
  function shardText(pool) {
    const bits = COLORS.concat("prism").filter((c) => pool[c]).map((c) => pool[c] + " " + SHARD[c].name);
    return bits.length ? bits.join(", ") : "nothing";
  }

  /* ------------------------------------------------------------ a turn */

  function draw(s, p, n) {
    const pl = s.players[p];
    const got = [];
    for (let i = 0; i < n; i++) {
      if (!pl.deck.length) {
        if (!pl.discard.length) break;
        pl.deck = shuffleInPlace(s, pl.discard.splice(0));
      }
      got.push(pl.deck.pop());
    }
    return got;
  }

  function gain(pool, spec, mult = 1) {
    for (const c of COLORS.concat("prism")) if (spec[c]) pool[c] += spec[c] * mult;
  }

  /** Take up to n shards from the rival's vault; for each it lacks, a Prism instead. */
  function pilfer(s, p, n) {
    const rival = s.players[1 - p];
    const pl = s.players[p];
    let took = 0;
    for (let i = 0; i < n; i++) {
      const c = COLORS.concat("prism").filter((k) => rival.vault[k] > 0).sort((a, b) => rival.vault[b] - rival.vault[a])[0];
      if (c) { rival.vault[c]--; pl.pool[c]++; took++; }
      else pl.pool.prism++;
    }
    return took;
  }

  /** Purge a starting card: one played this turn if there is one, else one in the discards. */
  function purge(s, p) {
    const pl = s.players[p];
    const order = (list) => list.map((k, i) => [k, i]).filter(([k]) => CARDS[k].starter).sort((a, b) => (a[0] === "wayfarer") - (b[0] === "wayfarer"));
    let pick = order(pl.played)[0];
    if (pick) { pl.played.splice(pick[1], 1); }
    else {
      pick = order(pl.discard)[0];
      if (!pick) return null;
      pl.discard.splice(pick[1], 1);
    }
    pl.purged++;
    return pick[0];
  }

  /** Use a play or ally effect for player p. */
  function effect(s, p, fx, queue, said) {
    const pl = s.players[p];
    if (!fx) return;
    gain(pl.pool, fx);
    if (fx.draw) queue.push(...draw(s, p, fx.draw));
    if (fx.renown) { pl.renown += fx.renown; said.renown += fx.renown; }
    if (fx.rally) pl.recruits += fx.rally;
    if (fx.pilfer) said.pilfered += pilfer(s, p, fx.pilfer);
    if (fx.purge) said.purgeDue += fx.purge; // once the hand has played, so it can find a starting card
  }

  /**
   * The start of a turn (exported for the tests): the vault opens into the pool, the Hall's dawn powers
   * work, and the hand plays itself. Each Ally bonus works once, when another hero
   * of its color has been played this turn (cards drawn by a power play too).
   */
  function startTurn(s) {
    const p = s.current;
    const pl = s.players[p];
    pl.pool = emptyPool();
    gain(pl.pool, pl.vault);
    pl.vault = emptyPool();
    pl.recruits = RECRUITS + hallPower(s, p, "rally");
    const said = { renown: 0, pilfered: 0, purged: [], purgeDue: 0 };
    for (const k of pl.hall) {
      const h = CARDS[k].hall;
      if (h.dawn) gain(pl.pool, h.dawn);
      if (h.pilfer) said.pilfered += pilfer(s, p, h.pilfer);
    }
    const queue = pl.hand.splice(0);
    const allied = new Set();
    let guard = 0;
    while (guard++ < 200) {
      while (queue.length) {
        const k = queue.shift();
        const card = CARDS[k];
        pl.played.push(k);
        gain(pl.pool, card.makes);
        effect(s, p, card.play, queue, said);
      }
      for (; said.purgeDue > 0; said.purgeDue--) {
        const k = purge(s, p);
        if (k) said.purged.push(CARDS[k].name);
      }
      // Allies: a hero whose color has another hero played this turn.
      const counts = {};
      pl.played.forEach((k) => { if (!CARDS[k].starter) counts[CARDS[k].color] = (counts[CARDS[k].color] || 0) + 1; });
      let any = false;
      pl.played.forEach((k, i) => {
        const card = CARDS[k];
        const id = k + "#" + i;
        if (card.ally && !allied.has(id) && counts[card.color] >= 2) {
          allied.add(id);
          any = true;
          effect(s, p, card.ally, queue, said);
        }
      });
      if (!any && !queue.length) break;
    }
    pl.bestPlay = Math.max(pl.bestPlay, pl.played.length);
    s.playedThisTurn = pl.played.length;
    let line = `${NAMES[p]} played ${plural(pl.played.length, "card")}: ${shardText(pl.pool)}`;
    if (said.renown) line += `, and ${said.renown} renown`;
    line += ".";
    if (said.pilfered) line += ` Pilfered ${plural(said.pilfered, "shard")}.`;
    if (said.purged.length) line += ` Purged ${said.purged.join(" and ")}.`;
    log(s, line, "play");
    s.events.push({ type: "turn", p });
    claimRealms(s, p);
  }

  /** Any realm player p now meets joins them, first come first served. */
  function claimRealms(s, p) {
    for (const r of s.realms) {
      if (r.owner == null && meetsRealm(s, p, r.key)) {
        r.owner = p;
        s.players[p].renown += REALM_BY_KEY[r.key].renown;
        log(s, `${NAMES[p]} won over ${REALM_BY_KEY[r.key].name} (+${REALM_BY_KEY[r.key].renown} renown).`, "realm");
        s.events.push({ type: "realm", p, key: r.key });
      }
    }
  }

  function refill(s, tier) {
    while (s.market[tier].length < 3 && s.decks[tier].length) s.market[tier].push(s.decks[tier].pop());
  }

  /**
   * Pay for a hero from player p's pool: its colors first, Prisms for the rest; the
   * Hall's fee from the color left over most, a Prism only if nothing else is left.
   */
  function pay(s, p, key, to) {
    const pool = s.players[p].pool;
    for (const [c, n] of Object.entries(costFor(s, p, key))) {
      const own = Math.min(n, pool[c]);
      pool[c] -= own;
      pool.prism -= n - own;
    }
    if (to !== "hall") return;
    for (let i = 0; i < HALL_FEE; i++) {
      const c = COLORS.slice().sort((a, b) => pool[b] - pool[a])[0];
      if (pool[c] > 0) pool[c]--;
      else pool.prism--;
    }
  }

  /** The unspent shards go to the vault, up to its size: Prisms first, then the colors you hold most of. */
  function stash(s, p) {
    const pl = s.players[p];
    let room = vaultSize(s, p);
    const kept = emptyPool();
    const order = ["prism"].concat(COLORS.slice().sort((a, b) => pl.pool[b] - pl.pool[a]));
    for (const c of order) {
      const n = Math.min(room, pl.pool[c]);
      kept[c] = n;
      room -= n;
    }
    pl.vault = kept;
    pl.pool = emptyPool();
  }

  function endTurn(s) {
    const p = s.current;
    const pl = s.players[p];
    stash(s, p);
    pl.discard.push(...pl.played.splice(0), ...pl.hand.splice(0));
    pl.hand = draw(s, p, handSize(s, p));
    claimRealms(s, p);
    pl.turns++;
    // The race ends at the end of a round (after P2's turn), so both have had as many turns.
    if (p === 1 && s.players.some((x) => x.renown >= s.target)) return finish(s);
    if (p === 1 && s.turn >= 80) return finish(s);
    s.current = 1 - p;
    s.turn++;
    startTurn(s);
  }

  function finish(s) {
    s.phase = "over";
    const [a, b] = s.players;
    const key = (x) => [x.renown, x.realms, -x.hall.length];
    a.realms = s.realms.filter((r) => r.owner === 0).length;
    b.realms = s.realms.filter((r) => r.owner === 1).length;
    const ka = key(a), kb = key(b);
    let winner = null;
    for (let i = 0; i < ka.length && winner == null; i++) if (ka[i] !== kb[i]) winner = ka[i] > kb[i] ? 0 : 1;
    s.winner = winner;
    log(s, winner == null ? "It's a draw." : `${NAMES[winner]} wins with ${s.players[winner].renown} renown.`, "win");
    s.events.push({ type: "over", winner });
  }

  /* ------------------------------------------------------------ the game */

  function createGame({ seed, target = TARGET } = {}) {
    const s = {
      v: 1,
      rng: ((seed == null ? Math.random() * 2 ** 31 : seed) >>> 0) % 2147483646 + 1, // shared-ok: a fresh seed for a new game
      phase: "play",
      target,
      turn: 1,
      current: 0,
      winner: null,
      players: [0, 1].map(() => ({ deck: [], hand: [], played: [], discard: [], hall: [], pool: emptyPool(), vault: emptyPool(), renown: 0, recruits: RECRUITS, purged: 0, bestPlay: 0, turns: 0, realms: 0 })),
      market: { 1: [], 2: [], 3: [] },
      decks: { 1: HERO_KEYS[1].slice(), 2: HERO_KEYS[2].slice(), 3: HERO_KEYS[3].slice() },
      realms: [],
      log: [],
      events: [],
      playedThisTurn: 0,
    };
    [1, 2, 3].forEach((t) => { shuffleInPlace(s, s.decks[t]); refill(s, t); });
    s.realms = shuffleInPlace(s, REALMS.map((r) => r.key)).slice(0, 4).map((key) => ({ key, owner: null }));
    s.players.forEach((pl, p) => {
      pl.deck = shuffleInPlace(s, STARTERS.slice());
      pl.hand = draw(s, p, HAND);
    });
    // P2 moves second, so it starts with a Prism in its vault.
    s.players[1].vault.prism = 1;
    log(s, "A new game: first to " + target + " renown.", "system");
    startTurn(s);
    return s;
  }

  /**
   * Make a move for the player whose turn it is, giving back the new state (the old
   * one is left alone). Moves: { type: "recruit", key, to: "deck" | "hall" } and
   * { type: "end" }. Throws with a reason if the move isn't allowed.
   */
  function dispatch(state, action) {
    if (state.phase !== "play") throw new Error("The game is over");
    const s = clone(state);
    s.events = [];
    const p = s.current;
    const pl = s.players[p];
    if (action.type === "recruit") {
      const card = CARDS[action.key];
      if (!card || !inMarket(s, action.key)) throw new Error("That hero isn't in the market");
      if (action.to !== "deck" && action.to !== "hall") throw new Error("Recruit to your deck or your Hall");
      if (pl.recruits <= 0) throw new Error("No recruits left this turn");
      const short = shortfall(s, p, action.key, action.to);
      if (short) throw new Error(`${short} shard${short === 1 ? "" : "s"} short`);
      pay(s, p, action.key, action.to);
      pl.recruits--;
      const row = s.market[card.tier];
      row.splice(row.indexOf(action.key), 1);
      refill(s, card.tier);
      if (action.to === "hall") {
        pl.hall.push(action.key);
        pl.renown += card.hall.renown;
      }
      // A hero recruited to the deck goes on top of it, to be drawn next turn.
      else pl.deck.push(action.key);
      log(s, `${NAMES[p]} recruited ${card.name} to ${action.to === "hall" ? "the Hall" : "the deck"}.`, "recruit");
      s.events.push({ type: "recruit", p, key: action.key, to: action.to });
      claimRealms(s, p);
      return s;
    }
    if (action.type === "end") {
      endTurn(s);
      return s;
    }
    throw new Error("Unknown move");
  }

  /** Every move the player whose turn it is could make now. */
  function moves(s) {
    if (s.phase !== "play") return [];
    const out = [];
    for (const t of [3, 2, 1]) for (const key of s.market[t]) {
      for (const to of ["hall", "deck"]) if (canRecruit(s, key, to)) out.push({ type: "recruit", key, to });
    }
    out.push({ type: "end" });
    return out;
  }

  /** A hero's powers in words: { makes, play, ally, hall }. */
  function describe(key) {
    const c = CARDS[key];
    const fx = (spec) => {
      if (!spec) return "";
      const bits = [];
      const made = COLORS.concat("prism").filter((k) => spec[k]).map((k) => spec[k] + " " + SHARD[k].name);
      if (made.length) bits.push("+" + made.join(", +"));
      if (spec.draw) bits.push(`draw ${plural(spec.draw, "card")}`);
      if (spec.renown) bits.push(`+${spec.renown} renown`);
      if (spec.rally) bits.push(`+${spec.rally} recruit this turn`);
      if (spec.pilfer) bits.push(`pilfer ${spec.pilfer}`);
      if (spec.purge) bits.push("purge a starting card");
      return bits.join(", ");
    };
    const h = c.hall;
    const hall = [];
    if (h.hand) hall.push(`draw ${h.hand} more card${h.hand === 1 ? "" : "s"} each turn`);
    if (h.dawn) hall.push(`+${COLORS.concat("prism").filter((k) => h.dawn[k]).map((k) => h.dawn[k] + " " + SHARD[k].name).join(", +")} each turn`);
    if (h.hoard) hall.push(`vault holds ${h.hoard} more`);
    if (h.rally) hall.push(`+${h.rally} recruit each turn`);
    if (h.pilfer) hall.push(`pilfer ${h.pilfer} each turn`);
    return { makes: fx(c.makes), play: fx(c.play), ally: fx(c.ally), hall: hall.join(", ") };
  }

  return {
    COLORS, SHARD, COLOR_GIFT, CARDS, HERO_KEYS, STARTERS, REALMS, REALM_BY_KEY,
    TARGET, HAND, MAX_HAND, RECRUITS, VAULT, HALL_FEE,
    createGame, dispatch, moves, startTurn, canRecruit, costFor, shortfall, hallCount, hallPower,
    handSize, vaultSize, deckSize, owned, realmProgress, meetsRealm, renownOf, describe, clone, poolTotal, emptyPool,
  };
});
