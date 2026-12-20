// Engine tests: node tests/engine.test.js   (FUZZ=N scales the random run)
'use strict';
const S = require('../engine.js');

const { check, done } = require("../../../tests/check.js").suite();
const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;
const dog = (open, filled = []) => [...open.map(v => ({ v })), ...filled.map(v => ({ v, filled: true }))];
const move = (res, id) => res.moves.find(m => m.id === id);
const run = (input) => S.analyze({ yard: 0, buried: 0, treats: 0, paws: 0, scored: 0, ...input });
/** Chance that 2 dice bust a yard of y when only the given numbers can be placed (one space each). */
function bustTwo(y, open) {
  let p = 0;
  for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) {
    const spaces = open.slice();
    let buried = y;
    for (const v of [a, b]) { const i = spaces.indexOf(v); if (i >= 0) spaces.splice(i, 1); else buried += v; }
    if (buried > 7) p += 1 / 36;
  }
  return p;
}

// ---------- dice ----------
for (const k of [1, 2, 3, 8]) {
  const list = S.outcomes(k);
  const total = list.reduce((a, o) => a + o.p, 0);
  check(`outcomes(${k}) add up to 1`, near(total, 1, 1e-12), total);
  check(`outcomes(${k}) each use ${k} dice`, list.every(o => o.counts.slice(1).reduce((a, b) => a + b, 0) === k));
}
check('two dice land 21 different ways', S.outcomes(2).length === 21);

// ---------- the dog cards ----------
{
  check('32 dog cards', S.DOGS.length === 32);
  check('dog names are all different', new Set(S.DOGS.map(d => d.name)).size === 32);
  check('every dog has 1 to 4 spaces of 1-6', S.DOGS.every(d => d.spaces.length >= 1 && d.spaces.length <= 4 && d.spaces.every(v => v >= 1 && v <= 6)));
  check('3-space dogs have 1 paw print, others none (Doog has 2)', S.DOGS.every(d => d.paws === (d.name === 'Doog' ? 2 : d.spaces.length === 3 ? 1 : 0)));
  check('80 spaces and 17 paw prints in the deck', S.DOGS.reduce((a, d) => a + d.spaces.length, 0) === 80 && S.DOGS.reduce((a, d) => a + d.paws, 0) === 17);
  const doog = S.DOGS.find(d => d.name === 'Doog');
  check('Doog is the big one: 6, 5, 2, 3', doog.spaces.join() === '6,5,2,3');
}

// ---------- Retrieve looks at the real deck ----------
{
  // Half the deck shows a 1: then the die finishes your last dog (scored, safe),
  // and the 2 dice after it can only be buried.
  const r = run({ dogs: [dog([1])], tricks: ['retrieve'], deck: [[1, 4], [2, 3]], scored: 4 });
  const m = move(r, 'retrieve');
  // Scores when the top dog has a 1 (1 in 2), or else when the next 2 dice show one (11 in 36).
  check('Retrieve: scoring odds use the deck', near(m.score, 1 / 2 + 1 / 2 * 11 / 36), m.score);
  check('Retrieve: a scored die stays counted even if you bust later', m.fill >= 0.5 - 1e-9, m.fill);
  check('Retrieve tip counts the matching cards', /1 of the 2 cards/.test(m.tips.join(' ')), m.tips);
}

// ---------- busting ----------
{
  // Yard at 6: only a 1 fits, anything else buried goes over 7.
  const r = run({ dogs: [dog([1])], tricks: ['howl'], yard: 6, buried: 1, scored: 5 });
  const m = move(r, 'howl');
  check('one die, one good face: bust 5 in 6', near(m.bust, 5 / 6), m.bust);
  check('one die, one good face: fills 1 in 6', near(m.fill, 1 / 6), m.fill);
}
{
  const r = run({ dogs: [dog([1])], tricks: ['howl'], yard: 6, buried: 1, treats: 1, scored: 5 });
  check('a treat rerolls a busting roll: bust 25 in 36', near(move(r, 'howl').bust, 25 / 36), move(r, 'howl').bust);
}
{
  // Burying up to exactly 7 is safe.
  const r = run({ dogs: [dog([6])], tricks: ['howl'], yard: 1, buried: 1, scored: 5 });
  check('a yard of exactly 7 is not a bust', move(r, 'howl').bust === 0, move(r, 'howl').bust);
}

