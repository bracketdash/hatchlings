// Cornered!: tests for the computer opponent. Run with: node tests/ai.test.js (or npm test).
(function () {
  'use strict';
  var T = require('./expect.js');
  var E = require('../engine.js');
  var AI = require('../ai.js');
  var describe = T.describe, it = T.it, expect = T.expect;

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
  function at(name) { return (parseInt(name.slice(1), 10) - 1) * 9 + (name.charCodeAt(0) - 65); }
  function set(s, name, owner, troops) { var t = s.tiles[at(name)]; t.owner = owner; t.troops = troops; t.fort = false; }

  function playOut(level0, level1, mapId, seed, maxTurns) {
    var s = E.createGame({ mapId: mapId, seed: seed, firstPlayer: seed % 2 });
    var turns = 0;
    while (s.phase !== 'over' && turns++ < (maxTurns || 200)) {
      var plan = AI.planTurn(s, s.current === 0 ? level0 : level1, seed * 31 + turns);
      for (var i = 0; i < plan.length; i++) {
        var r = E.apply(s, plan[i]);
        if (!r.ok) throw new Error('AI produced an illegal action ' + JSON.stringify(plan[i]) + ': ' + r.error);
        if (s.phase === 'over') break;
      }
    }
    return s;
  }

  describe('AI', function () {
    it('exposes three difficulty levels', function () {
      expect(Object.keys(AI.LEVELS)).toEqual(['easy', 'normal', 'hard']);
    });

    it('plans a legal turn that ends with "end"', function () {
      ['easy', 'normal', 'hard'].forEach(function (lvl) {
        var s = E.createGame({ mapId: 'classic' });
        var plan = AI.planTurn(s, lvl, 1);
        expect(plan[plan.length - 1].type).toBe('end');
        plan.forEach(function (a) { expect(E.apply(s, a).ok).toBe(true); });
        expect(s.current).toBe(1);
      });
    });

    it('does not modify the state it plans from', function () {
      var s = E.createGame({ mapId: 'classic' });
      var before = JSON.stringify(s);
      AI.planTurn(s, 'hard', 3);
      expect(JSON.stringify(s)).toBe(before);
    });

    it('spends its reinforcements', function () {
      var s = E.createGame({ mapId: 'classic' });
      var plan = AI.planTurn(s, 'normal', 1);
      var placed = plan.filter(function (a) { return a.type === 'place'; }).length;
      expect(placed).toBe(s.reinforcements);
    });

    it('returns no actions once the game is over', function () {
      var s = E.createGame({ mapId: 'classic' });
      E.resign(s, 0);
      expect(AI.planTurn(s, 'normal')).toEqual([]);
    });

    it('takes an available keep capture', function () {
      ['normal', 'hard'].forEach(function (lvl) {
        var s = E.createGame({ rows: OPEN });
        E.endMuster(s);
        s.ordersLeft = 3;
        set(s, 'H7', 0, 5); set(s, 'G8', 0, 4);
        s.tiles[at('H8')].troops = 2;
        var plan = AI.planTurn(s, lvl, 7);
        plan.forEach(function (a) { if (s.phase !== 'over') E.apply(s, a); });
        expect(s.winner).toBe(0);
        expect(s.winReason).toBe('keep');
      });
    });

    it('defends its keep from an obvious threat', function () {
      // Enemy stacks sit next to our keep; we have reinforcements to spend.
      var s = E.createGame({ rows: OPEN });
      s.tiles[at('B2')].troops = 1;
      set(s, 'C2', 1, 5); set(s, 'D2', 1, 5); set(s, 'C3', 1, 5);
      s.reinforcements = 4;
      var plan = AI.planTurn(s, 'normal', 1);
      plan.forEach(function (a) { if (s.phase !== 'over') E.apply(s, a); });
      // after its turn the keep must not be capturable by the 4 troops from C2 + support from... (C3/D2 not adjacent)
      var f = E.forecast(s, at('C2'), at('B2'), s.tiles[at('C2')].owner === 1 ? s.tiles[at('C2')].troops - 1 : 1);
      if (s.tiles[at('C2')].owner === 1) expect(f.win).toBe(false);
      expect(s.tiles[at('B2')].owner).toBe(0);
    });

    it('evaluate scores a won game as overwhelmingly good', function () {
      var s = E.createGame({ mapId: 'classic' });
      s.phase = 'over'; s.winner = 0;
      expect(AI.evaluate(s, 0)).toBeGreaterThan(1000);
      expect(AI.evaluate(s, 1)).toBeLessThan(-1000);
      s.winner = -1;
      expect(AI.evaluate(s, 0)).toBe(0);
    });

    it('evaluate prefers having more troops and land', function () {
      var a = E.createGame({ rows: OPEN }), b = E.createGame({ rows: OPEN });
      set(b, 'C2', 0, 3);
      expect(AI.evaluate(b, 0)).toBeGreaterThan(AI.evaluate(a, 0));
    });

    it('attackPotential accounts for support', function () {
      var s = E.createGame({ rows: OPEN });
      set(s, 'E4', 1, 3); set(s, 'D4', 0, 5); set(s, 'E3', 0, 4);
      var pot = AI.attackPotential(s, at('E4'), 0, E.supplied(s, 0), 0);
      expect(pot.best).toBe(4 + 2);
    });

    it('is deterministic for the same seed', function () {
      var s = E.createGame({ mapId: 'highlands' });
      expect(AI.planTurn(s, 'easy', 42)).toEqual(AI.planTurn(s, 'easy', 42));
    });

    it('plans a turn quickly, even on Hard', function () {
      var s = playOut('normal', 'normal', 'classic', 5, 10);
      if (s.phase === 'over') return;
      var t0 = Date.now();
      AI.planTurn(s, 'hard', 1);
      expect(Date.now() - t0).toBeLessThan(1500);
    });

    it('AI vs AI games finish without illegal moves on every map', function () {
      ['classic', 'rift', 'highlands', 'open', 'random'].forEach(function (m, i) {
        var s = playOut(['easy', 'normal', 'hard'][i % 3], ['hard', 'easy', 'normal'][i % 3], m, i + 1);
        expect(s.phase).toBe('over');
      });
    });

    it('Warlord beats Recruit most of the time', function () {
      var wins = 0;
      for (var g = 0; g < 6; g++) {
        var s = playOut('hard', 'easy', 'classic', 100 + g);
        if (s.winner === 0) wins++;
      }
      expect(wins).toBeGreaterThanOrEqual(5);
    });
  });
  T.done();
})();
