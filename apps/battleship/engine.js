/* Battleship Helper: the rules and the odds engine, shared by the page and the tests.
 *
 * The board is the opponent's 10 × 10 waters, cells 0–99 row by row
 * (A1 is 0, J1 is 9, A10 is 90). A game is
 *
 *   { fleet: "classic" | "seabattle", touch: true | false, shots: [ ... ] }
 *
 * and each shot, in the order fired, is { cell, hit, sunk }: `sunk` is the
 * index of the ship (in the fleet's list) that this shot sank, or null.
 *
 * The odds come from sampling: lay out the ships that are still afloat (and
 * the sunk ones, on the hits that sank them) at random, keep only layouts that
 * fit every shot, and count how often each square holds a ship. Ships are laid
 * one at a time, each layout weighted so that the count matches picking
 * uniformly among every layout that fits. Placements that cover a hit nothing
 * else covers yet are tried more often, which keeps the sampling quick once
 * there are hits on the board; the weights undo that bias.
 */
(function (root) {
  "use strict";

  // Repeatable random numbers are shared: logic/random.js (loaded before this file in the page).
  const HLRandom = root.HLRandom || require("../../logic/random.js");

  const SIZE = 10;
  const CELLS = SIZE * SIZE;
  const COLS = "ABCDEFGHIJ";

  const FLEETS = {
    classic: {
      name: "Classic",
      touch: true,
      ships: [
        { name: "Carrier", size: 5 },
        { name: "Battleship", size: 4 },
        { name: "Cruiser", size: 3 },
        { name: "Submarine", size: 3 },
        { name: "Destroyer", size: 2 },
      ],
    },
    seabattle: {
      name: "Sea battle",
      touch: false,
      ships: [
        { name: "Four", size: 4 },
        { name: "Three", size: 3 },
        { name: "Three", size: 3 },
        { name: "Two", size: 2 },
        { name: "Two", size: 2 },
        { name: "Two", size: 2 },
        { name: "One", size: 1 },
        { name: "One", size: 1 },
        { name: "One", size: 1 },
        { name: "One", size: 1 },
      ],
    },
  };

  /** "E5" for cell 44. */
  const coord = (cell) => COLS[cell % SIZE] + (Math.floor(cell / SIZE) + 1);

  /** Every straight placement of a ship of `size`: { cells, halo } with halo the squares touching it. */
  const placementCache = new Map();
  function placements(size) {
    if (placementCache.has(size)) return placementCache.get(size);
    const list = [];
    const seen = new Set();
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        for (const [dr, dc] of [[0, 1], [1, 0]]) {
          if (r + dr * (size - 1) >= SIZE || c + dc * (size - 1) >= SIZE) continue;
          const cells = [];
          for (let k = 0; k < size; k++) cells.push((r + dr * k) * SIZE + c + dc * k);
          const key = cells.join();
          if (seen.has(key)) continue; // a one-square ship lies the same both ways
          seen.add(key);
          const halo = new Set();
          for (const cell of cells) {
            const cr = Math.floor(cell / SIZE), cc = cell % SIZE;
            for (let ar = cr - 1; ar <= cr + 1; ar++) {
              for (let ac = cc - 1; ac <= cc + 1; ac++) {
                if (ar < 0 || ac < 0 || ar >= SIZE || ac >= SIZE) continue;
                const a = ar * SIZE + ac;
                if (!cells.includes(a)) halo.add(a);
              }
            }
          }
          list.push({ cells, halo: [...halo] });
        }
      }
    }
    placementCache.set(size, list);
    return list;
  }

  function newGame(fleet = "classic", touch) {
    const f = FLEETS[fleet] ? fleet : "classic";
    return { fleet: f, touch: typeof touch === "boolean" ? touch : FLEETS[f].touch, shots: [] };
  }

  /** A saved game, checked: anything that doesn't make sense starts a new one. */
  function normalize(saved) {
    if (!saved || typeof saved !== "object" || !FLEETS[saved.fleet]) return newGame();
    const game = newGame(saved.fleet, saved.touch);
    const ships = FLEETS[game.fleet].ships;
    const seen = new Set();
    const sunk = new Set();
    for (const s of Array.isArray(saved.shots) ? saved.shots : []) {
      if (!s || !Number.isInteger(s.cell) || s.cell < 0 || s.cell >= CELLS || seen.has(s.cell)) continue;
      const ship = Number.isInteger(s.sunk) && s.sunk >= 0 && s.sunk < ships.length && !sunk.has(s.sunk) ? s.sunk : null;
      if (ship !== null) sunk.add(ship);
      seen.add(s.cell);
      game.shots.push({ cell: s.cell, hit: !!s.hit || ship !== null, sunk: ship });
    }
    return game;
  }

  /** The fleet's ships, each with `sunk` true once a shot sank it. */
  function fleetStatus(game) {
    const sunk = new Set(game.shots.filter((s) => s.sunk !== null).map((s) => s.sunk));
    return FLEETS[game.fleet].ships.map((ship, i) => ({ ...ship, index: i, sunk: sunk.has(i) }));
  }

  /** A copy of the game with `cell` marked: "miss", "hit", a ship index for sunk, or "clear". Keeps its place in the order. */
  function mark(game, cell, result) {
    const shots = game.shots.map((s) => ({ ...s }));
    const at = shots.findIndex((s) => s.cell === cell);
    if (result === "clear") {
      if (at >= 0) shots.splice(at, 1);
      return { ...game, shots };
    }
    const shot = {
      cell,
      hit: result !== "miss",
      sunk: typeof result === "number" ? result : null,
    };
    if (at >= 0) shots[at] = shot;
    else shots.push(shot);
    // A ship sinks once: marking it sunk here takes it off any other square.
    if (shot.sunk !== null) shots.forEach((s) => { if (s !== shot && s.sunk === shot.sunk) s.sunk = null; });
    return { ...game, shots };
  }

  /** Where each shot sits in the order, and what it found. */
  function board(game) {
    const order = new Int16Array(CELLS).fill(-1);
    const hit = new Uint8Array(CELLS);
    game.shots.forEach((s, i) => { order[s.cell] = i; hit[s.cell] = s.hit ? 1 : 0; });
    return { order, hit };
  }

  /** The ships a sinking shot at `cell` could have sunk: afloat, and lying on hits ending at that shot. */
  function sinkChoices(game, cell) {
    const { order, hit } = board(game);
    const at = order[cell] >= 0 ? order[cell] : game.shots.length;
    return fleetStatus(game)
      .filter((ship) => {
        const sunkHere = game.shots.find((s) => s.cell === cell && s.sunk === ship.index);
        if (ship.sunk && !sunkHere) return false;
        return placements(ship.size).some((p) => p.cells.includes(cell) &&
          p.cells.every((c) => c === cell || (hit[c] && order[c] < at)));
      })
      .map((ship) => ship.index);
  }

  /**
   * The chance of a ship on every square, from layouts that fit the shots.
   *   options.samples  how many layouts to keep (default 3000)
   *   options.budgetMs stop early after this long, once at least a few hundred layouts are kept (default: no limit)
   *   options.rng      a () => [0, 1) function (default: seeded from the shots, so the same board gives the same advice)
   * Returns { ok, odds, sunkCells, best, ranked, kept, afloat, hitsAfloat, done }:
   *   odds[cell]       chance of a ship there; shot squares are 0 for a miss and 1 for a hit
   *   sunkCells        hit squares that surely belong to a sunk ship
   *   best             the unshot square most likely to hold a ship (null when done or impossible)
   *   ranked           unshot squares, most likely first
   *   hitsAfloat       hits that belong to a ship still afloat, as far as we can tell
   */
  function analyse(game, options = {}) {
    const ships = FLEETS[game.fleet].ships;
    const status = fleetStatus(game);
    const afloat = status.filter((s) => !s.sunk);
    const { order, hit } = board(game);
    const shotAt = new Uint8Array(CELLS);
    game.shots.forEach((s) => { shotAt[s.cell] = 1; });
    const hits = game.shots.filter((s) => s.hit).map((s) => s.cell);
    const done = afloat.length === 0;

    const empty = {
      ok: false, odds: new Float64Array(CELLS), sunkCells: [], best: null, ranked: [], kept: 0,
      afloat: afloat.map((s) => s.index), hitsAfloat: [], done,
    };

    // Each sunk ship lies on hits, through the shot that sank it, fired no later than that shot.
    const sunkOptions = [];
    for (const s of game.shots) {
      if (s.sunk === null) continue;
      const at = order[s.cell];
      const opts = placements(ships[s.sunk].size).filter((p) => p.cells.includes(s.cell) &&
        p.cells.every((c) => hit[c] && order[c] <= at));
      if (!opts.length) return empty;
      sunkOptions.push(opts);
    }
    // Ships still afloat can't sit on a miss, and can't be hit on every square (they'd have sunk).
    const afloatOptions = afloat
      .slice()
      .sort((a, b) => b.size - a.size)
      .map((ship) => placements(ship.size).filter((p) =>
        p.cells.every((c) => !(shotAt[c] && !hit[c])) && !p.cells.every((c) => hit[c])));
    if (afloatOptions.some((o) => !o.length)) return empty;

    const rng = options.rng || HLRandom.seeded(hashShots(game));
    const want = options.samples || 3000;
    const maxTries = want * 30;
    // How much more often a placement covering a loose hit is tried. Higher finds fitting layouts
    // faster but weights them more unevenly, which makes the odds noisier.
    const BIAS = 6;
    const budget = options.budgetMs || Infinity;
    const started = Date.now();

    const count = new Float64Array(CELLS);
    const sunkCount = new Float64Array(CELLS);
    let total = 0;
    let kept = 0;
    const occ = new Uint8Array(CELLS);
    const blocked = new Uint16Array(CELLS);
    const isHit = new Uint8Array(CELLS);
    hits.forEach((c) => { isHit[c] = 1; });
    const covered = new Uint8Array(CELLS);
    const placed = [];

    const fits = (p) => {
      for (const c of p.cells) if (occ[c] || blocked[c]) return false;
      return true;
    };
    const put = (p, sunk) => {
      for (const c of p.cells) { occ[c] = sunk ? 2 : 1; covered[c] = 1; }
      if (!game.touch) for (const c of p.halo) blocked[c]++;
      placed.push(p);
    };

    for (let tries = 0; tries < maxTries && kept < want; tries++) {
      if ((tries & 63) === 0 && kept >= 400 && Date.now() - started > budget) break;
      occ.fill(0); blocked.fill(0); covered.fill(0); placed.length = 0;
      let weight = 1;
      let failed = false;
      for (const opts of sunkOptions) {
        const valid = opts.filter(fits);
        if (!valid.length) { failed = true; break; }
        weight *= valid.length;
        put(valid[Math.floor(rng() * valid.length)], true);
      }
      if (!failed) {
        for (const opts of afloatOptions) {
          let sum = 0;
          const valid = [];
          const scores = [];
          for (const p of opts) {
            if (!fits(p)) continue;
            let loose = 0;
            for (const c of p.cells) if (isHit[c] && !covered[c]) loose++;
            const score = 1 + BIAS * loose;
            valid.push(p); scores.push(score); sum += score;
          }
          if (!valid.length) { failed = true; break; }
          let pick = rng() * sum;
          let i = 0;
          while (i < valid.length - 1 && pick >= scores[i]) { pick -= scores[i]; i++; }
          weight *= sum / scores[i]; // undo the bias: uniform would pick each with 1 / valid.length
          put(valid[i], false);
        }
      }
      if (failed) continue;
      // Every hit belongs to some ship.
      let allCovered = true;
      for (const c of hits) if (!covered[c]) { allCovered = false; break; }
      if (!allCovered) continue;
      kept++;
      total += weight;
      for (let c = 0; c < CELLS; c++) {
        if (occ[c]) count[c] += weight;
        if (occ[c] === 2) sunkCount[c] += weight;
      }
    }
    if (!kept) return empty;

    const odds = new Float64Array(CELLS);
    for (let c = 0; c < CELLS; c++) odds[c] = shotAt[c] ? (hit[c] ? 1 : 0) : count[c] / total;
    const SURE = 1 - 1e-9;
    const sunkCells = hits.filter((c) => sunkCount[c] / total >= SURE);
    const hitsAfloat = hits.filter((c) => sunkCount[c] / total < SURE);
    const ranked = [];
    for (let c = 0; c < CELLS; c++) if (!shotAt[c]) ranked.push(c);
    // Most likely first; on a tie, nearer the middle (which also keeps the advice steady).
    const centre = (c) => Math.abs((c % SIZE) - 4.5) + Math.abs(Math.floor(c / SIZE) - 4.5);
    ranked.sort((a, b) => odds[b] - odds[a] || centre(a) - centre(b) || a - b);
    const best = done || !ranked.length || odds[ranked[0]] <= 0 ? null : ranked[0];
    return { ok: true, odds, sunkCells, best, ranked, kept, afloat: afloat.map((s) => s.index), hitsAfloat, done };
  }

  /** A seed from the board, so the same board always gets the same advice. */
  function hashShots(game) {
    let h = 2166136261;
    const text = game.fleet + (game.touch ? 1 : 0) + game.shots.map((s) => s.cell + (s.hit ? "h" : "m") + (s.sunk ?? "")).join(",");
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    return h >>> 0;
  }

  /** A random legal layout of the whole fleet, for tests and practice: one placement per ship. */
  function randomLayout(fleet, touch, rng) {
    const ships = FLEETS[fleet].ships;
    for (let attempt = 0; attempt < 1000; attempt++) {
      const occ = new Uint8Array(CELLS);
      const blocked = new Uint8Array(CELLS);
      const layout = [];
      let ok = true;
      for (const ship of ships) {
        const valid = placements(ship.size).filter((p) => p.cells.every((c) => !occ[c] && !blocked[c]));
        if (!valid.length) { ok = false; break; }
        const p = valid[Math.floor(rng() * valid.length)];
        p.cells.forEach((c) => { occ[c] = 1; });
        if (!touch) p.halo.forEach((c) => { blocked[c] = 1; });
        layout.push(p.cells);
      }
      if (ok) return layout;
    }
    throw new Error("no layout fits");
  }

  const api = {
    SIZE, CELLS, COLS, FLEETS,
    coord, placements, newGame, normalize, fleetStatus, mark, sinkChoices, analyse, randomLayout,
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Battleship = api;
})(this);