// ---------- scoring ----------
{
  const r = run({ dogs: [dog([4])], tricks: ['howl'], scored: 5 });
  check('filling your last space scores (1 in 6)', near(move(r, 'howl').score, 1 / 6), move(r, 'howl').score);
}
{
  const r = run({ dogs: [dog([], [2, 5]), dog([3])], tricks: ['beg'] });
  const sc = move(r, 'score');
  check('Score your dogs is offered when a dog is complete', !!sc);
  check('scoring a dog is worth more than leaving it', sc.gain > 0, sc.gain);
}
check('no Score move without a complete dog', !move(run({ dogs: [dog([3])], tricks: ['beg'] }), 'score'));

// ---------- treat tricks ----------
{
  const r = run({ dogs: [dog([6, 5])], tricks: ['beg', 'chew', 'gobble', 'stay'], treats: 3, paws: 2 });
  check('Beg: 1 + paw prints', near(move(r, 'beg').treats, 3 + 3));
  check('Chew: double, then 1 more', near(move(r, 'chew').treats, 3 * 2 + 1));
  check('Gobble: 7 minus your highest open space', near(move(r, 'gobble').treats, 3 + 7 - 6));
  check('Stay: 1 per face-down trick (6 minus 4 face up)', near(move(r, 'stay').treats, 3 + 2));
}
{
  // Play Dead: bury for treats when there's room.
  const r = run({ dogs: [dog([1])], tricks: ['playdead'] });
  const m = move(r, 'playdead');
  check('Play Dead never busts from an empty yard', m.bust === 0);
  check('Play Dead earns treats', m.treats > 2, m.treats);
}

// ---------- face-down tricks and treats on tiles ----------
{
  const r = run({ dogs: [dog([6, 5])], tricks: ['stay', 'walk'], facedown: 3, treats: 1 });
  check('Stay counts the face-down tricks you give it', near(move(r, 'stay').treats, 1 + 3));
  const t = run({ dogs: [dog([6, 5])], tricks: ['beg', 'walk'], treatOn: { beg: 1 }, treats: 0 });
  check('a treat on a trick tile comes with it', near(move(t, 'beg').treats, 1 + 1));
  check('...and the tip says to take it', /Take the treat on it first/.test(move(t, 'beg').tips[0]), move(t, 'beg').tips);
  check('other tricks do not get that treat', !move(t, 'walk').bonus);
}

// ---------- choosing dice ----------
{
  // Fetch with two open 3s: one 3 fills 1; two to four 3s fill 2 (burying up to 6);
  // five or more would bury 9+ and bust, so you keep a different number instead.
  const r = run({ dogs: [dog([3, 3])], tricks: ['fetch'] });
  const C = (n, k) => { let c = 1; for (let i = 0; i < k; i++) c = c * (n - i) / (i + 1); return c; };
  const P = c => C(8, c) * (1 / 6) ** c * (5 / 6) ** (8 - c);
  check('Fetch keeps the 3s unless burying them would bust', near(move(r, 'fetch').fill, P(1) + 2 * (P(2) + P(3) + P(4))), move(r, 'fetch').fill);
}
{
  const r = run({ dogs: [dog([1, 2, 3])], tricks: ['guard', 'bolt', 'search', 'hunt', 'scavenge'], yard: 3, buried: 1, paws: 1 });
  const guard = move(r, 'guard').tips.join(' ');
  check('Guard names a number', /Name [0-6]\./.test(guard), guard);
  const bolt = move(r, 'bolt').tips.join(' ');
  check('Bolt sets aside 3 to 12 dice', /Set aside (\d+) dice/.test(bolt) && +bolt.match(/aside (\d+)/)[1] >= 3, bolt);
  check('Hunt never fills more than 2', move(r, 'hunt').fill <= 2 + 1e-9);
  for (const m of r.moves) check(`${m.name} odds are probabilities`, [m.bust, m.score].every(x => x >= -1e-9 && x <= 1 + 1e-9), m);
}

// ---------- repeating ----------
{
  const lots = run({ dogs: [dog([1, 2, 3]), dog([4, 5, 6])], tricks: ['run'] });
  const few = run({ dogs: [dog([6], [1, 2]), dog([5], [3])], tricks: ['run'], yard: 5, buried: 2 });
  const free = run({ dogs: [dog([6])], tricks: ['run'], yard: 5, buried: 2 });
  check('Run: nothing on your dogs means busting costs little', /costs you little/.test(move(free, 'run').tips.join(' ')), move(free, 'run').tips);
  check('Run: lots of open spaces means keep rolling', /Keep going|while your yard/.test(move(lots, 'run').tips.join(' ')), move(lots, 'run').tips);
  check('Run: one space and a full yard means stop', /Stop after the first roll|while your yard is [0-4] or less/.test(move(few, 'run').tips.join(' ')), move(few, 'run').tips);
}
{
  // Roll Over clears the yard before the buried dice are rolled again: with spaces
  // for 1-4, only two dice of 5 or 6 (4 in 36) bust, and with dice to lose you stop there.
  const r = run({ dogs: [dog([1, 2, 3, 4], [6, 6]), dog([1, 2, 3, 4], [5])], tricks: ['rollover'], yard: 7, buried: 2 });
  check('Roll Over from a full yard busts only on two big dice', near(move(r, 'rollover').bust, 4 / 36), move(r, 'rollover').bust);
}

