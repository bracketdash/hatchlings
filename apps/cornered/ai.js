/*
 * Cornered!: the computer opponent
 * Plans a full turn on a copy of the game state using a heuristic evaluation
 * and (on Hard) a small beam search over order sequences.
 */
(function (root) {
  'use strict';
  var E = (typeof module !== 'undefined' && module.exports) ? require('./engine.js') : root.Cornered.Engine;
  var R = E.RULES, T = E.TERRAIN;

  var LEVELS = {
    easy:   { name: 'Low',       noise: 4.0, threat: 0.35, beam: 1, keepCare: 0.5 },
    normal: { name: 'Mid',       noise: 0.6, threat: 0.75, beam: 1, keepCare: 1 },
    hard:   { name: 'High',      noise: 0,   threat: 0.85, beam: 4, keepCare: 1 }
  };

  var W = {
    troop: 1.0,
    tile: 1.3,
    income: 2.6,
    cutTroop: 0.6,
    glory: 1.6,
    gloryRate: 3.2,
    offense: 0.3,
    advance: 0.12,
    crownPresence: 0.45,
    objective: 1.0
  };

  function tileValue(s, i) {
    var t = s.tiles[i].terrain;
    if (t === 'village') return 3;
    if (t === 'crown') return 4;
    if (t === 'hill') return 0.6;
    return 0;
  }

  // Potential attack strength player `y` could bring against tile `i` on their next turn.
  // `bonus` = reinforcements y could add to one supplied stack before attacking.
  function attackPotential(s, i, y, sup, bonus) {
    var nb = E.neighbors(s, i), adj = [], k;
    for (k = 0; k < nb.length; k++) if (s.tiles[nb[k]].owner === y) adj.push(nb[k]);
    if (!adj.length) return { best: 0, stacks: [] };
    var stacks = [], totalSupport = 0;
    for (k = 0; k < adj.length; k++) {
      var tr = s.tiles[adj[k]].troops;
      var reach = sup[adj[k]] ? Math.min(R.CAP, tr + bonus) : tr;
      stacks.push({ base: tr - 1, boosted: reach - 1, support: Math.floor(tr / 2) });
      totalSupport += Math.floor(tr / 2);
    }
    var best = 0;
    for (k = 0; k < stacks.length; k++) {
      var a = stacks[k].boosted + totalSupport - stacks[k].support;
      if (a > best) best = a;
    }
    stacks.sort(function (a, b) { return b.boosted - a.boosted; });
    return { best: best, stacks: stacks };
  }

  function evaluate(s, p, cfg) {
    cfg = cfg || LEVELS.normal;
    if (s.phase === 'over') {
      if (s.winner === p) return 1e6;
      if (s.winner === -1) return 0;
      return -1e6;
    }
    var o = 1 - p, sup = [E.supplied(s, 0), E.supplied(s, 1)];
    var inc = [incomeFrom(s, sup[0]), incomeFrom(s, sup[1])];
    var score = 0, i, sign;
    // who moves next after the current planning player's turn ends: the opponent of s.current
    var nextMover = 1 - s.current;
    for (i = 0; i < s.tiles.length; i++) {
      var t = s.tiles[i];
      if (t.owner < 0) continue;
      var x = t.owner, y = 1 - x;
      sign = x === p ? 1 : -1;
      var v = t.troops * W.troop + W.tile + tileValue(s, i) * 0.5;
      if (!sup[x][i]) v -= t.troops * W.cutTroop + 0.8;
      // advance: troops closer to the enemy keep are a little more useful
      var d = E.distance(s, i, s.keeps[y]);
      v += W.advance * (t.troops - 1) * (1 - d / (2 * s.size));
      // threats
      var bonus = y === nextMover ? inc[y] : 0;
      var pot = attackPotential(s, i, y, sup[y], bonus);
      if (pot.best > 0) {
        var bonusDef = T[t.terrain].def + (t.fort && x !== nextMover ? R.FORT_BONUS : 0);
        var def = t.troops + bonusDef;
        var isKeep = i === s.keeps[x];
        if (isKeep) {
          // allow the attacker to soften the keep with probes from its other stacks
          var troops = t.troops, probes = 0;
          for (var k = 1; k < pot.stacks.length && probes < 2; k++) {
            if (pot.stacks[k].boosted > 0) { troops = Math.max(1, troops - Math.floor(pot.stacks[k].base / 2)); probes++; }
          }
          var defAfter = troops + bonusDef;
          if (pot.best > defAfter) {
            var keepLoss = x === nextMover ? 25 : 400 * cfg.keepCare;
            v -= keepLoss;
          } else if (pot.best >= defAfter - 1) {
            v -= x === nextMover ? 1 : 6 * cfg.keepCare;
          }
        } else if (pot.best > def) {
          var loss = t.troops + W.tile + tileValue(s, i) + 1;
          v -= loss * (x === nextMover ? W.offense : cfg.threat);
        }
      }
      // presence around the Crown: being able to contest it matters
      if (s.crown >= 0) {
        var dc = E.distance(s, i, s.crown);
        if (dc <= 2) v += W.crownPresence * t.troops * (3 - dc) / 3;
      }
      score += sign * v;
    }
    score += W.income * (inc[p] - inc[o]);
    score += W.objective * (objectivePull(s, p) - objectivePull(s, o));
    // Glory: banked glory plus the rate each side is currently earning
    var rate = [E.gloryRate(s, 0, sup[0]), E.gloryRate(s, 1, sup[1])];
    var target = s.gloryTarget || R.GLORY_TARGET;
    for (var x = 0; x < 2; x++) {
      sign = x === p ? 1 : -1;
      var gv = W.glory * s.glory[x] + W.gloryRate * rate[x];
      // closer to the finish line, each point is worth more
      gv *= 1 + s.glory[x] / target;
      if (x === nextMover && s.glory[x] + rate[x] >= target) gv = 5e5; // wins at the start of their turn
      score += sign * gv;
    }
    return score;
  }

  // How well placed player x's troops are to grab objectives (villages / crown) they don't own.
  function objectivePull(s, x) {
    var objs = s._objectives;
    if (!objs) {
      objs = [];
      for (var i = 0; i < s.tiles.length; i++) if (T[s.tiles[i].terrain].glory > 0) objs.push(i);
      s._objectives = objs;
    }
    var total = 0;
    for (var k = 0; k < objs.length; k++) {
      var o = objs[k];
      if (s.tiles[o].owner === x) continue;
      var best = 0;
      for (var j = 0; j < s.tiles.length; j++) {
        var t = s.tiles[j];
        if (t.owner !== x || t.troops < 2) continue;
        var d = E.distance(s, j, o);
        if (d > 5) continue;
        var v = Math.min(t.troops - 1, 3) / (1 + d);
        if (v > best) best = v;
      }
      total += best * T[s.tiles[o].terrain].glory;
    }
    return total;
  }

  function incomeFrom(s, sup) {
    var count = 0, extra = 0;
    for (var k in sup) { count++; extra += T[s.tiles[+k].terrain].income; }
    return R.BASE_INCOME + Math.floor(count / R.TILES_PER_INCOME) + extra;
  }

  function nearEnemy(s, i, p) {
    var nb = E.neighbors(s, i);
    for (var k = 0; k < nb.length; k++) {
      if (s.tiles[nb[k]].owner === 1 - p) return true;
      var nb2 = E.neighbors(s, nb[k]);
      for (var j = 0; j < nb2.length; j++) if (s.tiles[nb2[j]].owner === 1 - p) return true;
    }
    return false;
  }

  function orderCandidates(s) {
    var p = s.current, out = [], i, j;
    for (i = 0; i < s.tiles.length; i++) {
      var t = s.tiles[i];
      if (t.owner !== p) continue;
      if (!t.fort && nearEnemy(s, i, p)) out.push({ type: 'fortify', idx: i });
      if (t.troops < 2) continue;
      var targets = E.targetsFrom(s, i), max = t.troops - 1;
      for (j = 0; j < targets.length; j++) {
        var to = targets[j], d = s.tiles[to];
        if (d.owner === p) {
          out.push({ type: 'move', from: i, to: to, n: Math.min(max, R.CAP - d.troops) });
          if (max >= 3 && R.CAP - d.troops >= 2) out.push({ type: 'move', from: i, to: to, n: Math.floor(max / 2) });
        } else if (d.owner === -1) {
          out.push({ type: 'move', from: i, to: to, n: max });
          if (max >= 2) out.push({ type: 'move', from: i, to: to, n: 1 });
          if (max >= 4) out.push({ type: 'move', from: i, to: to, n: 2 });
        } else {
          var f = E.forecast(s, i, to, max);
          out.push({ type: 'move', from: i, to: to, n: max });
          if (f.minToWin && f.minToWin < max) out.push({ type: 'move', from: i, to: to, n: f.minToWin });
        }
      }
    }
    return out;
  }

  function simulate(s, action) {
    var s2 = E.cloneLite(s);
    var r = E.apply(s2, action);
    return r.ok ? s2 : null;
  }

  function planMuster(s, cfg, rand) {
    var actions = [], p = s.current, cur = E.cloneLite(s), guard = 0;
    while (cur.phase === 'muster' && cur.reinforcements > 0 && guard++ < 50) {
      var spots = E.placeableTiles(cur), best = null, bestV = -Infinity;
      for (var k = 0; k < spots.length; k++) {
        var s2 = simulate(cur, { type: 'place', idx: spots[k] });
        if (!s2) continue;
        // judge placements as if orders were still to come: offensive potential matters
        var v = evaluate(s2, p, cfg) + stagingBonus(s2, spots[k], p) + (rand() - 0.5) * cfg.noise;
        if (v > bestV) { bestV = v; best = spots[k]; }
      }
      if (best == null) break;
      actions.push({ type: 'place', idx: best });
      E.apply(cur, { type: 'place', idx: best });
    }
    if (cur.phase === 'muster') { actions.push({ type: 'endMuster' }); E.apply(cur, { type: 'endMuster' }); }
    return { actions: actions, state: cur };
  }

  // Encourage stacking troops where they can strike or expand next.
  function stagingBonus(s, idx, p) {
    var nb = E.neighbors(s, idx), b = 0, t = s.tiles[idx];
    for (var k = 0; k < nb.length; k++) {
      var n = s.tiles[nb[k]];
      if (!T[n.terrain].passable) continue;
      if (n.owner === 1 - p) b += 0.35 + (nb[k] === s.keeps[1 - p] ? 0.6 : 0) + (n.terrain === 'crown' || n.terrain === 'village' ? 0.3 : 0);
      else if (n.owner === -1) b += 0.15 + (n.terrain === 'crown' || n.terrain === 'village' ? 0.25 : 0);
    }
    return b * Math.min(t.troops, 4) * 0.25;
  }

  function planOrdersGreedy(s, cfg, rand) {
    var actions = [], p = s.current, cur = s, guard = 0;
    while (cur.phase === 'orders' && cur.ordersLeft > 0 && guard++ < 12) {
      var base = evaluate(cur, p, cfg), cands = orderCandidates(cur), best = null, bestV = -Infinity, bestS = null;
      for (var k = 0; k < cands.length; k++) {
        var s2 = simulate(cur, cands[k]);
        if (!s2) continue;
        var v = evaluate(s2, p, cfg) + (rand() - 0.5) * cfg.noise;
        if (v > bestV) { bestV = v; best = cands[k]; bestS = s2; }
      }
      if (!best || bestV <= base + 0.05) break;
      actions.push(best);
      cur = bestS;
      if (cur.phase === 'over') break;
    }
    return { actions: actions, state: cur };
  }

  function planOrdersBeam(s, cfg, width) {
    var p = s.current;
    var beam = [{ state: s, actions: [], v: evaluate(s, p, cfg) }];
    var best = beam[0], depth = 0;
    while (beam.length && depth++ < R.ORDERS + 2) {
      var next = [];
      for (var b = 0; b < beam.length; b++) {
        var node = beam[b];
        if (node.state.phase !== 'orders' || node.state.ordersLeft <= 0) continue;
        var cands = orderCandidates(node.state);
        for (var k = 0; k < cands.length; k++) {
          var s2 = simulate(node.state, cands[k]);
          if (!s2) continue;
          var v = evaluate(s2, p, cfg);
          next.push({ state: s2, actions: node.actions.concat([cands[k]]), v: v });
        }
      }
      next.sort(function (a, c) { return c.v - a.v; });
      // de-duplicate identical resulting positions (orders in different sequence)
      var seen = {}, kept = [];
      for (var n = 0; n < next.length && kept.length < width; n++) {
        var key = fingerprint(next[n].state);
        if (seen[key]) continue;
        seen[key] = true;
        kept.push(next[n]);
      }
      beam = kept;
      if (beam.length && beam[0].v > best.v + 0.05) best = beam[0];
    }
    return { actions: best.actions, state: best.state };
  }

  function fingerprint(s) {
    var out = '';
    for (var i = 0; i < s.tiles.length; i++) {
      var t = s.tiles[i];
      if (t.owner >= 0) out += i + ':' + t.owner + t.troops + (t.fort ? 'f' : '') + ',';
    }
    return out + s.ordersLeft;
  }

  /*
   * Plan the whole turn for the current player.
   * Returns an array of actions ending with { type: 'end' }.
   */
  function planTurn(state, level, seed) {
    var cfg = LEVELS[level] || LEVELS.normal;
    var rand = E.rng(seed != null ? seed : (Math.random() * 1e9) | 0); // shared-ok: a fresh seed when none is given
    var s = E.cloneLite(state), actions = [];
    if (s.phase === 'over') return [];
    if (s.phase === 'muster') {
      var m = planMuster(s, cfg, rand);
      actions = actions.concat(m.actions);
      s = m.state;
    }
    if (s.phase === 'orders') {
      var o = cfg.beam > 1 ? planOrdersBeam(s, cfg, cfg.beam) : planOrdersGreedy(s, cfg, rand);
      actions = actions.concat(o.actions);
      s = o.state;
    }
    if (s.phase !== 'over') actions.push({ type: 'end' });
    return actions;
  }

  var AI = { LEVELS: LEVELS, evaluate: evaluate, planTurn: planTurn, orderCandidates: orderCandidates, attackPotential: attackPotential };
  if (typeof module !== 'undefined' && module.exports) module.exports = AI;
  root.Cornered = root.Cornered || {};
  root.Cornered.AI = AI;
})(typeof window !== 'undefined' ? window : globalThis);
