'use strict';

/*
 * Engine tests for puzzle.js: the rules, the solver and the generator.
 * Run from the project folder:  node tests/engine.test.js
 * (No dependencies. Exits with code 1 if anything fails.)
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ctx = {};
vm.createContext(ctx);
vm.runInContext(
  fs.readFileSync(path.join(__dirname, '..', '..', '..', 'logic', 'random.js'), 'utf8') + '\n' +
  fs.readFileSync(path.join(__dirname, '..', 'puzzle.js'), 'utf8') +
  '\nthis.P = Puzzle; this.TERRAINS = TERRAINS; this.CROPS = CROPS; this.MAX_CROP = MAX_CROP;',
  ctx,
);
const { P, TERRAINS, CROPS, MAX_CROP } = ctx;

let passed = 0, failed = 0;
function check(name, cond, detail = '') {
  if (cond) passed++;
  else { failed++; console.log(`  ✗ ${name}${detail ? ` (${detail})` : ''}`); }
}
function section(name, fn) {
  console.log(name);
  try { fn(); } catch (err) { check(`${name}: no errors`, false, err.stack); }
}

/** A seeded random generator, so failures can be reproduced. */
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A board from rows of text: "." hidden, G R D S a terrain, optionally followed by
 * a crop level, e.g. "G3". Tokens are separated by spaces.
 */
function board(rows) {
  const map = { G: 0, R: 1, D: 2, S: 3 };
  const cells = rows.map(r => r.trim().split(/\s+/));
  const b = P.makeBoard(cells.length, cells[0].length);
  cells.flat().forEach((tok, i) => {
    if (tok[0] === '.') return;
    b.terrain[i] = map[tok[0]];
    if (tok[1]) b.crop[i] = Number(tok[1]);
  });
  return b;
}
const msgs = b => P.checkGivens(b).messages;
const valid = b => msgs(b).length === 0;
const has = (b, re) => msgs(b).some(m => re.test(m));