// ---------- six dogs ----------
{
  const r = run({ dogs: [dog([2]), dog([3])], tricks: ['howl'], scored: 4 });
  check('Howl with 6 dogs only rolls', /already have 6 dogs/.test(move(r, 'howl').tips.join(' ')));
}

// ---------- ranking ----------
{
  const r = run({ dogs: [dog([3, 5]), dog([1, 6], [2])], tricks: S.FIRST_GAME, yard: 4, buried: 2, treats: 1, paws: 1, scored: 1 });
  check('every face-up trick is ranked', r.moves.length === 6);
  check('moves come best first', r.moves.every((m, i) => i === 0 || r.moves[i - 1].v >= m.v));
}

// ---------- treats ----------
{
  const r = run({ dogs: [dog([1])], tricks: ['howl'], yard: 6, buried: 1, treats: 2, scored: 5 });
  check('two treats: three tries, bust (5/6)^3', near(move(r, 'howl').bust, (5 / 6) ** 3), move(r, 'howl').bust);
  check('treats spent come off your treats', move(r, 'howl').treats < 2 && move(r, 'howl').treats > 0);
}

// ---------- every trick, one at a time ----------
{
  // Guard: with a full yard and dice to lose, name 0 and nothing can go wrong.
  const r = run({ dogs: [dog([6], [1, 2])], tricks: ['guard'], yard: 7, buried: 2 });
  check('Guard: name 0 when any burial would bust you', /Name 0\./.test(move(r, 'guard').tips[0]) && move(r, 'guard').bust === 0, move(r, 'guard'));
}
{
  // Fetch from a full yard: keep a lone 3; otherwise name a number nobody rolled.
  const r = run({ dogs: [dog([3], [1, 2])], tricks: ['fetch'], yard: 7, buried: 2 });
  let fill = 0, bust = 0;
  for (const o of S.outcomes(8)) {
    if (o.counts[3] === 1) fill += o.p;
    else if (o.counts.slice(1).every(n => n > 0)) bust += o.p;
  }
  check('Fetch: fills only on a single 3', near(move(r, 'fetch').fill, fill), move(r, 'fetch').fill);
  check('Fetch: busts only when all six numbers showed up', near(move(r, 'fetch').bust, bust), move(r, 'fetch').bust);
  check('Fetch tip mentions naming a number not rolled', /not rolled/.test(move(r, 'fetch').tips.join(' ')));
}
{
  // Dig: 2 paw prints wipe out two buried 1s; then 2 dice can only bust an empty yard on 8+.
  const r = run({ dogs: [dog([], [4]), dog([5])], tricks: ['dig'], yard: 2, buried: 2, paws: 2 });
  check('Dig: lowers your buried dice to nothing first', near(move(r, 'dig').bust, bustTwo(0, [5])), move(r, 'dig').bust);
  const none = run({ dogs: [dog([], [4]), dog([5])], tricks: ['dig'], yard: 2, buried: 2, paws: 0 });
  check('Dig with no paw prints is just 2 dice', near(move(none, 'dig').bust, bustTwo(2, [5])), move(none, 'dig').bust);
}
{
  // Scavenge: every die under your yard total can be discarded, so a yard of 7 is safe.
  const r = run({ dogs: [dog([2], [1])], tricks: ['scavenge'], yard: 7, buried: 2 });
  check('Scavenge: a yard of 7 never busts (anything under 7 can go)', move(r, 'scavenge').bust === 0, move(r, 'scavenge').bust);
  const low = run({ dogs: [dog([2], [1])], tricks: ['scavenge'], yard: 1, buried: 1 });
  check('Scavenge: a yard of 1 cannot discard anything', move(low, 'scavenge').bust > 0);
}
{
  // Play Dead from a full yard: place a 3 (1 in 6) or bust.
  const r = run({ dogs: [dog([3], [1])], tricks: ['playdead'], yard: 7, buried: 2 });
  check('Play Dead: from a full yard you bust unless it fits', near(move(r, 'playdead').bust, 5 / 6), move(r, 'playdead').bust);
}
{
  const r = run({ dogs: [dog([], [3, 4])], tricks: ['gobble'] });
  check('Gobble with no open spaces keeps all 7', near(move(r, 'gobble').treats, 7));
}
{
  const more = run({ dogs: [dog([1, 2, 3]), dog([4, 5, 6])], tricks: ['hunt'], paws: 3 });
  const fewer = run({ dogs: [dog([1, 2, 3]), dog([4, 5, 6])], tricks: ['hunt'], paws: 0 });
  check('Hunt: more paw prints, more dice to pick from', move(more, 'hunt').fill > move(fewer, 'hunt').fill);
}
{
  const r = run({ dogs: [dog([2, 6]), dog([3])], tricks: ['search'] });
  check('Search fills at most what a set of 8 can hold', move(r, 'search').fill <= 3 + 1e-9 && move(r, 'search').fill > 0);
}
{
  // Track: a treat that rerolls only the misses is worth having.
  const withTreat = run({ dogs: [dog([1, 2]), dog([3])], tricks: ['track'], treats: 1, yard: 5, buried: 1 });
  const without = run({ dogs: [dog([1, 2]), dog([3])], tricks: ['track'], treats: 0, yard: 5, buried: 1 });
  check('Track: a treat lowers the bust chance', move(withTreat, 'track').bust < move(without, 'track').bust);
}
{
  // Trot: moving a die to finish a dog is worth something over just rolling 2.
  const r = run({ dogs: [dog([2, 3], [1]), dog([6])], tricks: ['trot', 'dig'] });
  check('Trot: moving a die to complete a dog helps', move(r, 'trot').v > move(r, 'dig').v, [move(r, 'trot').v, move(r, 'dig').v]);
}
{
  // Bolt from a full yard with dice to lose: roll as few as allowed (3).
  const r = run({ dogs: [dog([1], [5, 6])], tricks: ['bolt'], yard: 7, buried: 2 });
  check('Bolt: risky position, set aside the minimum 3', /Set aside 3 dice/.test(move(r, 'bolt').tips.join(' ')), move(r, 'bolt').tips);
}
{
  // Dogpile takes your buried 6 as one of its dice, so it's safer than Run.
  const r = run({ dogs: [dog([1, 2]), dog([3], [4])], tricks: ['dogpile', 'run'], yard: 6, buried: 1 });
  check('Dogpile: pulling a die out of the yard is safer than Run', move(r, 'dogpile').bust < move(r, 'run').bust, [move(r, 'dogpile').bust, move(r, 'run').bust]);
}
{
  const r = run({ dogs: [dog([1]), dog([2]), dog([3])], tricks: ['sprint', 'chase'] });
  check('Sprint and Chase both give advice', move(r, 'sprint').tips.length > 1 && move(r, 'chase').tips.length > 1);
  check('Sprint rolls one die per incomplete dog', /Roll a die for each incomplete dog/.test(move(r, 'sprint').tips[0]));
}
{
  const r = run({ dogs: [dog([1, 2])], tricks: ['rollover'] });
  check('Roll Over with nothing buried just offers the extra die', /0 buried dice/.test(move(r, 'rollover').tips[0]), move(r, 'rollover').tips);
}

