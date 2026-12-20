'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real controls.
   Squares are numbered row by row from the top left. */
HLSmoke.run({ key: 'slitherlink', note: 'The solver and the puzzle list have their own suite: node tests/solver.test.js.' }, async (t) => {
  const { check, eq, section, until, $, $$ } = t;

  const squares = () => $$('.sq');
  const size = () => Number($('#board').dataset.size);
  const board = () => squares().map((s) => (s.textContent === '' ? -1 : Number(s.textContent)));
  const bar = () => $('.hl-status-bar').className.replace('hl-status-bar', '').trim() || 'waiting';
  const lines = () => $$('#loop line');
  const key = (v) => $(`#pad [data-v="${v}"]`);
  const settled = () => until(() => bar() !== 'is-busy', { max: 5000 });
  async function give(i, v) {
    await t.click(squares()[i]);
    await t.click(key(v));
  }
  async function solve() {
    await t.click($('#solve'));
    await settled();
  }
  /** Does the loop drawn keep every rule? One loop, two lines at each dot it passes, and every clue met. */
  function fits() {
    const n = size(), seg = lines().map((l) => ['x1', 'y1', 'x2', 'y2'].map((a) => Math.round(Number(l.getAttribute(a)))));
    if (!seg.length) return false;
    const key2 = (x, y) => `${x},${y}`, at = new Map();
    seg.forEach(([x1, y1, x2, y2], k) => [key2(x1, y1), key2(x2, y2)].forEach((d) => at.set(d, [...(at.get(d) || []), k])));
    if ([...at.values()].some((l) => l.length !== 2)) return false;
    const seen = new Set([0]), todo = [0];
    while (todo.length) {
      const [x1, y1, x2, y2] = seg[todo.pop()];
      for (const d of [key2(x1, y1), key2(x2, y2)]) for (const k of at.get(d)) if (!seen.has(k)) { seen.add(k); todo.push(k); }
    }
    if (seen.size !== seg.length) return false;
    const has = new Set(seg.map(([x1, y1, x2, y2]) => [Math.min(x1, x2), Math.min(y1, y2), x1 === x2 ? 'v' : 'h'].join()));
    return board().every((v, i) => {
      if (v < 0) return true;
      const r = Math.floor(i / n), c = i % n;
      return [[c, r, 'h'], [c, r + 1, 'h'], [c, r, 'v'], [c + 1, r, 'v']].filter((e) => has.has(e.join())).length === v;
    });
  }

  /* ------------------------------------------------------------------ */

  await t.load(null);

  await section('First visit', async () => {
    eq('a 5 × 5 board with no clues', [squares().length, board().every((v) => v === -1)], [25, true]);
    check('5 × 5 is the size picked', $('#sizes [data-size="5"]').getAttribute('aria-checked') === 'true');
    eq('36 dots, at every corner', $$('#loop circle').length, 36);
    eq('the bar waits', bar(), 'waiting');
    check('Solve, Undo and Clear wait for clues', $('#solve').disabled && $('#undo').disabled && $('#clear').disabled);
    t.buttons('every square is a button with a name', squares());
    t.buttons('and every key on the pad', $$('#pad button'));
    t.fitsPhone();
  });

  await section('Giving clues', async () => {
    // A 2 × 2 block of 3s in the middle can only be ringed one way... with corners as 2s.
    for (const [i, v] of [[6, 2], [7, 3], [8, 2], [11, 3], [13, 3], [16, 2], [17, 3], [18, 2]]) await give(i, v);
    eq('clues show in their squares', board().slice(5, 10), [-1, 2, 3, 2, -1]);
    check('a clue says itself to a screen reader', squares()[7].getAttribute('aria-label').includes('clue 3'));
    await give(12, 0);
    eq('0 is a clue too', board()[12], 0);
    await solve();
    eq('solving draws the loop round the ring', bar(), 'is-done');
    check('and the loop keeps every rule', fits());
    await give(12, 1);
    eq('changing a clue takes the loop away', [bar(), lines().length], ['waiting', 0]);
    await solve();
    eq('a 1 inside that ring can\'t be met: the bar turns red', bar(), 'is-error');
    check('screen readers hear why', $('#said').textContent.includes('No loop'));
    check('and it says so under the bar', !$('#note').hidden && $('#note').textContent.includes('No loop'));
    await t.click(key(-1));
    eq('erase takes the clue away', board()[12], -1);
  });

  await section('More than one answer, and time running out', async () => {
    await t.click($('#clear'));
    await give(0, 3);
    await solve();
    eq('a lone 3 fits many loops: it shows one', bar(), 'is-done');
    check('one that keeps every rule', fits());
    check('and says there are others', !$('#note').hidden && $('#note').textContent.includes('more than one answer'), $('#note').textContent);
    // A solver that runs out of time, with or without an answer by then.
    const S = t.win.SlitherlinkSolver, real = S.solveAll;
    try {
      S.solveAll = () => Object.assign([], { gaveUp: true });
      await solve();
      check('out of time with nothing: red, and it says it stopped', bar() === 'is-error' && /taking too long/.test($('#note').textContent), $('#note').textContent);
      S.solveAll = (size, cells) => Object.assign([real(size, cells, 1)[0]], { gaveUp: true });
      await solve();
      check('out of time after one answer: shown, without claiming there are more', bar() === 'is-done' && fits() && !/more than one/.test($('#note').textContent) && /ran out of time/.test($('#note').textContent), $('#note').textContent);
    } finally { S.solveAll = real; }
    await t.click($('#clear'));
  });

  await section('The keyboard', async () => {
    await t.load(null);
    squares()[0].focus();
    await t.key(squares()[0], 'ArrowRight');
    await t.key(null, 'ArrowDown');
    await t.key(null, '2');
    eq('arrows move, a digit gives a clue', board()[6], 2);
    check('the focus follows', t.doc.activeElement === squares()[6]);
    await t.key(null, '0');
    eq('0 is a clue', board()[6], 0);
    await t.key(null, '4');
    eq('4 isn\'t', board()[6], 0);
    await t.key(null, 'Backspace');
    eq('Backspace takes it away', board()[6], -1);
  });

  await section('Random puzzles', async () => {
    const seen = new Set();
    for (let i = 0; i < 4; i++) {
      await t.click($('#random'));
      check(`puzzle ${i + 1}: clues fill in, no loop yet`, board().some((v) => v >= 0) && lines().length === 0 && bar() === 'waiting');
      seen.add(board().join());
      await solve();
      check(`puzzle ${i + 1}: solved, keeping every rule`, bar() === 'is-done' && fits());
    }
    check('never the same one twice in a row', seen.size >= 3, seen.size);
    await t.click($('#solve'));
    await t.click($('#random'));
    await settled();
    check('a new puzzle while solving: the old loop never shows', lines().length === 0 && bar() === 'waiting');
    t.fitsPhone();
  });

  await section('Sizes', async () => {
    await t.load(null);
    await give(6, 3);
    await give(24, 1);
    await t.click($('#sizes [data-size="10"]'));
    eq('10 × 10 has 100 squares and 121 dots', [squares().length, $$('#loop circle').length], [100, 121]);
    eq('clues stay where they were', [board()[11], board()[44]], [3, 1]);
    await t.click($('#random'));
    await solve();
    check('a 10 × 10 puzzle solves', bar() === 'is-done' && fits());
    t.fitsPhone();
    await t.click($('#sizes [data-size="7"]'));
    eq('7 × 7 keeps what fits', squares().length, 49);
  });

  await section('Undo and Clear', async () => {
    await t.load(null);
    await give(0, 1);
    await give(1, 2);
    await t.click($('#undo'));
    eq('Undo takes back the last clue', board().slice(0, 2), [1, -1]);
    await t.click($('#clear'));
    check('Clear empties the board', board().every((v) => v === -1));
    await t.click($('#undo'));
    eq('and Undo brings it back', board()[0], 1);
    await t.click($('#sizes [data-size="7"]'));
    await t.click($('#undo'));
    eq('Undo goes back to the old size too', squares().length, 25);
  });

  await section('Saving', async () => {
    await t.load(null);
    await t.click($('#random'));
    const puzzle = board().join();
    await solve();
    await t.load();
    eq('the puzzle is still there after a reload', board().join(), puzzle);
    await settled();
    check('and it\'s solved again', bar() === 'is-done' && fits());
    await t.click($('#undo'));
    check('with its Undo', board().every((v) => v === -1));
    await t.load('{not json');
    check('a broken save starts fresh', squares().length === 25 && board().every((v) => v === -1));
    await t.load({ state: { size: 7, cells: [1, 2, 'x'] }, history: 'nope' });
    check('a save of the wrong shape starts fresh', squares().length === 49 && board().every((v) => v === -1));
    await t.load({ state: { size: 6, cells: [] } });
    eq('an unknown size falls back to 5 × 5', squares().length, 25);
  });

  await section('Quick taps', async () => {
    await t.load(null);
    await t.click($('#random'));
    for (let i = 0; i < 6; i++) await t.click($('#solve'), 0);
    await settled();
    check('Solve tapped again and again: one loop, keeping every rule', bar() === 'is-done' && fits());
    for (let i = 0; i < 5; i++) await t.click($('#random'), 0);
    check('random puzzle tapped again and again: a puzzle, no stale loop', board().some((v) => v >= 0) && lines().length === 0);
  });

  await section('A big screen', async () => {
    await t.wide(1440, async () => {
      const b = $('#board').getBoundingClientRect(), p = $('#pad').getBoundingClientRect();
      check('the board is square', Math.abs(b.width - b.height) < 2, `${b.width} × ${b.height}`);
      check('the pad sits beside the board', p.left > b.right, `${b.right} ${p.left}`);
    });
  });
});
