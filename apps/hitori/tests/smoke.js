'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real controls.
   Squares are numbered row by row from the top left. */
HLSmoke.run({ key: 'hitori', note: 'The solver and the puzzle list have their own suite: node tests/solver.test.js.' }, async (t) => {
  const { check, eq, section, until, $, $$ } = t;

  const squares = () => $$('.sq');
  const size = () => Math.round(Math.sqrt(squares().length));
  const numbers = () => squares().map((s) => Number(s.textContent) || 0);
  const shading = () => squares().map((s) => (s.classList.contains('is-shaded') ? 1 : 0));
  const selected = () => squares().findIndex((s) => s.classList.contains('is-selected'));
  const bar = () => $('.hl-status-bar').className.replace('hl-status-bar', '').trim() || 'waiting';
  const settled = () => until(() => bar() !== 'is-busy', { max: 8000 });
  const pad = (v) => t.click($(v === 'erase' ? '#pad [data-erase]' : `#pad [data-n="${v}"]`));
  async function solve() {
    await t.click($('#solve'));
    await settled();
  }
  /** Does the shading on screen keep the rules? Written here from scratch. */
  function fits() {
    const n = size(), v = numbers(), s = shading();
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      const i = r * n + c;
      if (s[i] && ((r + 1 < n && s[i + n]) || (c + 1 < n && s[i + 1]))) return false;
    }
    for (let k = 0; k < n; k++) {
      const row = [], col = [];
      for (let j = 0; j < n; j++) { if (!s[k * n + j]) row.push(v[k * n + j]); if (!s[j * n + k]) col.push(v[j * n + k]); }
      if (new Set(row).size !== row.length || new Set(col).size !== col.length) return false;
    }
    const open = v.map((_, i) => i).filter((i) => !s[i]), seen = new Set([open[0]]), todo = [open[0]];
    while (todo.length) {
      const i = todo.pop();
      for (const j of [i - n, i + n, i % n ? i - 1 : -1, (i + 1) % n ? i + 1 : -1]) {
        if (j >= 0 && j < n * n && !s[j] && !seen.has(j)) { seen.add(j); todo.push(j); }
      }
    }
    return seen.size === open.length;
  }
  const TWO = '5 2 2 3 4 1 2 3 4 1 4 5 1 2 3 3 3 5 1 2 2 3 4 5 1'.split(' ').map(Number);

  /* ------------------------------------------------------------------ */

  await t.load(null);

  await section('First visit', async () => {
    eq('an empty 8 × 8 board', [size(), numbers().every((v) => !v)], [8, true]);
    check('8 is the size picked', $('#sizes [data-size="8"]').getAttribute('aria-checked') === 'true');
    eq('the pad has 1 to 8 and an eraser', $$('#pad .hl-key').length, 9);
    eq('the first square is picked', selected(), 0);
    eq('the bar waits', bar(), 'waiting');
    check('Undo and Clear have nothing to do yet', $('#undo').disabled && $('#clear').disabled);
    check('Solve waits for a puzzle too', $('#solve').disabled);
    t.buttons('every square is a button with a name', squares());
    t.buttons('and every key', $$('#pad .hl-key'));
    t.fitsPhone();
  });

  await section('Filling in numbers', async () => {
    await t.click($('#sizes [data-size="5"]'));
    eq('a 5 × 5 board, with a pad of 1 to 5', [size(), $$('#pad .hl-key').length], [5, 6]);
    await pad(5);
    eq('a key fills the square, and the next one is picked', [numbers()[0], selected()], [5, 1]);
    for (const v of TWO.slice(1, 10)) await pad(v);
    for (const v of TWO.slice(10)) await t.key(null, String(v));
    eq('typed on the keyboard too', numbers(), TWO);
    await t.click(squares()[7]);
    await pad('erase');
    eq('the eraser empties a square, and stays there', [numbers()[7], selected()], [0, 7]);
    await t.key(null, 'ArrowLeft');
    await t.key(null, 'Backspace');
    eq('arrow keys move, and Backspace empties', [numbers()[6], selected()], [0, 6]);
    await t.key(null, '9');
    eq('a number too big for the board is ignored', numbers()[6], 0);
  });

  await section('Solving', async () => {
    await solve();
    check('empty squares are counted', bar() === 'is-error' && /2 squares are still empty/.test($('#note').textContent), $('#note').textContent);
    await t.click($('#undo'));
    await t.click($('#undo'));
    eq('Undo puts the numbers back', numbers(), TWO);
    await solve();
    check('more than one answer: one is shown, and the note says so', bar() === 'is-done' && fits() && /more than one/.test($('#note').textContent));
    check('it shades some squares', shading().some(Boolean));
    await t.click(squares()[0]);
    await pad(1);
    eq('a change clears the answer', [bar(), shading().some(Boolean)], ['waiting', false]);
  });

  await section('No answer', async () => {
    await t.load({ state: { size: 5, cells: new Array(25).fill(1) } });
    await solve();
    eq('a board of all 1s has none', bar(), 'is-error');
  });

  await section('Two-digit numbers', async () => {
    await t.load(null);
    await t.click($('#sizes [data-size="12"]'));
    eq('the 12 pad has 1 to 12 and an eraser', $$('#pad .hl-key').length, 13);
    await t.key(null, '1');
    await t.key(null, '2');
    eq('1 then 2 makes 12', [numbers()[0], selected()], [12, 1]);
    await t.key(null, '1');
    await t.key(null, '5');
    eq('1 then 5 is a 1 and a 5', numbers().slice(1, 3), [1, 5]);
    await t.key(null, '1');
    await t.key(null, 'Enter');
    eq('Enter after a 1 keeps it and moves on', [numbers()[3], selected()], [1, 4]);
    await pad(10);
    eq('the pad has the two-digit keys', numbers()[4], 10);
  });

  await section('Random puzzles', async () => {
    for (const n of [5, 7, 10, 12]) {
      await t.load(null);
      await t.click($(`#sizes [data-size="${n}"]`));
      await t.click($('#random'));
      check(`${n} × ${n}: a full board`, size() === n && numbers().every((v) => v >= 1 && v <= n));
      await solve();
      check(`${n} × ${n}: solved, keeping the rules, with one answer`, bar() === 'is-done' && fits() && $('#note').hidden);
    }
    t.fitsPhone('a 12 × 12 still fits a phone');
    const first = numbers().join();
    await t.click($('#random'));
    check('another tap, another puzzle', numbers().join() !== first);
  });

  await section('Running out of time', async () => {
    await t.load(null);
    await t.click($('#random'));
    // A solver that stops on its time limit, with or without an answer by then.
    const S = t.win.HitoriSolver, real = S.solveAll;
    try {
      S.solveAll = () => Object.assign([], { gaveUp: true });
      await solve();
      check('out of time with nothing: red, and it says it stopped', bar() === 'is-error' && /taking too long/.test($('#note').textContent), $('#note').textContent);
      S.solveAll = (...args) => Object.assign([real(...args)[0]], { gaveUp: true });
      await solve();
      check('out of time after one answer: shown, without claiming there are more', bar() === 'is-done' && !/more than one/i.test($('#note').textContent) && /ran out of time/.test($('#note').textContent), $('#note').textContent);
    } finally { S.solveAll = real; }
  });

  await section('Saving', async () => {
    await t.load(null);
    await t.click($('#random'));
    await solve();
    const before = shading().join('');
    await t.load();
    await settled();
    eq('a solved puzzle is solved again after a reload', [bar(), shading().join('')], ['is-done', before]);
    await t.load('{oops');
    eq('a broken save starts fresh', [size(), numbers().every((v) => !v)], [8, true]);
    await t.load({ state: { size: 5, cells: new Array(25).fill(9) } });
    eq('numbers too big for the board start fresh too', [size(), numbers().every((v) => !v)], [5, true]);
  });

  await section('Quick taps', async () => {
    await t.load(null);
    await t.click($('#random'));
    for (let i = 0; i < 4; i++) t.click($('#solve'), 0);
    await t.click($('#random'), 0);
    await t.click($('#solve'), 0);
    await settled();
    check('the answer shown is for the puzzle shown', bar() === 'is-done' && fits());
  });

  await section('A big screen', async () => {
    await t.wide(1440, async () => {
      const b = $('#board').getBoundingClientRect(), p = $('#pad').getBoundingClientRect();
      check('the pad sits beside the board', p.left > b.right, `${b.right} ${p.left}`);
    });
  });
});
