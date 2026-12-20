/*
 * Shardkeepers: the AI. Each turn it tries every plan of up to its recruits
 * (each hero in the market, to the deck or to the Hall, in either order) on a copy
 * of the game, scores where each leaves it, and follows the best one move at a time.
 * Works as a page script (window.SK.ai) and in Node.
 *
 * The score weighs renown against what will make renown later: shards per turn
 * from the deck, Hall powers and progress toward the realms. Early on the engine counts for more; near the end, only renown does.
 * Low adds a lot of noise and half the time just takes any hero it can afford,
 * Mid a little noise, High none.
 */
(function (root, factory) {
  const node = typeof module === "object" && module.exports;
  const mod = factory(node ? require("./engine.js") : root.SK.engine, node ? require("../../logic/random.js") : root.HLRandom);
  if (node) module.exports = mod;
  else root.SK.ai = mod;
})(typeof self !== "undefined" ? self : this, function (E, HLRandom) {
  "use strict";

  const NOISE = { low: 6, medium: 4, high: 0 };
  // The weights of the score (kept together so the tests can try others).
  const W = { renown: 2, deck: 0.5, deckTurns: 8, hand: 1.4, rally: 1.6, hoard: 0.35, dawn: 0.45, realm: 1.5, vault: 0.25, waste: 0.12, horizon: 12 };
  const SHARDS = E.COLORS.concat("prism");

  /** Average shards (and renown, and cards drawn) a card of this deck adds to a turn. */
  function deckValue(s, p) {
    const cards = E.owned(s, p);
    if (!cards.length) return 0;
    const colors = {};
    cards.forEach((k) => { const c = E.CARDS[k]; if (!c.starter) colors[c.color] = (colors[c.color] || 0) + 1; });
    let total = 0;
    for (const k of cards) {
      const c = E.CARDS[k];
      let v = SHARDS.reduce((a, x) => a + (c.makes[x] || 0) * (x === "prism" ? 1.25 : 1), 0);
      const fx = (spec, odds) => {
        if (!spec) return 0;
        let w = SHARDS.reduce((a, x) => a + (spec[x] || 0) * (x === "prism" ? 1.25 : 1), 0);
        w += (spec.draw || 0) * 1.6 + (spec.renown || 0) * 1.6 + (spec.rally || 0) * 1.2 + (spec.pilfer || 0) * 0.8 + (spec.purge || 0) * 1.1;
        return w * odds;
      };
      v += fx(c.play, 1);
      // An Ally bonus works when another hero of its color turns up in the same hand.
      if (c.ally) v += fx(c.ally, Math.min(0.9, ((colors[c.color] || 1) - 1) / Math.max(4, cards.length) * E.handSize(s, p) * 1.2));
      total += v;
    }
    // Starting cards dilute the deck; purging them makes every hand better.
    return (total / cards.length) * E.handSize(s, p);
  }

  /** How good the position is for player p, from p's side. */
  function evaluate(s, p) {
    const me = s.players[p];
    if (s.phase === "over") return s.winner === p ? 1000 : s.winner == null ? 0 : -1000;
    const lead = Math.max(me.renown, s.players[1 - p].renown);
    const late = Math.min(1, lead / s.target);          // 0 at the start, 1 at the finish
    const turnsLeft = Math.max(1, (1 - late) * W.horizon);
    let v = me.renown * W.renown;
    // Shards per turn, worth about a renown every few turns while there are turns left.
    v += deckValue(s, p) * W.deck * Math.min(turnsLeft, W.deckTurns);
    // Hall powers.
    v += (E.handSize(s, p) - E.HAND) * W.hand * Math.min(1, turnsLeft / 4);
    v += E.hallPower(s, p, "rally") * W.rally * Math.min(1, turnsLeft / 4);
    v += (E.vaultSize(s, p) - E.VAULT) * W.hoard * Math.min(1, turnsLeft / 4);
    for (const k of me.hall) {
      const d = E.CARDS[k].hall.dawn;
      if (d) v += SHARDS.reduce((a, x) => a + (d[x] || 0), 0) * W.dawn * Math.min(turnsLeft, W.deckTurns);
    }
    // The realms still open: worth chasing when close.
    for (const r of s.realms) {
      if (r.owner != null) continue;
      const mine = E.realmProgress(s, p, r.key);
      v += E.REALM_BY_KEY[r.key].renown * mine * mine * W.realm;
    }
    // Shards waiting in the vault.
    v += SHARDS.reduce((a, x) => a + me.vault[x], 0) * W.vault;
    return v;
  }

  function rngFor(s) {
    const seed = ((s.rng ^ (s.turn * 2654435761)) >>> 0) % 2147483646 + 1;
    return HLRandom.seeded(seed);
  }

  /** The best plan of recruits for the player whose turn it is, as a list of moves (maybe empty). */
  function plan(s, level = "medium") {
    const p = s.current;
    const rng = rngFor(s);
    const noise = NOISE[level] != null ? NOISE[level] : NOISE.medium;
    const recruits = (state) => E.moves(state).filter((m) => m.type === "recruit");
    if (level === "low" && rng() < 0.5) {
      const first = recruits(s);
      if (first.length) return [first[Math.floor(rng() * first.length)]];
    }
    // The score of a plan: the position after it (with what's left stashed), plus noise.
    const score = (state) => {
      let v = evaluate(state, p);
      // Shards left over beyond the vault are lost: a small nudge to spend them.
      const pl = state.players[p];
      v -= Math.max(0, E.poolTotal(pl.pool) - E.vaultSize(state, p)) * W.waste;
      return v + (rng() - 0.5) * noise * 2;
    };
    let best = { moves: [], v: score(s) };
    const search = (state, moves, depth) => {
      if (depth === 0) return;
      for (const m of recruits(state)) {
        const next = E.dispatch(state, m);
        const list = moves.concat([m]);
        const v = score(next);
        if (v > best.v) best = { moves: list, v };
        if (next.players[p].recruits > 0) search(next, list, depth - 1);
      }
    };
    search(s, [], level === "high" ? 3 : 2);
    return best.moves;
  }

  /** The next move for the player whose turn it is: a recruit, or the end of the turn. */
  function chooseAction(s, level = "medium") {
    if (s.phase !== "play") return null;
    const moves = plan(s, level);
    return moves.length ? moves[0] : { type: "end" };
  }

  return { chooseAction, plan, evaluate, deckValue, W };
});
