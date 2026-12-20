/*
 * Cornered!: the rules
 * Pure game logic, no page. Works as a plain <script> (window.Cornered.Engine)
 * and in Node (module.exports), so tests/engine.test.js can run it.
 * Board neighbors and distances come from HLGrid, and seeded randomness from HLRandom.
 */
(function (root) {
  'use strict';
  var isNode = typeof module !== 'undefined' && module.exports;
  var HLGrid = isNode ? require('../../logic/grid.js') : root.HLGrid;
  var HLRandom = isNode ? require('../../logic/random.js') : root.HLRandom;

  var RULES = {
    SIZE: 9,
    CAP: 5,                 // max troops on a tile
    ORDERS: 3,              // orders per turn
    START_TROOPS: 3,        // troops on each Keep at the start
    BASE_INCOME: 2,         // reinforcements every turn
    TILES_PER_INCOME: 3,    // +1 reinforcement per this many supplied tiles
    SECOND_PLAYER_BONUS: 1, // extra reinforcement on the second player's first turn
    FIRST_TURN_ORDERS: 2,   // the opening player gets fewer orders on turn 1
    GLORY_TARGET: 20,       // first to this much Glory wins
    CAPTURE_GLORY: 1,       // Glory for capturing an enemy tile
    MAX_ROUNDS: 30,         // default round limit (0 = unlimited)
    FORT_BONUS: 1           // defense bonus for a fortified tile
  };

  // Terrain definitions. def = defense bonus; income = reinforcement bonus and
  // glory = Glory scored at the start of your turn, both only while supplied.
  var TERRAIN = {
    plain:   { id: 'plain',   name: 'Plains',   def: 0, income: 0, glory: 0, passable: true,  ch: '.' },
    hill:    { id: 'hill',    name: 'Hill',     def: 1, income: 0, glory: 0, passable: true,  ch: 'h' },
    village: { id: 'village', name: 'Village',  def: 0, income: 1, glory: 1, passable: true,  ch: 'v' },
    crown:   { id: 'crown',   name: 'Crown',    def: 0, income: 1, glory: 2, passable: true,  ch: 'C' },
    keep:    { id: 'keep',    name: 'Keep',     def: 2, income: 0, glory: 0, passable: true,  ch: 'K' },
    rock:    { id: 'rock',    name: 'Mountain', def: 0, income: 0, glory: 0, passable: false, ch: '#' }
  };

  var CHAR_TO_TERRAIN = { '.': 'plain', h: 'hill', v: 'village', C: 'crown', A: 'keep', B: 'keep', '#': 'rock' };

  // Built-in maps. Every map is symmetric under a 180° rotation so neither side is favored.
  var MAPS = [
    {
      id: 'classic', name: 'Classic', blurb: 'Balanced fields, a few hills and four villages.',
      rows: [
        '.........',
        '.A..h....',
        '...v...#.',
        '.h...#...',
        'v..hCh..v',
        '...#...h.',
        '.#...v...',
        '....h..B.',
        '.........'
      ]
    },
    {
      id: 'rift', name: 'The Rift', blurb: 'A mountain wall splits the land. Three crossings, one of them the Crown.',
      rows: [
        '.........',
        '.A.......',
        '...h..v..',
        '.........',
        '##.#C#.##',
        '.........',
        '..v..h...',
        '.......B.',
        '.........'
      ]
    },
    {
      id: 'highlands', name: 'Highlands', blurb: 'Rich, rugged country. Six villages and plenty of high ground.',
      rows: [
        '..h......',
        '.A..v..h.',
        '.....h...',
        '..h#...v.',
        '.v..C..v.',
        '.v...#h..',
        '...h.....',
        '.h..v..B.',
        '......h..'
      ]
    },
    {
      id: 'open', name: 'Open Field', blurb: 'Nowhere to hide. Fast and brutal.',
      rows: [
        '.........',
        '.A.......',
        '.........',
        '...v.....',
        '....C....',
        '.....v...',
        '.........',
        '.......B.',
        '.........'
      ]
    }
  ];

  var COLS = 'ABCDEFGHI';

  // ---------------------------------------------------------------- utilities

  // Repeatable random numbers from a seed. The first two are skipped: with a small
  // seed they come out tiny, and every map would start in the same corner.
  function rng(seed) {
    var rand = HLRandom.seeded((seed >>> 0) || 1);
    rand(); rand();
    return rand;
  }

  function tileName(state, idx) {
    var size = state.size || RULES.SIZE;
    return COLS[idx % size] + (Math.floor(idx / size) + 1);
  }

  // The tiles across and up and down from idx. Shared and cached: never change the list.
  function adjacent(state, idx) {
    return HLGrid.neighbors(state.size).orth[idx];
  }

  function isAdjacent(state, a, b) {
    return adjacent(state, a).indexOf(b) !== -1;
  }

  function steps(state, a, b) {
    return HLGrid.distance(a, b, state.size);
  }

  // ---------------------------------------------------------------- maps

  function getMapDef(id) {
    for (var i = 0; i < MAPS.length; i++) if (MAPS[i].id === id) return MAPS[i];
    return null;
  }

  function validateRows(rows) {
    var size = rows.length, a = -1, b = -1, i, r, c, ch;
    if (size < 5) return 'Map too small';
    for (r = 0; r < size; r++) {
      if (rows[r].length !== size) return 'Map must be square';
      for (c = 0; c < size; c++) {
        ch = rows[r][c];
        if (!CHAR_TO_TERRAIN[ch]) return 'Unknown map character "' + ch + '"';
        if (ch === 'A') { if (a !== -1) return 'Two A keeps'; a = r * size + c; }
        if (ch === 'B') { if (b !== -1) return 'Two B keeps'; b = r * size + c; }
      }
    }
    if (a === -1 || b === -1) return 'Map needs keeps A and B';
    // every passable tile must be reachable from A
    var seen = {}, queue = [a], count = 0, passable = 0;
    seen[a] = true;
    var fake = { size: size };
    while (queue.length) {
      var cur = queue.shift(); count++;
      var nb = adjacent(fake, cur);
      for (i = 0; i < nb.length; i++) {
        var n = nb[i], nch = rows[Math.floor(n / size)][n % size];
        if (!seen[n] && nch !== '#') { seen[n] = true; queue.push(n); }
      }
    }
    for (r = 0; r < size; r++) for (c = 0; c < size; c++) if (rows[r][c] !== '#') passable++;
    if (count !== passable) return 'Map has unreachable tiles';
    return null;
  }

  // Generate a random 180°-symmetric map from a seed.
  function generateMap(seed) {
    var size = RULES.SIZE, attempt = 0;
    seed = (seed >>> 0) || 1;
    while (attempt < 200) {
      var rand = rng(seed + attempt * 7919);
      attempt++;
      var g = [], r, c, i;
      for (r = 0; r < size; r++) { g.push([]); for (c = 0; c < size; c++) g[r].push('.'); }
      var mid = Math.floor(size / 2);
      g[1][1] = 'A'; g[size - 2][size - 2] = 'B'; g[mid][mid] = 'C';
      var protectedCells = {};
      function protect(rr, cc) { protectedCells[rr + ',' + cc] = true; protectedCells[(size - 1 - rr) + ',' + (size - 1 - cc)] = true; }
      protect(1, 1); protect(0, 1); protect(1, 0); protect(2, 1); protect(1, 2); protect(mid, mid);
      function put(ch, count, minDistKeep) {
        var placed = 0, guard = 0;
        while (placed < count && guard++ < 500) {
          var rr = Math.floor(rand() * size), cc = Math.floor(rand() * size);
          var mr = size - 1 - rr, mc = size - 1 - cc;
          if (rr === mr && cc === mc) continue; // center handled separately
          if (protectedCells[rr + ',' + cc]) continue;
          if (g[rr][cc] !== '.' || g[mr][mc] !== '.') continue;
          var dk = Math.abs(rr - 1) + Math.abs(cc - 1);
          if (minDistKeep && dk < minDistKeep) continue;
          g[rr][cc] = ch; g[mr][mc] = ch; placed++;
        }
      }
      put('#', 2 + Math.floor(rand() * 3), 2);
      put('h', 2 + Math.floor(rand() * 3), 2);
      put('v', 2 + Math.floor(rand() * 2), 3);
      var rows = g.map(function (row) { return row.join(''); });
      // villages should not all be on one side of the board for one player: symmetric by construction.
      if (!validateRows(rows)) return { id: 'random', name: 'Random #' + seed, blurb: 'A procedurally generated battlefield.', rows: rows, seed: seed };
    }
    return getMapDef('classic');
  }

  function resolveMap(opts) {
    if (opts.rows) return { id: 'custom', name: opts.mapName || 'Custom', rows: opts.rows };
    if (opts.mapId === 'random') return generateMap(opts.seed != null ? opts.seed : Math.floor(Math.random() * 1e9)); // shared-ok: a fresh seed for a new random map
    return getMapDef(opts.mapId || 'classic') || getMapDef('classic');
  }

  // ---------------------------------------------------------------- game creation

  function createGame(opts) {
    opts = opts || {};
    var def = resolveMap(opts);
    var err = validateRows(def.rows);
    if (err) throw new Error(err);
    var size = def.rows.length, tiles = [], keeps = [-1, -1], crown = -1;
    for (var r = 0; r < size; r++) {
      for (var c = 0; c < size; c++) {
        var ch = def.rows[r][c], idx = r * size + c;
        var t = { terrain: CHAR_TO_TERRAIN[ch], owner: -1, troops: 0, fort: false };
        if (ch === 'A') { keeps[0] = idx; t.owner = 0; t.troops = RULES.START_TROOPS; }
        if (ch === 'B') { keeps[1] = idx; t.owner = 1; t.troops = RULES.START_TROOPS; }
        if (ch === 'C') crown = idx;
        tiles.push(t);
      }
    }
    var first = opts.firstPlayer === 1 ? 1 : 0;
    var state = {
      version: 1,
      size: size,
      tiles: tiles,
      keeps: keeps,
      crown: crown,
      map: { id: def.id, name: def.name, seed: def.seed != null ? def.seed : null, rows: def.rows.slice() },
      first: first,
      current: first,
      turn: 0,
      round: 0,
      maxRounds: opts.maxRounds != null ? opts.maxRounds : RULES.MAX_ROUNDS,
      phase: 'muster',
      reinforcements: 0,
      income: null,
      ordersLeft: 0,
      momentumUsed: false,
      glory: [0, 0],
      gloryTarget: opts.gloryTarget || RULES.GLORY_TARGET,
      winner: null,
      winReason: null,
      stats: {
        captures: [0, 0], claims: [0, 0], killed: [0, 0], lost: [0, 0],
        attacks: [0, 0], attackWins: [0, 0], reinforced: [0, 0], history: []
      },
      log: []
    };
    beginTurn(state);
    return state;
  }

  // ---------------------------------------------------------------- queries

  function clone(state) {
    return JSON.parse(JSON.stringify(state));
  }

  // Fast clone for AI search: copies the tiles but drops the log/history.
  function cloneLite(state) {
    var tiles = new Array(state.tiles.length);
    for (var i = 0; i < tiles.length; i++) {
      var t = state.tiles[i];
      tiles[i] = { terrain: t.terrain, owner: t.owner, troops: t.troops, fort: t.fort };
    }
    var s = {};
    for (var k in state) if (Object.prototype.hasOwnProperty.call(state, k)) s[k] = state[k];
    s.tiles = tiles;
    s.glory = state.glory.slice();
    s.log = null;
    s.stats = null;
    return s;
  }

  function supplied(state, player) {
    var set = {}, keep = state.keeps[player];
    if (keep < 0 || state.tiles[keep].owner !== player) return set;
    var queue = [keep];
    set[keep] = true;
    while (queue.length) {
      var cur = queue.pop(), nb = adjacent(state, cur);
      for (var i = 0; i < nb.length; i++) {
        var n = nb[i];
        if (!set[n] && state.tiles[n].owner === player) { set[n] = true; queue.push(n); }
      }
    }
    return set;
  }

  function computeIncome(state, player) {
    var sup = supplied(state, player), count = 0, villages = 0, crown = 0;
    for (var k in sup) {
      count++;
      var t = state.tiles[+k];
      if (t.terrain === 'village') villages++;
      if (t.terrain === 'crown') crown++;
    }
    var territory = Math.floor(count / RULES.TILES_PER_INCOME);
    return {
      base: RULES.BASE_INCOME,
      territory: territory,
      villages: villages,
      crown: crown,
      bonus: 0,
      total: RULES.BASE_INCOME + territory + villages + crown
    };
  }

  // Glory a player would score at the start of their turn with the current board.
  function gloryRate(state, player, sup) {
    sup = sup || supplied(state, player);
    var g = 0;
    for (var k in sup) g += TERRAIN[state.tiles[+k].terrain].glory;
    return g;
  }

  function countTiles(state, player) {
    var n = 0;
    for (var i = 0; i < state.tiles.length; i++) if (state.tiles[i].owner === player) n++;
    return n;
  }

  function countTroops(state, player) {
    var n = 0;
    for (var i = 0; i < state.tiles.length; i++) if (state.tiles[i].owner === player) n += state.tiles[i].troops;
    return n;
  }

  function defenseOf(state, idx) {
    var t = state.tiles[idx];
    return t.troops + TERRAIN[t.terrain].def + (t.fort ? RULES.FORT_BONUS : 0);
  }

  // Other tiles of `player` touching `to` that lend support to an attack from `from`.
  function supporters(state, from, to, player) {
    var nb = adjacent(state, to), out = [];
    for (var i = 0; i < nb.length; i++) {
      var t = state.tiles[nb[i]];
      if (nb[i] !== from && t.owner === player && t.troops >= 2) out.push(nb[i]);
    }
    return out;
  }

  function supportValue(state, list) {
    var v = 0;
    for (var i = 0; i < list.length; i++) v += Math.floor(state.tiles[list[i]].troops / 2);
    return v;
  }

  /*
   * Battle math (deterministic):
   *   Attack  = troops sent + support (half the troops, rounded down, of every
   *             other friendly tile touching the target)
   *   Defense = troops + terrain bonus + fortification
   *   Attack > Defense: attacker wins. Otherwise the defender holds.
   *   The loser's troops are wiped out; the winner loses half the loser's troops
   *   (rounded down), always keeping at least 1.
   */
  function resolveBattle(sent, support, defTroops, defBonus) {
    var attack = sent + support, defense = defTroops + defBonus;
    var win = attack > defense;
    var atkLoss, defLoss;
    if (win) {
      defLoss = defTroops;
      atkLoss = Math.min(sent - 1, Math.floor(defTroops / 2));
    } else {
      atkLoss = sent;
      defLoss = Math.min(defTroops - 1, Math.floor(sent / 2));
    }
    return {
      attack: attack, defense: defense, win: win,
      atkLoss: atkLoss, defLoss: defLoss,
      atkLeft: sent - atkLoss, defLeft: defTroops - defLoss
    };
  }

  // Describe what would happen if `player` sent n troops from -> to. Does not change state.
  function forecast(state, from, to, n) {
    var p = state.tiles[from].owner, t = state.tiles[to];
    var max = state.tiles[from].troops - 1;
    if (n == null) n = max;
    if (t.owner === -1) return { kind: 'claim', sent: n, max: max };
    if (t.owner === p) return { kind: 'reinforce', sent: Math.min(n, RULES.CAP - t.troops), max: Math.min(max, RULES.CAP - t.troops) };
    var sp = supporters(state, from, to, p), support = supportValue(state, sp);
    var terrainDef = TERRAIN[t.terrain].def, fortDef = t.fort ? RULES.FORT_BONUS : 0;
    var b = resolveBattle(n, support, t.troops, terrainDef + fortDef);
    b.kind = 'attack';
    b.sent = n;
    b.max = max;
    b.support = support;
    b.supporters = sp;
    b.troops = t.troops;
    b.terrainDef = terrainDef;
    b.fortDef = fortDef;
    b.isKeep = t.terrain === 'keep';
    // smallest number of troops that would still win (null if none)
    b.minToWin = null;
    for (var k = 1; k <= max; k++) {
      if (k + support > t.troops + terrainDef + fortDef) { b.minToWin = k; break; }
    }
    return b;
  }

  function placeableTiles(state) {
    var p = state.current, out = [];
    if (state.phase !== 'muster' || state.reinforcements <= 0) return out;
    var sup = supplied(state, p);
    for (var k in sup) if (state.tiles[+k].troops < RULES.CAP) out.push(+k);
    out.sort(function (a, b) { return a - b; });
    return out;
  }

  // All tiles the given source may legally send troops to right now.
  function targetsFrom(state, from) {
    var p = state.current, out = [];
    if (state.phase !== 'orders' || state.ordersLeft <= 0) return out;
    var src = state.tiles[from];
    if (src.owner !== p || src.troops < 2) return out;
    var nb = adjacent(state, from);
    for (var i = 0; i < nb.length; i++) {
      var t = state.tiles[nb[i]];
      if (!TERRAIN[t.terrain].passable) continue;
      if (t.owner === p && t.troops >= RULES.CAP) continue;
      out.push(nb[i]);
    }
    return out;
  }

  function hasAnyOrder(state) {
    if (state.phase !== 'orders' || state.ordersLeft <= 0) return false;
    for (var i = 0; i < state.tiles.length; i++) {
      var t = state.tiles[i];
      if (t.owner !== state.current) continue;
      if (!t.fort) return true;
      if (targetsFrom(state, i).length) return true;
    }
    return false;
  }

  function score(state, player) {
    return { glory: state.glory[player], tiles: countTiles(state, player), troops: countTroops(state, player) };
  }

  // ---------------------------------------------------------------- mutation helpers

  function log(state, text, player) {
    if (!state.log) return;
    state.log.push({ turn: state.turn, round: state.round, player: player == null ? state.current : player, text: text });
    if (state.log.length > 400) state.log.shift();
  }

  function stat(state, key, player, amount) {
    if (state.stats) state.stats[key][player] += amount;
  }

  function setWinner(state, player, reason, events) {
    state.winner = player;
    state.winReason = reason;
    state.phase = 'over';
    events.push({ type: 'win', player: player, reason: reason });
    var why = {
      keep: 'captured the enemy Keep',
      glory: 'reached ' + state.gloryTarget + ' Glory',
      score: 'led on Glory when time ran out',
      resign: 'the other side resigned'
    }[reason] || reason;
    log(state, player === -1 ? 'The battle ends in a draw.' : 'Victory: ' + why + '!', player === -1 ? state.current : player);
  }

  function recordHistory(state) {
    if (!state.stats) return;
    state.stats.history.push({
      turn: state.turn,
      tiles: [countTiles(state, 0), countTiles(state, 1)],
      troops: [countTroops(state, 0), countTroops(state, 1)],
      glory: state.glory.slice()
    });
  }

  function finishByScore(state, events) {
    var a = score(state, 0), b = score(state, 1), w;
    if (a.glory !== b.glory) w = a.glory > b.glory ? 0 : 1;
    else if (a.tiles !== b.tiles) w = a.tiles > b.tiles ? 0 : 1;
    else if (a.troops !== b.troops) w = a.troops > b.troops ? 0 : 1;
    else w = -1;
    setWinner(state, w, 'score', events);
  }

  // Start of the current player's turn: upkeep, Crown check, income.
  function beginTurn(state) {
    var events = [], p = state.current, i;
    state.turn++;
    state.round = Math.ceil(state.turn / 2);
    if (state.maxRounds && state.round > state.maxRounds) {
      state.round = state.maxRounds;
      finishByScore(state, events);
      return events;
    }
    // fortifications laid by this player last turn expire
    for (i = 0; i < state.tiles.length; i++) {
      if (state.tiles[i].owner === p) state.tiles[i].fort = false;
    }
    // attrition: tiles cut off from the Keep lose a troop
    var sup = supplied(state, p);
    for (i = 0; i < state.tiles.length; i++) {
      var t = state.tiles[i];
      if (t.owner === p && !sup[i]) {
        t.troops--;
        stat(state, 'lost', p, 1);
        if (t.troops <= 0) {
          t.troops = 0; t.owner = -1; t.fort = false;
          events.push({ type: 'desert', idx: i, player: p });
          log(state, tileName(state, i) + ' was cut off and abandoned.', p);
        } else {
          events.push({ type: 'attrition', idx: i, player: p });
        }
      }
    }
    if (events.length) {
      var lostCount = events.filter(function (e) { return e.type === 'attrition'; }).length;
      if (lostCount) log(state, lostCount + ' cut-off tile' + (lostCount > 1 ? 's' : '') + ' suffered attrition.', p);
    }
    // Crown
    // Glory from supplied Villages and the Crown
    var gained = gloryRate(state, p, sup);
    if (gained > 0) {
      state.glory[p] += gained;
      events.push({ type: 'glory', player: p, gained: gained, total: state.glory[p] });
      log(state, 'Gained ' + gained + ' Glory (' + state.glory[p] + '/' + state.gloryTarget + ').', p);
      if (state.glory[p] >= state.gloryTarget) {
        setWinner(state, p, 'glory', events);
        return events;
      }
    }
    var inc = computeIncome(state, p);
    if (state.turn === 2 && RULES.SECOND_PLAYER_BONUS) {
      inc.bonus = RULES.SECOND_PLAYER_BONUS;
      inc.total += inc.bonus;
    }
    state.income = inc;
    state.reinforcements = inc.total;
    state.ordersLeft = state.turn === 1 ? RULES.FIRST_TURN_ORDERS : RULES.ORDERS;
    state.momentumUsed = false;
    state.phase = 'muster';
    recordHistory(state);
    if (!placeableTiles(state).length) {
      state.reinforcements = 0;
      state.phase = 'orders';
    }
    events.push({ type: 'turn', player: p, turn: state.turn });
    return events;
  }

  // ---------------------------------------------------------------- actions
  // Every action returns { ok: true, events: [...] } or { ok: false, error: '...' }.

  function fail(msg) { return { ok: false, error: msg }; }

  function place(state, idx, count) {
    count = count || 1;
    if (state.phase !== 'muster') return fail('Not in the muster phase.');
    if (state.reinforcements <= 0) return fail('No reinforcements left.');
    var t = state.tiles[idx];
    if (!t || t.owner !== state.current) return fail('You can only reinforce your own tiles.');
    if (!supplied(state, state.current)[idx]) return fail('That tile is cut off from your Keep.');
    if (t.troops >= RULES.CAP) return fail('That tile is full.');
    var n = Math.min(count, state.reinforcements, RULES.CAP - t.troops);
    t.troops += n;
    state.reinforcements -= n;
    stat(state, 'reinforced', state.current, n);
    var events = [{ type: 'place', idx: idx, n: n, player: state.current }];
    if (state.reinforcements <= 0 || !placeableTiles(state).length) {
      events = events.concat(endMuster(state).events);
    }
    return { ok: true, events: events };
  }

  function endMuster(state) {
    if (state.phase !== 'muster') return fail('Not in the muster phase.');
    var lost = state.reinforcements;
    if (lost > 0) log(state, lost + ' reinforcement' + (lost > 1 ? 's' : '') + ' went unused.');
    state.reinforcements = 0;
    state.phase = 'orders';
    return { ok: true, events: [{ type: 'orders', player: state.current, wasted: lost }] };
  }

  function validateOrder(state, from, to, n) {
    if (state.phase !== 'orders') return 'Not in the orders phase.';
    if (state.ordersLeft <= 0) return 'No orders left this turn.';
    var src = state.tiles[from], dst = state.tiles[to];
    if (!src || !dst) return 'Invalid tile.';
    if (src.owner !== state.current) return 'That is not your tile.';
    if (!isAdjacent(state, from, to)) return 'Troops can only move to an adjacent tile.';
    if (!TERRAIN[dst.terrain].passable) return 'Mountains are impassable.';
    if (src.troops < 2) return 'A tile must keep at least 1 troop.';
    if (n !== Math.floor(n) || n < 1 || n > src.troops - 1) return 'Invalid number of troops.';
    if (dst.owner === state.current && dst.troops >= RULES.CAP) return 'That tile is full.';
    return null;
  }

  function move(state, from, to, n) {
    if (n == null) n = state.tiles[from] ? state.tiles[from].troops - 1 : 0;
    var err = validateOrder(state, from, to, n);
    if (err) return fail(err);
    var p = state.current, src = state.tiles[from], dst = state.tiles[to], events = [];
    state.ordersLeft--;
    if (dst.owner === p) {
      var moved = Math.min(n, RULES.CAP - dst.troops);
      src.troops -= moved;
      dst.troops += moved;
      events.push({ type: 'move', from: from, to: to, n: moved, player: p });
    } else if (dst.owner === -1) {
      src.troops -= n;
      dst.troops = n;
      dst.owner = p;
      dst.fort = false;
      stat(state, 'claims', p, 1);
      events.push({ type: 'claim', from: from, to: to, n: n, player: p });
    } else {
      var f = forecast(state, from, to, n), enemy = dst.owner;
      stat(state, 'attacks', p, 1);
      stat(state, 'killed', p, f.defLoss);
      stat(state, 'lost', p, f.atkLoss);
      stat(state, 'killed', enemy, f.atkLoss);
      stat(state, 'lost', enemy, f.defLoss);
      src.troops -= n;
      events.push({
        type: 'battle', from: from, to: to, n: n, player: p, attack: f.attack, defense: f.defense,
        support: f.support, supporters: f.supporters, win: f.win, atkLoss: f.atkLoss, defLoss: f.defLoss
      });
      if (f.win) {
        dst.owner = p;
        dst.troops = f.atkLeft;
        dst.fort = false;
        stat(state, 'attackWins', p, 1);
        stat(state, 'captures', p, 1);
        log(state, 'Captured ' + tileName(state, to) + ' (' + f.attack + ' vs ' + f.defense + ').', p);
        events.push({ type: 'capture', idx: to, player: p });
        if (to === state.keeps[enemy]) {
          setWinner(state, p, 'keep', events);
          return { ok: true, events: events };
        }
        if (RULES.CAPTURE_GLORY) {
          state.glory[p] += RULES.CAPTURE_GLORY;
          events.push({ type: 'glory', player: p, gained: RULES.CAPTURE_GLORY, total: state.glory[p], idx: to });
          if (state.glory[p] >= state.gloryTarget) {
            setWinner(state, p, 'glory', events);
            return { ok: true, events: events };
          }
        }
        if (!state.momentumUsed) {
          state.momentumUsed = true;
          state.ordersLeft++;
          events.push({ type: 'momentum', player: p });
          log(state, 'Momentum! +1 order.', p);
        }
      } else {
        dst.troops = f.defLeft;
        log(state, 'Attack on ' + tileName(state, to) + ' repelled (' + f.attack + ' vs ' + f.defense + ').', p);
        events.push({ type: 'repelled', idx: to, player: p });
      }
    }
    return { ok: true, events: events };
  }

  function fortify(state, idx) {
    if (state.phase !== 'orders') return fail('Not in the orders phase.');
    if (state.ordersLeft <= 0) return fail('No orders left this turn.');
    var t = state.tiles[idx];
    if (!t || t.owner !== state.current) return fail('You can only fortify your own tiles.');
    if (t.fort) return fail('Already fortified.');
    t.fort = true;
    state.ordersLeft--;
    return { ok: true, events: [{ type: 'fortify', idx: idx, player: state.current }] };
  }

  function endTurn(state) {
    if (state.phase === 'over') return fail('The game is over.');
    var events = [];
    if (state.phase === 'muster') events = events.concat(endMuster(state).events);
    events.push({ type: 'endTurn', player: state.current });
    state.current = 1 - state.current;
    events = events.concat(beginTurn(state));
    return { ok: true, events: events };
  }

  function resign(state, player) {
    if (state.phase === 'over') return fail('The game is over.');
    var events = [];
    setWinner(state, 1 - player, 'resign', events);
    return { ok: true, events: events };
  }

  // Apply a generic action object (used by the AI, replays and tests).
  function apply(state, action) {
    switch (action.type) {
      case 'place': return place(state, action.idx, action.count);
      case 'endMuster': return endMuster(state);
      case 'move': return move(state, action.from, action.to, action.n);
      case 'fortify': return fortify(state, action.idx);
      case 'end': return endTurn(state);
      default: return fail('Unknown action ' + action.type);
    }
  }

  var Engine = {
    RULES: RULES, TERRAIN: TERRAIN, MAPS: MAPS,
    rng: rng, tileName: tileName, neighbors: adjacent, isAdjacent: isAdjacent, distance: steps,
    getMapDef: getMapDef, validateRows: validateRows, generateMap: generateMap,
    createGame: createGame, clone: clone, cloneLite: cloneLite,
    supplied: supplied, computeIncome: computeIncome, gloryRate: gloryRate, countTiles: countTiles, countTroops: countTroops,
    defenseOf: defenseOf, supporters: supporters, supportValue: supportValue, resolveBattle: resolveBattle, forecast: forecast,
    placeableTiles: placeableTiles, targetsFrom: targetsFrom, hasAnyOrder: hasAnyOrder, score: score,
    beginTurn: beginTurn, place: place, endMuster: endMuster, move: move, fortify: fortify,
    endTurn: endTurn, resign: resign, apply: apply, validateOrder: validateOrder
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Engine;
  root.Cornered = root.Cornered || {};
  root.Cornered.Engine = Engine;
})(typeof window !== 'undefined' ? window : globalThis);
