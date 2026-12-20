// Cornered!: tests for the rules. Run with: node tests/engine.test.js (or npm test).
(function () {
  'use strict';
  var T = require('./expect.js');
  var E = require('../engine.js');
  var describe = T.describe, it = T.it, expect = T.expect;
  var R = E.RULES;

  // ------------------------------------------------------------ helpers
  var OPEN = [
    '.........',
    '.A.......',
    '.........',
    '.........',
    '.........',
    '.........',
    '.........',
    '.......B.',
    '.........'
  ];

  function rowsWith(changes) {
    var g = OPEN.map(function (r) { return r.split(''); });
    Object.keys(changes).forEach(function (name) {
      var c = name.charCodeAt(0) - 65, r = parseInt(name.slice(1), 10) - 1;
      g[r][c] = changes[name];
    });
    return g.map(function (r) { return r.join(''); });
  }

  function at(name) { return (parseInt(name.slice(1), 10) - 1) * 9 + (name.charCodeAt(0) - 65); }

  function game(changes, opts) {
    opts = opts || {};
    opts.rows = rowsWith(changes || {});
    return E.createGame(opts);
  }

  function set(s, name, owner, troops, fort) {
    var t = s.tiles[at(name)];
    t.owner = owner; t.troops = owner < 0 ? 0 : troops; t.fort = !!fort;
  }

  // jump the current player straight into the orders phase with n orders
  function toOrders(s, n) {
    s.phase = 'orders'; s.reinforcements = 0; s.ordersLeft = n == null ? 3 : n; s.momentumUsed = false;
  }

  function invariants(s) {
    s.tiles.forEach(function (t, i) {
      if (t.owner === -1 && t.troops !== 0) throw new Error('neutral tile with troops at ' + i);
      if (t.owner >= 0 && (t.troops < 1 || t.troops > R.CAP)) throw new Error('bad troop count ' + t.troops + ' at ' + i);
      if (t.terrain === 'rock' && t.owner !== -1) throw new Error('occupied mountain at ' + i);
    });
    if (s.phase !== 'over') {
      if (s.tiles[s.keeps[0]].owner !== 0 || s.tiles[s.keeps[1]].owner !== 1) throw new Error('keep lost without game over');
    }
  }

  // ------------------------------------------------------------ maps
  describe('Maps', function () {
    it('all built-in maps are valid', function () {
      E.MAPS.forEach(function (m) { expect(E.validateRows(m.rows)).toBe(null); });
    });
    it('all built-in maps are 180° symmetric', function () {
      E.MAPS.forEach(function (m) {
        var n = m.rows.length;
        for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) {
          var a = m.rows[r][c], b = m.rows[n - 1 - r][n - 1 - c];
          if (a === 'A') expect(b).toBe('B');
          else if (a === 'B') expect(b).toBe('A');
          else expect(a).toBe(b);
        }
      });
    });
    it('every built-in map has a Crown', function () {
      E.MAPS.forEach(function (m) { expect(m.rows.join('')).toContain('C'); });
    });
    it('rejects malformed maps', function () {
      expect(E.validateRows(['....', '.A..', '..B.', '....'])).toBe('Map too small');
      expect(E.validateRows(OPEN.slice(0, 8))).toBe('Map must be square');
      expect(E.validateRows(rowsWith({ B2: '.' }))).toBe('Map needs keeps A and B');
      expect(E.validateRows(rowsWith({ C3: 'x' }))).toMatch(/Unknown/);
      expect(E.validateRows(rowsWith({ A1: '#', B1: '#', C1: '#', A2: '#', C2: '#', A3: '#', B3: '#', C3: '#' }))).toBe('Map has unreachable tiles');
    });
    it('generates deterministic random maps from a seed', function () {
      var a = E.generateMap(1234), b = E.generateMap(1234), c = E.generateMap(99);
      expect(a.rows).toEqual(b.rows);
      expect(a.rows).not.toEqual(c.rows);
    });
    it('random maps are valid and symmetric for many seeds', function () {
      for (var seed = 1; seed <= 60; seed++) {
        var m = E.generateMap(seed);
        expect(E.validateRows(m.rows)).toBe(null);
        var n = m.rows.length;
        for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) {
          var x = m.rows[r][c], y = m.rows[n - 1 - r][n - 1 - c];
          if (x !== 'A' && x !== 'B') expect(x).toBe(y);
        }
        // the four tiles around each keep are always open
        [[0, 1], [2, 1], [1, 0], [1, 2]].forEach(function (p) { expect(m.rows[p[0]][p[1]]).not.toBe('#'); });
      }
    });
    it('createGame resolves map ids and falls back to classic', function () {
      expect(E.createGame({ mapId: 'rift' }).map.id).toBe('rift');
      expect(E.createGame({ mapId: 'nope' }).map.id).toBe('classic');
      var r = E.createGame({ mapId: 'random', seed: 42 });
      expect(r.map.seed).toBe(42);
      expect(r.map.rows).toEqual(E.generateMap(42).rows);
    });
  });

  // ------------------------------------------------------------ geometry
  describe('Board geometry', function () {
    var s = game();
    it('counts neighbors at corners, edges and center', function () {
      expect(E.neighbors(s, at('A1')).length).toBe(2);
      expect(E.neighbors(s, at('E1')).length).toBe(3);
      expect(E.neighbors(s, at('E5')).length).toBe(4);
      expect(E.neighbors(s, at('I9')).length).toBe(2);
    });
    it('neighbors do not wrap around rows', function () {
      expect(E.neighbors(s, at('I1'))).not.toContain(at('A2'));
      expect(E.neighbors(s, at('A2'))).not.toContain(at('I1'));
    });
    it('names tiles with column letters and row numbers', function () {
      expect(E.tileName(s, 0)).toBe('A1');
      expect(E.tileName(s, at('H8'))).toBe('H8');
    });
    it('measures manhattan distance', function () {
      expect(E.distance(s, at('B2'), at('H8'))).toBe(12);
      expect(E.isAdjacent(s, at('B2'), at('B3'))).toBe(true);
      expect(E.isAdjacent(s, at('B2'), at('C3'))).toBe(false);
    });
  });

  // ------------------------------------------------------------ setup
  describe('New game', function () {
    it('places both keeps with starting troops', function () {
      var s = game();
      expect(s.tiles[at('B2')].owner).toBe(0);
      expect(s.tiles[at('B2')].troops).toBe(R.START_TROOPS);
      expect(s.tiles[at('H8')].owner).toBe(1);
      expect(s.keeps).toEqual([at('B2'), at('H8')]);
    });
    it('starts in the muster phase of turn 1 with base income', function () {
      var s = game();
      expect(s.turn).toBe(1);
      expect(s.round).toBe(1);
      expect(s.current).toBe(0);
      expect(s.phase).toBe('muster');
      expect(s.reinforcements).toBe(R.BASE_INCOME);
      expect(s.glory).toEqual([0, 0]);
    });
    it('the opening player gets fewer orders on turn 1', function () {
      var s = game();
      expect(s.ordersLeft).toBe(R.FIRST_TURN_ORDERS);
      E.endTurn(s);
      expect(s.ordersLeft).toBe(R.ORDERS);
    });
    it('respects firstPlayer and gives the second player a bonus', function () {
      var s = game({}, { firstPlayer: 1 });
      expect(s.current).toBe(1);
      expect(s.first).toBe(1);
      E.endTurn(s);
      expect(s.current).toBe(0);
      expect(s.income.bonus).toBe(R.SECOND_PLAYER_BONUS);
      expect(s.reinforcements).toBe(R.BASE_INCOME + R.SECOND_PLAYER_BONUS);
    });
    it('the game state is plain JSON (save/load safe)', function () {
      var s = game();
      var copy = JSON.parse(JSON.stringify(s));
      expect(copy).toEqual(s);
    });
    it('throws on an invalid custom map', function () {
      expect(function () { E.createGame({ rows: ['.....', '.....', '.....', '.....', '.....'] }); }).toThrow();
    });
  });

  // ------------------------------------------------------------ supply & income
  describe('Supply and income', function () {
    it('a chain of owned tiles connected to the keep is supplied', function () {
      var s = game();
      set(s, 'C2', 0, 1); set(s, 'D2', 0, 1); set(s, 'F2', 0, 1);
      var sup = E.supplied(s, 0);
      expect(!!sup[at('B2')]).toBe(true);
      expect(!!sup[at('D2')]).toBe(true);
      expect(!!sup[at('F2')]).toBe(false);
    });
    it('diagonal contact does not connect supply', function () {
      var s = game();
      set(s, 'C3', 0, 2);
      expect(!!E.supplied(s, 0)[at('C3')]).toBe(false);
    });
    it('a player without their keep has no supply', function () {
      var s = game();
      set(s, 'B2', 1, 1);
      expect(Object.keys(E.supplied(s, 0)).length).toBe(0);
    });
    it('income = base + 1 per 3 supplied tiles + villages + crown', function () {
      var s = game({ C2: 'v', D2: 'C', F5: 'v' });
      set(s, 'C2', 0, 1); set(s, 'D2', 0, 1); set(s, 'B3', 0, 1); set(s, 'B4', 0, 1); set(s, 'B5', 0, 1);
      set(s, 'F5', 0, 1); // village, but cut off
      var inc = E.computeIncome(s, 0);
      expect(inc.base).toBe(R.BASE_INCOME);
      expect(inc.territory).toBe(2); // 6 supplied tiles
      expect(inc.villages).toBe(1);
      expect(inc.crown).toBe(1);
      expect(inc.total).toBe(R.BASE_INCOME + 2 + 1 + 1);
    });
    it('glory rate counts supplied villages (1) and the crown (2)', function () {
      var s = game({ C2: 'v', D2: 'C', F5: 'v' });
      set(s, 'C2', 0, 1); set(s, 'D2', 0, 1); set(s, 'F5', 0, 1);
      expect(E.gloryRate(s, 0)).toBe(3);
      expect(E.gloryRate(s, 1)).toBe(0);
    });
  });

  // ------------------------------------------------------------ muster
  describe('Muster phase', function () {
    it('places a reinforcement on an owned, supplied tile', function () {
      var s = game();
      s.reinforcements = 2;
      var r = E.place(s, at('B2'));
      expect(r.ok).toBe(true);
      expect(s.tiles[at('B2')].troops).toBe(R.START_TROOPS + 1);
      expect(s.reinforcements).toBe(1);
      expect(r.events[0].type).toBe('place');
    });
    it('rejects enemy, neutral, cut-off and full tiles', function () {
      var s = game();
      set(s, 'F5', 0, 2); set(s, 'C2', 0, 5);
      expect(E.place(s, at('H8')).ok).toBe(false);
      expect(E.place(s, at('E5')).ok).toBe(false);
      expect(E.place(s, at('F5')).error).toMatch(/cut off/);
      expect(E.place(s, at('C2')).error).toMatch(/full/);
    });
    it('moves to the orders phase once reinforcements run out', function () {
      var s = game();
      E.place(s, at('B2'));
      expect(s.phase).toBe('muster');
      var r = E.place(s, at('B2'));
      expect(s.phase).toBe('orders');
      expect(r.events.map(function (e) { return e.type; })).toContain('orders');
    });
    it('moves to orders when nowhere is left to place', function () {
      var s = game();
      s.tiles[at('B2')].troops = 4;
      s.reinforcements = 3;
      E.place(s, at('B2'));
      expect(s.phase).toBe('orders');
      expect(s.reinforcements).toBe(0);
    });
    it('can place several at once with a count', function () {
      var s = game();
      s.reinforcements = 4; s.tiles[at('B2')].troops = 1;
      E.place(s, at('B2'), 10);
      expect(s.tiles[at('B2')].troops).toBe(5);
    });
    it('endMuster forfeits unplaced reinforcements', function () {
      var s = game();
      var r = E.endMuster(s);
      expect(r.ok).toBe(true);
      expect(r.events[0].wasted).toBe(R.BASE_INCOME);
      expect(s.phase).toBe('orders');
      expect(E.endMuster(s).ok).toBe(false);
    });
    it('cannot place during the orders phase', function () {
      var s = game();
      toOrders(s);
      expect(E.place(s, at('B2')).ok).toBe(false);
    });
    it('placeableTiles lists supplied tiles below the cap', function () {
      var s = game();
      set(s, 'C2', 0, 5); set(s, 'B3', 0, 2); set(s, 'F6', 0, 2);
      expect(E.placeableTiles(s)).toEqual([at('B2'), at('B3')]);
    });
  });

  // ------------------------------------------------------------ movement
  describe('Orders: moving and claiming', function () {
    it('claims an empty tile, leaving troops behind', function () {
      var s = game();
      toOrders(s);
      s.tiles[at('B2')].troops = 5;
      var r = E.move(s, at('B2'), at('C2'), 3);
      expect(r.ok).toBe(true);
      expect(r.events[0].type).toBe('claim');
      expect(s.tiles[at('C2')].owner).toBe(0);
      expect(s.tiles[at('C2')].troops).toBe(3);
      expect(s.tiles[at('B2')].troops).toBe(2);
      expect(s.ordersLeft).toBe(2);
    });
    it('defaults to sending all but one troop', function () {
      var s = game();
      toOrders(s);
      s.tiles[at('B2')].troops = 4;
      E.move(s, at('B2'), at('B3'));
      expect(s.tiles[at('B3')].troops).toBe(3);
      expect(s.tiles[at('B2')].troops).toBe(1);
    });
    it('reinforcing a friendly tile is limited by the cap', function () {
      var s = game();
      toOrders(s);
      s.tiles[at('B2')].troops = 5; set(s, 'C2', 0, 3);
      var r = E.move(s, at('B2'), at('C2'), 4);
      expect(r.events[0].n).toBe(2);
      expect(s.tiles[at('C2')].troops).toBe(5);
      expect(s.tiles[at('B2')].troops).toBe(3);
    });
    it('rejects illegal orders', function () {
      var s = game({ C2: '#' });
      toOrders(s);
      s.tiles[at('B2')].troops = 5; set(s, 'B3', 0, 5); set(s, 'B4', 0, 1);
      expect(E.move(s, at('B2'), at('C2'), 1).error).toMatch(/impassable/);
      expect(E.move(s, at('B2'), at('D2'), 1).error).toMatch(/adjacent/);
      expect(E.move(s, at('B2'), at('B3'), 1).error).toMatch(/full/);
      expect(E.move(s, at('B4'), at('B5'), 1).error).toMatch(/at least 1/);
      expect(E.move(s, at('B2'), at('A2'), 5).error).toMatch(/Invalid number/);
      expect(E.move(s, at('B2'), at('A2'), 0).error).toMatch(/Invalid number/);
      expect(E.move(s, at('B2'), at('A2'), 1.5).error).toMatch(/Invalid number/);
      expect(E.move(s, at('H8'), at('H7'), 1).error).toMatch(/not your tile/);
      expect(s.ordersLeft).toBe(3);
    });
    it('rejects orders when none are left or in the muster phase', function () {
      var s = game();
      s.tiles[at('B2')].troops = 5;
      expect(E.move(s, at('B2'), at('B3'), 1).error).toMatch(/orders phase/);
      toOrders(s, 0);
      expect(E.move(s, at('B2'), at('B3'), 1).error).toMatch(/No orders/);
    });
    it('targetsFrom lists legal destinations', function () {
      var s = game({ C2: '#' });
      toOrders(s);
      s.tiles[at('B2')].troops = 3; set(s, 'B3', 0, 5);
      var t = E.targetsFrom(s, at('B2'));
      expect(t).toContain(at('B1'));
      expect(t).toContain(at('A2'));
      expect(t).not.toContain(at('C2'));
      expect(t).not.toContain(at('B3'));
      s.ordersLeft = 0;
      expect(E.targetsFrom(s, at('B2'))).toEqual([]);
    });
  });

  // ------------------------------------------------------------ combat
  describe('Combat', function () {
    it('resolveBattle: attacker must exceed defense', function () {
      var w = E.resolveBattle(4, 0, 3, 0);
      expect(w.win).toBe(true);
      expect(w.atkLoss).toBe(1);
      expect(w.atkLeft).toBe(3);
      var tie = E.resolveBattle(3, 0, 3, 0);
      expect(tie.win).toBe(false);
    });
    it('resolveBattle: the loser is wiped out, the winner loses half the loser', function () {
      var l = E.resolveBattle(4, 0, 5, 0);
      expect(l.atkLoss).toBe(4);
      expect(l.defLoss).toBe(2);
      expect(l.defLeft).toBe(3);
      var w = E.resolveBattle(4, 2, 5, 0);
      expect(w.win).toBe(true);
      expect(w.defLoss).toBe(5);
      expect(w.atkLoss).toBe(2);
    });
    it('resolveBattle: the winner always keeps at least one troop', function () {
      expect(E.resolveBattle(1, 4, 4, 0).atkLeft).toBe(1);
      expect(E.resolveBattle(4, 0, 1, 4).defLeft).toBe(1);
    });
    it('captures an enemy tile', function () {
      var s = game();
      toOrders(s);
      set(s, 'D4', 0, 5); set(s, 'E4', 1, 2);
      var r = E.move(s, at('D4'), at('E4'), 4);
      expect(r.ok).toBe(true);
      var types = r.events.map(function (e) { return e.type; });
      expect(types).toContain('battle');
      expect(types).toContain('capture');
      expect(s.tiles[at('E4')].owner).toBe(0);
      expect(s.tiles[at('E4')].troops).toBe(3);
      expect(s.tiles[at('D4')].troops).toBe(1);
    });
    it('a failed attack loses the attackers and wears down the defender', function () {
      var s = game();
      toOrders(s);
      set(s, 'D4', 0, 4); set(s, 'E4', 1, 5);
      var r = E.move(s, at('D4'), at('E4'), 3);
      expect(r.events.map(function (e) { return e.type; })).toContain('repelled');
      expect(s.tiles[at('E4')].owner).toBe(1);
      expect(s.tiles[at('E4')].troops).toBe(4);
      expect(s.tiles[at('D4')].troops).toBe(1);
    });
    it('support: other adjacent friendly tiles add half their troops', function () {
      var s = game();
      toOrders(s);
      set(s, 'E4', 1, 5);
      set(s, 'D4', 0, 5); set(s, 'E3', 0, 5); set(s, 'F4', 0, 3); set(s, 'E5', 0, 1);
      var f = E.forecast(s, at('D4'), at('E4'), 4);
      expect(f.support).toBe(2 + 1); // E3 gives 2, F4 gives 1, E5 (1 troop) gives 0
      expect(f.supporters.length).toBe(2);
      expect(f.attack).toBe(7);
      expect(f.win).toBe(true);
    });
    it('support does not count diagonal tiles or the attacking tile itself', function () {
      var s = game();
      toOrders(s);
      set(s, 'E4', 1, 3); set(s, 'D4', 0, 5); set(s, 'D3', 0, 5); set(s, 'F5', 0, 5);
      expect(E.forecast(s, at('D4'), at('E4'), 4).support).toBe(0);
    });
    it('terrain and fortification add to defense', function () {
      var s = game({ E4: 'h' });
      toOrders(s);
      set(s, 'D4', 0, 5); set(s, 'E4', 1, 3, true);
      var f = E.forecast(s, at('D4'), at('E4'), 4);
      expect(f.terrainDef).toBe(1);
      expect(f.fortDef).toBe(1);
      expect(f.defense).toBe(5);
      expect(f.win).toBe(false);
      expect(E.defenseOf(s, at('E4'))).toBe(5);
    });
    it('keeps have +2 defense', function () {
      var s = game();
      toOrders(s);
      set(s, 'H7', 0, 5);
      s.tiles[at('H8')].troops = 2;
      var f = E.forecast(s, at('H7'), at('H8'), 4);
      expect(f.isKeep).toBe(true);
      expect(f.defense).toBe(4);
      expect(f.win).toBe(false);
    });
    it('forecast reports the minimum troops needed to win', function () {
      var s = game();
      toOrders(s);
      set(s, 'D4', 0, 5); set(s, 'E4', 1, 2);
      expect(E.forecast(s, at('D4'), at('E4'), 4).minToWin).toBe(3);
      set(s, 'E4', 1, 5);
      expect(E.forecast(s, at('D4'), at('E4'), 4).minToWin).toBe(null);
    });
    it('forecast does not change the state', function () {
      var s = game();
      toOrders(s);
      set(s, 'D4', 0, 5); set(s, 'E4', 1, 2);
      var before = JSON.stringify(s);
      E.forecast(s, at('D4'), at('E4'), 4);
      expect(JSON.stringify(s)).toBe(before);
    });
    it('forecast for own and neutral targets', function () {
      var s = game();
      toOrders(s);
      set(s, 'D4', 0, 5); set(s, 'E4', 0, 3);
      expect(E.forecast(s, at('D4'), at('E4')).kind).toBe('reinforce');
      expect(E.forecast(s, at('D4'), at('E4')).max).toBe(2);
      expect(E.forecast(s, at('D4'), at('D5')).kind).toBe('claim');
    });
    it('a captured tile loses its fortification', function () {
      var s = game();
      toOrders(s);
      set(s, 'D4', 0, 5); set(s, 'E4', 1, 1, true);
      E.move(s, at('D4'), at('E4'), 4);
      expect(s.tiles[at('E4')].fort).toBe(false);
    });
    it('tracks attack statistics', function () {
      var s = game();
      toOrders(s);
      set(s, 'D4', 0, 5); set(s, 'E4', 1, 2);
      E.move(s, at('D4'), at('E4'), 4);
      expect(s.stats.attacks[0]).toBe(1);
      expect(s.stats.attackWins[0]).toBe(1);
      expect(s.stats.killed[0]).toBe(2);
      expect(s.stats.lost[1]).toBe(2);
    });
  });

  // ------------------------------------------------------------ momentum & glory from captures
  describe('Momentum and capture Glory', function () {
    it('the first capture of the turn refunds an order', function () {
      var s = game();
      toOrders(s, 1);
      set(s, 'D4', 0, 5); set(s, 'E4', 1, 1); set(s, 'E5', 1, 1); set(s, 'D5', 0, 5);
      var r = E.move(s, at('D4'), at('E4'), 4);
      expect(r.events.map(function (e) { return e.type; })).toContain('momentum');
      expect(s.ordersLeft).toBe(1);
      E.move(s, at('D5'), at('E5'), 4);
      expect(s.ordersLeft).toBe(0);
    });
    it('claiming empty land does not trigger momentum', function () {
      var s = game();
      toOrders(s, 2);
      s.tiles[at('B2')].troops = 5;
      E.move(s, at('B2'), at('C2'), 2);
      expect(s.ordersLeft).toBe(1);
      expect(s.momentumUsed).toBe(false);
    });
    it('a failed attack does not trigger momentum', function () {
      var s = game();
      toOrders(s, 2);
      set(s, 'D4', 0, 2); set(s, 'E4', 1, 5);
      E.move(s, at('D4'), at('E4'), 1);
      expect(s.ordersLeft).toBe(1);
    });
    it('capturing an enemy tile earns Glory', function () {
      var s = game();
      toOrders(s);
      set(s, 'D4', 0, 5); set(s, 'E4', 1, 1);
      E.move(s, at('D4'), at('E4'), 4);
      expect(s.glory[0]).toBe(R.CAPTURE_GLORY);
    });
    it('reaching the Glory target with a capture wins at once', function () {
      var s = game();
      toOrders(s);
      s.glory[0] = s.gloryTarget - 1;
      set(s, 'D4', 0, 5); set(s, 'E4', 1, 1);
      E.move(s, at('D4'), at('E4'), 4);
      expect(s.winner).toBe(0);
      expect(s.winReason).toBe('glory');
      expect(s.phase).toBe('over');
    });
  });

  // ------------------------------------------------------------ victory by keep
  describe('Keep capture', function () {
    it('capturing the enemy keep wins immediately', function () {
      var s = game();
      toOrders(s);
      set(s, 'H7', 0, 5); set(s, 'G8', 0, 5);
      s.tiles[at('H8')].troops = 1;
      var r = E.move(s, at('H7'), at('H8'), 4);
      expect(r.ok).toBe(true);
      expect(s.winner).toBe(0);
      expect(s.winReason).toBe('keep');
      expect(s.phase).toBe('over');
      expect(r.events[r.events.length - 1].type).toBe('win');
    });
    it('no actions are allowed once the game is over', function () {
      var s = game();
      toOrders(s);
      set(s, 'H7', 0, 5); s.tiles[at('H8')].troops = 1;
      E.move(s, at('H7'), at('H8'), 4);
      expect(E.endTurn(s).ok).toBe(false);
      expect(E.move(s, at('H8'), at('H9'), 1).ok).toBe(false);
      expect(E.fortify(s, at('B2')).ok).toBe(false);
      expect(E.place(s, at('B2')).ok).toBe(false);
      expect(E.resign(s, 0).ok).toBe(false);
    });
  });

  // ------------------------------------------------------------ fortify
  describe('Fortify', function () {
    it('costs an order and adds defense', function () {
      var s = game();
      toOrders(s);
      var before = E.defenseOf(s, at('B2'));
      var r = E.fortify(s, at('B2'));
      expect(r.ok).toBe(true);
      expect(s.ordersLeft).toBe(2);
      expect(E.defenseOf(s, at('B2'))).toBe(before + R.FORT_BONUS);
    });
    it('cannot fortify twice, an enemy tile, or without orders', function () {
      var s = game();
      toOrders(s);
      E.fortify(s, at('B2'));
      expect(E.fortify(s, at('B2')).ok).toBe(false);
      expect(E.fortify(s, at('H8')).ok).toBe(false);
      toOrders(s, 0);
      set(s, 'C2', 0, 1);
      expect(E.fortify(s, at('C2')).ok).toBe(false);
    });
    it('lasts through the enemy turn and expires at the start of yours', function () {
      var s = game();
      toOrders(s);
      E.fortify(s, at('B2'));
      E.endTurn(s);
      expect(s.tiles[at('B2')].fort).toBe(true);
      E.endTurn(s);
      expect(s.current).toBe(0);
      expect(s.tiles[at('B2')].fort).toBe(false);
    });
  });

  // ------------------------------------------------------------ upkeep
  describe('Turn upkeep', function () {
    it('endTurn passes play and advances the round every two turns', function () {
      var s = game();
      E.endTurn(s);
      expect(s.current).toBe(1);
      expect(s.turn).toBe(2);
      expect(s.round).toBe(1);
      E.endTurn(s);
      expect(s.current).toBe(0);
      expect(s.round).toBe(2);
    });
    it('endTurn during muster forfeits reinforcements', function () {
      var s = game();
      var troops = E.countTroops(s, 0);
      var r = E.endTurn(s);
      expect(r.ok).toBe(true);
      expect(E.countTroops(s, 0)).toBe(troops);
    });
    it('cut-off tiles suffer attrition at the start of their owner\'s turn', function () {
      var s = game();
      set(s, 'F5', 0, 3); set(s, 'C2', 0, 2);
      E.endTurn(s); // player 1's turn: no effect on player 0
      expect(s.tiles[at('F5')].troops).toBe(3);
      var r = E.endTurn(s); // player 0's turn begins
      expect(s.tiles[at('F5')].troops).toBe(2);
      expect(s.tiles[at('C2')].troops).toBe(2);
      expect(r.events.map(function (e) { return e.type; })).toContain('attrition');
    });
    it('a cut-off tile with 1 troop is abandoned', function () {
      var s = game();
      set(s, 'F5', 0, 1);
      E.endTurn(s);
      var r = E.endTurn(s);
      expect(s.tiles[at('F5')].owner).toBe(-1);
      expect(s.tiles[at('F5')].troops).toBe(0);
      expect(r.events.map(function (e) { return e.type; })).toContain('desert');
    });
    it('cut-off tiles do not earn reinforcements', function () {
      var s = game({ F5: 'v' });
      set(s, 'F5', 0, 3);
      E.endTurn(s); E.endTurn(s);
      expect(s.income.villages).toBe(0);
    });
    it('Glory is scored at the start of your turn from supplied villages and the crown', function () {
      var s = game({ C2: 'v', B3: 'C' });
      set(s, 'C2', 0, 1); set(s, 'B3', 0, 1);
      E.endTurn(s);
      expect(s.glory[0]).toBe(0);
      var r = E.endTurn(s);
      expect(s.glory[0]).toBe(3);
      expect(r.events.filter(function (e) { return e.type === 'glory'; })[0].gained).toBe(3);
    });
    it('reaching the Glory target at the start of your turn wins', function () {
      var s = game({ C2: 'v' });
      set(s, 'C2', 0, 1);
      s.glory[0] = s.gloryTarget - 1;
      E.endTurn(s); E.endTurn(s);
      expect(s.winner).toBe(0);
      expect(s.winReason).toBe('glory');
    });
    it('a custom Glory target is respected', function () {
      var s = game({}, { gloryTarget: 7 });
      expect(s.gloryTarget).toBe(7);
    });
    it('the round limit ends the game on Glory, then territory', function () {
      var s = game({}, { maxRounds: 2 });
      set(s, 'C2', 0, 1);
      E.endTurn(s); E.endTurn(s); E.endTurn(s);
      expect(s.phase).not.toBe('over');
      E.endTurn(s);
      expect(s.phase).toBe('over');
      expect(s.winReason).toBe('score');
      expect(s.winner).toBe(0);
      expect(s.round).toBe(2);
    });
    it('Glory outranks territory when time runs out', function () {
      var s = game({}, { maxRounds: 1 });
      set(s, 'C2', 0, 1);
      s.glory[1] = 2;
      E.endTurn(s); E.endTurn(s);
      expect(s.winner).toBe(1);
    });
    it('a perfectly even game at the round limit is a draw', function () {
      var s = game({}, { maxRounds: 1 });
      E.endTurn(s); E.endTurn(s);
      expect(s.winner).toBe(-1);
    });
    it('records history snapshots each turn', function () {
      var s = game();
      E.endTurn(s); E.endTurn(s);
      expect(s.stats.history.length).toBe(3);
      expect(s.stats.history[0].tiles).toEqual([1, 1]);
    });
    it('skips muster when every supplied tile is full', function () {
      var s = game();
      s.tiles[at('H8')].troops = 5;
      E.endTurn(s);
      expect(s.phase).toBe('orders');
      expect(s.reinforcements).toBe(0);
    });
  });

  // ------------------------------------------------------------ misc
  describe('Misc', function () {
    it('resign hands the win to the other player', function () {
      var s = game();
      var r = E.resign(s, 0);
      expect(r.ok).toBe(true);
      expect(s.winner).toBe(1);
      expect(s.winReason).toBe('resign');
    });
    it('apply dispatches actions and rejects unknown ones', function () {
      var s = game();
      expect(E.apply(s, { type: 'place', idx: at('B2') }).ok).toBe(true);
      expect(E.apply(s, { type: 'dance' }).ok).toBe(false);
      expect(E.apply(s, { type: 'endMuster' }).ok).toBe(true);
      expect(E.apply(s, { type: 'fortify', idx: at('B2') }).ok).toBe(true);
      expect(E.apply(s, { type: 'end' }).ok).toBe(true);
      expect(s.current).toBe(1);
    });
    it('clone and cloneLite produce independent copies', function () {
      var s = game();
      var a = E.clone(s), b = E.cloneLite(s);
      a.tiles[0].troops = 9; b.tiles[1].troops = 9; b.glory[0] = 99;
      expect(s.tiles[0].troops).toBe(0);
      expect(s.tiles[1].troops).toBe(0);
      expect(s.glory[0]).toBe(0);
      expect(b.log).toBe(null);
    });
    it('actions on a cloneLite do not touch the original log', function () {
      var s = game();
      var len = s.log.length;
      var b = E.cloneLite(s);
      E.endTurn(b); E.endTurn(b);
      expect(s.log.length).toBe(len);
      expect(s.turn).toBe(1);
    });
    it('writes log entries', function () {
      var s = game();
      toOrders(s);
      set(s, 'D4', 0, 5); set(s, 'E4', 1, 1);
      E.move(s, at('D4'), at('E4'), 4);
      expect(s.log[s.log.length - 1].text).toMatch(/Momentum|Captured/);
    });
    it('score reports glory, tiles and troops', function () {
      var s = game();
      expect(E.score(s, 0)).toEqual({ glory: 0, tiles: 1, troops: R.START_TROOPS });
    });
    it('hasAnyOrder is false without orders', function () {
      var s = game();
      toOrders(s, 0);
      expect(E.hasAnyOrder(s)).toBe(false);
      toOrders(s, 1);
      expect(E.hasAnyOrder(s)).toBe(true);
    });
  });

  // ------------------------------------------------------------ fuzz
  describe('Random play (fuzz)', function () {
    it('random legal play never breaks the game invariants', function () {
      for (var g = 0; g < 25; g++) {
        var rand = E.rng(1000 + g);
        var mapId = ['classic', 'rift', 'highlands', 'open', 'random'][g % 5];
        var s = E.createGame({ mapId: mapId, seed: g, firstPlayer: g % 2 });
        var lastGlory = [0, 0], steps = 0;
        while (s.phase !== 'over' && steps++ < 3000) {
          if (s.phase === 'muster') {
            var spots = E.placeableTiles(s);
            if (rand() < 0.1 || !spots.length) E.endMuster(s);
            else expect(E.place(s, spots[Math.floor(rand() * spots.length)]).ok).toBe(true);
          } else {
            var mine = [];
            s.tiles.forEach(function (t, i) { if (t.owner === s.current && t.troops > 1) mine.push(i); });
            var roll = rand();
            if (roll < 0.12 || !mine.length || s.ordersLeft === 0) E.endTurn(s);
            else if (roll < 0.2) {
              var any = s.tiles.map(function (t, i) { return i; }).filter(function (i) { return s.tiles[i].owner === s.current && !s.tiles[i].fort; });
              if (any.length) expect(E.fortify(s, any[Math.floor(rand() * any.length)]).ok).toBe(true);
            } else {
              var from = mine[Math.floor(rand() * mine.length)], targets = E.targetsFrom(s, from);
              if (targets.length) {
                var to = targets[Math.floor(rand() * targets.length)];
                var n = 1 + Math.floor(rand() * (s.tiles[from].troops - 1));
                var r = E.move(s, from, to, n);
                expect(r.ok).toBe(true);
              }
            }
          }
          invariants(s);
          expect(s.glory[0]).toBeGreaterThanOrEqual(lastGlory[0]);
          expect(s.glory[1]).toBeGreaterThanOrEqual(lastGlory[1]);
          lastGlory = s.glory.slice();
          expect(s.ordersLeft).toBeGreaterThanOrEqual(0);
          expect(s.ordersLeft).toBeLessThanOrEqual(R.ORDERS + 1);
        }
        expect(s.phase).toBe('over');
      }
    });
  });
  T.done();
})();