// ---------- the dog on top of the deck ----------
{
  // Howl draws the dog you can see: its 2 and 5 are new spaces for the die.
  const r = run({ dogs: [dog([], [3])], tricks: ['howl'], top: [2, 5] });
  check('Howl: the drawn top dog gets the die (2 in 6)', near(move(r, 'howl').fill, 2 / 6), move(r, 'howl').fill);
  const blind = run({ dogs: [dog([], [3])], tricks: ['howl'] });
  check('Howl: an unknown dog cannot take the die', near(move(blind, 'howl').fill, 0), move(blind, 'howl').fill);
}
{
  const r = run({ dogs: [dog([1])], tricks: ['retrieve'], top: [1, 4], scored: 4 });
  check('Retrieve: a visible top dog with your number scores for sure', near(move(r, 'retrieve').score, 1), move(r, 'retrieve').score);
  check('Retrieve tip names the number', /Set a die to 1/.test(move(r, 'retrieve').tips[0]), move(r, 'retrieve').tips);
  const miss = run({ dogs: [dog([1])], tricks: ['retrieve'], top: [5, 6] });
  check('Retrieve: says so when the top dog has nothing you need', /no number you need/.test(move(miss, 'retrieve').tips[0]));
}
{
  // Fast scoring mid-Run draws the top dog, and you keep rolling onto it.
  const known = run({ dogs: [dog([3])], tricks: ['run'], top: [1, 2, 4, 5, 6] });
  const unknown = run({ dogs: [dog([3])], tricks: ['run'] });
  check('After a fast score the new top dog can take more dice', move(known, 'run').fill > move(unknown, 'run').fill, [move(known, 'run').fill, move(unknown, 'run').fill]);
}