/** Every rule of the puzzle, checked directly on a fully filled board. */
function ruleBreaks(s) {
  const out = [];
  const { id, list } = P.findRegions(s), { around } = P.neighbors(s.rows, s.cols);
  for (const reg of list) {
    const n = reg.cells.length;
    if (n > MAX_CROP) out.push('area too big');
    const crops = reg.cells.map(i => s.crop[i]).sort((a, b) => a - b);
    if (crops.join() !== Array.from({ length: n }, (_, k) => k + 1).join()) out.push(`area crops ${crops.join()}`);
  }
  for (let i = 0; i < s.terrain.length; i++) {
    for (const j of around[i]) {
      if (s.terrain[i] === s.terrain[j] && id[i] !== id[j]) out.push('areas touch');
      if (s.crop[i] === s.crop[j]) out.push('crops touch');
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */

section('Names and setup', () => {
  check('four terrains: Grass, Rock, Dirt, Sand', TERRAINS.map(t => t.name).join() === 'Grass,Rock,Dirt,Sand');
  check('five crops in level order', CROPS.map(c => c.name).join() === 'Sweet Potato,Coca Leaf,Chili,Corn,Quinoa');
  check('crop levels go up to 5', MAX_CROP === 5);
  const b = P.makeBoard(5, 9);
  check('a new board is all hidden', b.terrain.length === 45 && b.terrain.every(t => t === null) && b.crop.every(c => c === null));
  const c = P.cloneBoard(b);
  c.terrain[0] = 1;
  check('cloning copies the board', b.terrain[0] === null);
});

section('Rule: areas hold 1 to 5 tiles', () => {
  check('an area of 5 is fine', valid(board(['G G G G G', '. . . . .'])));
  check('an area of 6 is flagged', has(board(['G G G G G G', '. . . . . .']), /6 tiles \(max 5\)/));
});

section('Rule: an area of N tiles grows crops 1 to N once each', () => {
  check('the same crop twice in one area is flagged', has(board(['G1 G G1', 'R R R']), /appears twice in one area/));
  check('a crop above the size of a finished area is flagged', has(board(['G3 G R', 'R R R']), /too big for a 2-tile area/));
  check('crops up to the size of a finished area are fine', valid(board(['G2 G1 R', 'R R R'])));
  // Grass can only grow by the hidden tile: at most 3 tiles.
  check('a crop above what an open area can reach is flagged',
    has(board(['G4 G . R R', 'D D D D D']), /can grow to 3 tiles at most/));
  check('a crop that an open area can still reach is fine', valid(board(['G3 G . R R', 'D D D D D'])));
});

section('Rule: matching crops never touch', () => {
  check('side by side is flagged', has(board(['G1 R1', '. .']), /Two Sweet Potato \(1\) crops touch/));
  check('corner to corner is flagged', has(board(['G2 .', '. R2']), /Two Coca Leaf \(2\) crops touch/));
  check('two apart is fine', valid(board(['G1 R . R1', '. . . .'])));
});

section('Rule: areas of one terrain never touch, not even at a corner', () => {
  check('corner touch with both tiles between uncovered is flagged',
    has(board(['G R', 'R G']), /Two separate Grass areas touch at a corner/));
  check('corner touch is fine while a tile between is hidden', valid(board(['G .', 'R G'])));
  check('different terrains may touch anywhere', valid(board(['G R', 'D S'])));
});

section('Rule: areas that meet at a corner must become one area', () => {
  // Both tiles between hidden: the Grass parts must join, so they are one area.
  check('the same crop in both parts is flagged',
    has(board(['G1 G . . .', 'R . G G1 .', '. . . . .']), /appears twice in Grass tiles that meet at a corner/));
  check('different crops in the parts are fine', valid(board(['G1 G . . .', 'R . G G2 .', '. . . . .'])));
  check('parts too big to join (3 + 2 + 1 > 5) are flagged',
    has(board(['G G G . .', '. . . G G', '. . . . .']), /must join into one, but that would make more than 5 tiles/));
  check('one tile between uncovered as another terrain still forces the join',
    has(board(['G G R . .', '. . G G G', '. . . . .']), /must join into one/));
  check('parts that can still join legally (1 + 1 + 1) are fine', valid(board(['G . .', '. G .', '. . .'])));
  const a = P.analyze(board(['G G . . .', 'R . G G4 .', '. . . . .', '. . . . .', '. . . . .']));
  check('the solver knows the parts share their crops', !P.bitsOf(a.candidates[0]).includes(4), P.bitsOf(a.candidates[0]).join());
});

section('Rule: a crop needs uncovered land', () => {
  const b = board(['G .', '. .']);
  b.crop[1] = 2;
  check('a crop on a hidden tile is flagged', has(b, /hidden tile/));
});

section('How far an area can grow', () => {
  const lim = b => P.regionLimits(b, P.findRegions(b));
  check('a finished area is its own size', lim(board(['G G R', 'R R R']))[0] === 2);
  check('an open area counts the hidden tiles it can reach', lim(board(['G G . R R', 'D D D D D']))[0] === 3);
  check('never more than 5', Math.max(...lim(board(['G . . . . .', '. . . . . .', '. . . . . .']))) === 5);
  // The only hidden tile next to the top Grass area also touches another Grass
  // area at a corner; joining both would give 3 + 1 + 2 = 6 tiles, so Grass can't grow there.
  const b = board(['G G G . .', 'R R R . G', '. . . . G']);
  check('a hidden tile that would join areas into too big an area is not counted', lim(b)[0] === 3);
});

section('The solver', () => {
  // A closed area of 3 with two crops known: the last tile must be the missing crop.
  const a1 = P.analyze(board(['G1 G3 G R', 'R R R R']));
  check('a finished area fills in its missing crop', P.bitsOf(a1.candidates[2]).join() === '2', P.bitsOf(a1.candidates[2]).join());
  // A crop rules itself out on every touching tile, corners included.
  const a2 = P.analyze(board(['G1 . .', '. D .', '. . R2']));
  const c2 = P.bitsOf(a2.candidates[4]);
  check('touching crops are ruled out', c2.length > 0 && !c2.includes(1) && !c2.includes(2), c2.join());
  const one = P.generate(5, 5, rng(99));
  const nearly = P.cloneBoard(one);
  nearly.crop[0] = null;
  const a3 = P.analyze(nearly);
  check('one missing crop on a full board: unique, and the right one', a3.unique && a3.solution[0] === one.crop[0]);
  const blank = board(['G G . . .', '. . . . .']);
  check('several answers: not unique', !P.analyze(blank).unique && P.countSolutions(blank, 5).count > 1);
  // The Grass area is finished at 2 tiles, so its open tile must be 1, but it touches a 1.
  const stuck = board(['G2 G D1', 'R R R']);
  check('a contradiction is reported', valid(stuck) && /No arrangement/.test(P.analyze(stuck).messages[0]));
});

section('Possible terrains under hidden tiles', () => {
  const names = (b, i) => {
    const m = P.terrainOptions(b)[i];
    return TERRAINS.filter((_, t) => m & (1 << t)).map(t => t.name).join();
  };
  check('a blank board: anything goes', P.terrainOptions(P.makeBoard(5, 5)).every(m => m === 15));
  check('uncovered tiles get no marks', P.terrainOptions(board(['G .', '. .']))[0] === 0);
  check('not a terrain that would grow an area past 5 tiles', !/Grass/.test(names(board(['G G G G G', '. . . . .']), 5)));
  check('not a terrain that would touch its own kind at a corner',
    !/Grass/.test(names(board(['G R .', 'R . .', '. . .']), 4)), names(board(['G R .', 'R . .', '. . .']), 4));
  // Grass holds a Chili (3) in 2 tiles, and the hidden tile is its only way to grow.
  const forced = board(['G3 G . D', 'R R R D', '. . . .']);
  check('the only terrain that lets an area hold its crops', names(forced, 2) === 'Grass', names(forced, 2));
  check('a board that breaks a rule gives no answer', P.terrainOptions(board(['G1 G1', '. .'])) === null);
});

section('The generator', () => {
  const r = rng(12345);
  let breaks = 0, notUnique = 0, badStart = 0, sizes = new Set();
  for (let k = 0; k < 40; k++) {
    const [rows, cols] = k % 2 ? [5, 9] : [5, 5];
    const { solution: s, start } = P.generatePuzzle(rows, cols, r);
    sizes.add(`${s.rows}x${s.cols}`);
    breaks += ruleBreaks(s).length;
    if (!P.consistentWith(start, s)) badStart++;
    const puzzle = { rows, cols, terrain: s.terrain.slice(), crop: start.crop.slice() };
    const c = P.countSolutions(puzzle, 2, 500000);
    if (c.count !== 1 || c.aborted) notUnique++;
  }
  check('both official sizes come out the right shape', sizes.has('5x5') && sizes.has('5x9'));
  check('40 generated answers follow every rule', breaks === 0, `${breaks} problems`);
  check('starting crops match the answer', badStart === 0);
  check('every puzzle has exactly one answer once the land is uncovered', notUnique === 0, `${notUnique} not unique`);
  const s = P.generate(5, 9, rng(7));
  check('a full answer passes the rule check', valid(s));
  check('a full answer has exactly one answer', P.countSolutions(s, 2).count === 1);
});

section('Soundness: a real game, part uncovered, is never misjudged', () => {
  // Uncover random parts of real answers, like a game in progress. The solver must
  // never flag a rule break, never rule out the true crop, and when it says only
  // one answer fits, that answer must be the true one.
  const r = rng(2026);
  let flagged = 0, lost = 0, wrongUnique = 0, uniques = 0, trials = 0, terrainLost = 0, terrainRuled = 0;
  // FUZZ=8 node tests/engine.test.js runs a bigger sweep.
  const rounds = 120 * (Number(process.env.FUZZ) || 1);
  for (let k = 0; k < rounds; k++) {
    const [rows, cols] = k % 3 ? [5, 9] : [5, 5];
    const s = P.generate(rows, cols, r);
    for (let rep = 0; rep < 12; rep++) {
      const pLand = [0.3, 0.6, 0.85, 1][rep % 4], pCrop = [0.15, 0.35, 0.6][rep % 3];
      const b = P.makeBoard(rows, cols);
      for (let i = 0; i < rows * cols; i++) {
        if (r() < pLand) {
          b.terrain[i] = s.terrain[i];
          if (r() < pCrop) b.crop[i] = s.crop[i];
        }
      }
      trials++;
      if (rep % 3 === 0) {
        const opts = P.terrainOptions(b, { timeBudgetMs: 200 });
        if (!opts) flagged++;
        else {
          for (let i = 0; i < rows * cols; i++) {
            if (b.terrain[i] !== null) continue;
            if (!(opts[i] & (1 << s.terrain[i]))) terrainLost++;
            terrainRuled += 4 - TERRAINS.filter((_, t) => opts[i] & (1 << t)).length;
          }
        }
      }
      const a = P.analyze(b, { timeBudgetMs: 200 });
      if (a.messages.length && !a.incomplete) { flagged++; continue; }
      if (!a.candidates) continue;
      for (let i = 0; i < rows * cols; i++) {
        if (b.terrain[i] !== null && b.crop[i] === null && !(a.candidates[i] & (1 << s.crop[i]))) lost++;
      }
      if (a.unique) {
        uniques++;
        if (a.solution.some((c, i) => b.terrain[i] !== null && c !== s.crop[i])) wrongUnique++;
      }
    }
  }
  check(`${trials} part-uncovered boards: no false rule breaks`, flagged === 0, `${flagged} flagged`);
  check('the true crop is always still a candidate', lost === 0, `${lost} lost`);
  check('when one answer fits, it is the true one', wrongUnique === 0, `${wrongUnique} wrong of ${uniques}`);
  check('the fuzz reaches solvable boards too', uniques > 20, `${uniques} unique`);
  check('the true terrain is always still possible', terrainLost === 0, `${terrainLost} lost`);
  check('and wrong terrains do get ruled out', terrainRuled > 100, `${terrainRuled} ruled out`);
});

console.log(failed ? `\n${failed} failed, ${passed} passed` : `\nAll ${passed} engine checks passed`);
process.exitCode = failed ? 1 : 0;
