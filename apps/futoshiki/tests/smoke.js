'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real controls.
   Squares are numbered row by row from the top left. */
HLSmoke.run({ key: 'futoshiki', note: 'The solver and the puzzle list have their own suite: node tests/solver.test.js.' }, async (t) => {
  const { check, eq, section, until, $, $$ } = t;

  const squares = () => $$('.sq');
  const across = () => $$('.gap.across');
  const down = () => $$('.gap.down');
  const size = () => Number($('#board').dataset.size);
  const shown = () => squares().map((s) => Number(s.textContent) || 0);
  const bar = () => $('.hl-status-bar').className.replace('hl-status-bar', '').trim() || 'waiting';
  const key = (n) => $(`#pad [data-n="${n}"]`);
  const settled = () => until(() => bar() !== 'is-busy', { max: 5000 });
  async function put(i, n) {
    await t.click(squares()[i]);
    await t.click(n ? key(n) : $('#pad [data-erase]'));
  }
  async function solve() {
    await t.click($('#solve'));
    await settled();
  }
  /** The signs read back from the board: 0 none, 1 smaller first, 2 bigger first. */
  const signs = (els) => els.map((g) => (g.classList.contains('is-set') ? (/smaller$/.test(g.getAttribute('aria-label')) ? 1 : 2) : 0));
  /** Does the board on screen keep every rule? Written here from scratch. */
  function fits() {
    const n = size(), g = shown(), a = signs(across()), d = signs(down());
    if (g.some((v) => !(v >= 1 && v <= n))) return false;
    for (let k = 0; k < n; k++) {
      const row = new Set(), col = new Set();
      for (let j = 0; j < n; j++) { row.add(g[k * n + j]); col.add(g[j * n + k]); }
      if (row.size !== n || col.size !== n) return false;
    }
    for (let r = 0; r < n; r++) for (let c = 0; c < n - 1; c++) {
      const s = a[r * (n - 1) + c], x = g[r * n + c], y = g[r * n + c + 1];
      if ((s === 1 && x >= y) || (s === 2 && x <= y)) return false;
    }
    for (let r = 0; r < n - 1; r++) for (let c = 0; c < n; c++) {
      const s = d[r * n + c], x = g[r * n + c], y = g[(r + 1) * n + c];
      if ((s === 1 && x >= y) || (s === 2 && x <= y)) return false;
    }
    return true;
  }

  /* ------------------------------------------------------------------ */

  await t.load(null);

  await section('First visit', async () => {
    eq('an empty 5 × 5 board', [squares().length, shown().every((v) => v === 0)], [25, true]);
    eq('with 20 gaps for signs each way', [across().length, down().length], [20, 20]);
    check('5 is the size picked', $('#sizes [data-size="5"]').getAttribute('aria-checked') === 'true');
    eq('the pad offers 1 to 5', $$('#pad [data-n]').filter((k) => !k.hidden).map((k) => k.textContent).join(''), '12345');
    eq('the bar waits', bar(), 'waiting');
    check('Solve, Undo and Clear wait for a clue', $('#solve').disabled && $('#undo').disabled && $('#clear').disabled);
    t.buttons('every square is a button with a name', squares());
    t.buttons('and every gap', [...across(), ...down()]);
    t.buttons('and every key on the pad', $$('#pad button'));
    t.fitsPhone();
  });

  await section('Entering a puzzle', async () => {
    await put(0, 3);
    eq('a number goes in the square', shown()[0], 3);
    await t.click(across()[0]);
    check('a tap on a gap gives "smaller"', signs(across())[0] === 1);
    await t.click(across()[0]);
    check('another gives "bigger"', signs(across())[0] === 2);
    await t.click(across()[0]);
    check('and another takes it away', signs(across())[0] === 0);
    await t.click(down()[0]);
    check('gaps between rows work the same', signs(down())[0] === 1 && !!down()[0].querySelector('path'));
    await solve();
    eq('Solve finds an answer', bar(), 'is-done');
    check('that keeps every rule', fits());
    eq('and keeps the given 3', shown()[0], 3);
    check('found numbers look different from given ones', squares()[1].classList.contains('is-found') && !squares()[0].classList.contains('is-found'));
    check('with so few clues it says there are others', !$('#note').hidden);
    await put(0, 0);
    eq('a change clears the answer', [bar(), shown().filter(Boolean).length], ['waiting', 0]);
  });

  await section('No answer', async () => {
    await t.load(null);
    await put(0, 2);
    await put(1, 2);
    check('a repeat in a row turns red', squares()[0].classList.contains('is-error') && squares()[1].classList.contains('is-error'));
    await solve();
    eq('and has no answer', bar(), 'is-error');
    check('it says so under the bar', !$('#note').hidden && $('#note').textContent.includes('No answer'), $('#note').textContent);
    await t.click($('#undo'));
    check('Undo takes it back', !squares()[0].classList.contains('is-error'));
    // 5 can't be smaller than anything.
    await put(0, 5);
    await t.click(across()[0]);
    check('5 < something turns red', squares()[0].classList.contains('is-error'));
  });

  await section('Random puzzles', async () => {
    for (const n of [4, 6, 9]) {
      await t.load(null);
      await t.click($(`#sizes [data-size="${n}"]`));
      await t.click($('#random'));
      check(`${n} × ${n}: a puzzle with some signs`, size() === n && [...signs(across()), ...signs(down())].some(Boolean));
      await solve();
      check(`${n} × ${n}: solved, keeping every rule`, bar() === 'is-done' && fits());
      check(`${n} × ${n}: with only one answer`, $('#note').hidden);
    }
    eq('the pad offers 1 to 9 on a 9 × 9', $$('#pad [data-n]').filter((k) => !k.hidden).length, 9);
    t.fitsPhone('a 9 × 9 still fits a phone');
    const first = [shown().join(), signs(across()).join()].join();
    await t.click($('#random'));
    check('another tap, another puzzle', [shown().join(), signs(across()).join()].join() !== first);
  });

  await section('Changing size', async () => {
    await t.load(null);
    await put(0, 4);
    await put(6, 5);
    await t.click(across()[0]);
    await t.click($('#sizes [data-size="4"]'));
    eq('numbers that fit the smaller board stay', [shown()[0], shown()[5]], [4, 0]);
    check('and so do signs', signs(across())[0] === 1);
    await t.click($('#undo'));
    eq('Undo brings back the 5 × 5', [size(), shown()[6]], [5, 5]);
  });

  await section('The keyboard', async () => {
    await t.load(null);
    squares()[0].focus();
    await t.key(squares()[0], 'ArrowRight');
    await t.key(null, '2');
    eq('arrows move, digits fill in', shown()[1], 2);
    check('the focus follows', t.doc.activeElement === squares()[1]);
    await t.key(null, '<');
    check('< sets the sign to the right', signs(across())[1] === 1);
    await t.key(null, 'v');
    check('v sets the sign below', signs(down())[1] === 2);
    await t.key(null, 'v');
    check('the same key again takes it away', signs(down())[1] === 0);
    await t.key(null, '7');
    eq('a number too big for the board is ignored', shown()[1], 2);
    await t.key(null, 'Backspace');
    eq('Backspace empties the square', shown()[1], 0);
  });

  await section('Saving', async () => {
    await t.load(null);
    await t.click($('#random'));
    await solve();
    const before = shown().join();
    await t.load();
    await settled();
    eq('a solved puzzle is solved again after a reload', [bar(), shown().join()], ['is-done', before]);
    await t.click($('#clear'));
    await t.load();
    check('a cleared board stays clear, with its Undo', shown().every((v) => v === 0) && !$('#undo').disabled);
    await t.load('{oops');
    eq('a broken save starts fresh', [size(), shown().filter(Boolean).length], [5, 0]);
    await t.load({ state: { size: 12, cells: 'x', across: [9], down: null } });
    eq('a strange save starts fresh too', [size(), signs(across()).filter(Boolean).length], [5, 0]);
    await t.load({ state: { size: 4, cells: new Array(16).fill(0), across: [1, 1, 7, 0, 0, 0, 0, 0, 0, 0, 0, 0], down: new Array(12).fill(0) } });
    eq('signs that make no sense are dropped', signs(across()).filter(Boolean).length, 0);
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