// ---------- winning and the six-dog limit ----------
{
  const r = run({ dogs: [dog([], [1]), dog([], [2])], tricks: ['beg'], scored: 4 });
  check('Scoring your 5th and 6th dogs wins, so it is the best move', r.moves[0].id === 'score', r.moves.map(m => m.id));
}
{
  const r = run({ dogs: [dog([], [1]), dog([4])], tricks: ['beg'], scored: 3 });
  check('Scoring is offered alongside tricks', r.moves.some(m => m.id === 'score') && r.moves.some(m => m.id === 'beg'));
}
check('No tricks and no complete dogs: nothing to suggest', run({ dogs: [dog([2])], tricks: [] }).moves.length === 0);

// ---------- big positions stay quick ----------
// Six real dogs and every trick that can roll again used to take minutes, and the
// page froze while it thought. Now a search that runs long is cut short.
{
  const dogs = S.DOGS.slice(0, 6).map((c, i) => c.spaces.map((v, j) => ({ v, filled: (i + j) % 3 === 0 })));
  const t0 = Date.now();
  const r = run({ dogs, deck: S.DOGS.slice(6).map(c => c.spaces), tricks: ['bolt', 'chase', 'dogpile', 'run', 'sprint', 'walk'], yard: 3, buried: 1, treats: 8, paws: 3 });
  const ms = Date.now() - t0;
  check('six dogs and every repeating trick: answered in under 8 s', ms < 8000, ms + ' ms');
  check('the cut-short moves say they are a rough guide', r.moves.some(m => m.rough) && r.moves.filter(m => m.rough).every(m => /rough guide/.test(m.tips[m.tips.length - 1])));
  check('and still give sane numbers', r.moves.every(m => [m.v, m.fill, m.bust, m.score, m.treats].every(Number.isFinite) && m.bust >= 0 && m.bust <= 1 + 1e-9));
  console.log(`  (six dogs, every repeating trick: ${ms} ms)`);
}
{
  // The cut is only for big positions: a usual one is searched in full, as before.
  const small = { dogs: [dog([3, 5]), dog([1, 6], [2])], tricks: S.FIRST_GAME, yard: 4, buried: 2, treats: 1, paws: 1, scored: 1 };
  check('a small position is searched in full', run(small).moves.every(m => !m.rough));
}

// ---------- fuzz: random positions never break the engine ----------
{
  let seed = 7;
  const rnd = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
  const n = 60 * (+process.env.FUZZ || 1);
  let worst = 0, broken = 0;
  for (let i = 0; i < n; i++) {
    const dogs = Array.from({ length: 1 + rnd(4) }, () => Array.from({ length: 1 + rnd(3) }, () => ({ v: 1 + rnd(6), filled: rnd(3) === 0 })));
    const buried = rnd(3), yard = buried ? buried + rnd(Math.min(8 - buried, buried * 5 + 1)) : 0;
    const tricks = [...S.TRICKS].sort(() => rnd(3) - 1).slice(0, 6).map(t => t.id);
    const t0 = Date.now();
    const top = rnd(2) ? S.DOGS[rnd(32)].spaces : null;
    const treatOn = rnd(4) ? {} : { [tricks[0]]: 1 };
    const r = run({ dogs, tricks, top, treatOn, facedown: rnd(5), yard: Math.min(yard, 7), buried, treats: rnd(4), paws: rnd(4), scored: rnd(3) });
    worst = Math.max(worst, Date.now() - t0);
    for (const m of r.moves) {
      if (![m.v, m.fill, m.bust, m.score, m.treats].every(Number.isFinite) || m.bust < -1e-9 || m.bust > 1 + 1e-9 || !m.tips.length) broken++;
    }
  }
  check(`fuzz: ${n} random positions give sane numbers`, broken === 0, broken);
  check('fuzz: every position solves in under 2 s', worst < 2000, worst + ' ms');
  console.log(`  (slowest random position: ${worst} ms)`);
}

done();
