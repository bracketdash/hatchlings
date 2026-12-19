'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real controls.
   Squares are numbered row by row from the top left; -1 is covered, -2 a flag. */
HLSmoke.run({ key: 'minesweeper', note: 'The odds have their own suite: node tests/engine.test.js.' }, async (t) => {
  const { check, eq, section, $, $$ } = t;

  const squares = () => $$('.sq');
  const key = (v) => $(`#pad [data-v="${v}"]`);
  const answer = () => $('#answer').textContent;
  const marked = (cls) => squares().map((s, i) => (s.classList.contains(cls) ? i : -1)).filter((i) => i >= 0);
  async function show(i, v) {
    await t.click(squares()[i]);
    await t.click(key(v));
  }
  /** A real game in progress: mines laid from a seed, a few squares opened as the game would. */
  function game(rows, cols, mines, seed, opens) {
    const N = rows * cols;
    let s = seed;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const mine = new Set();
    while (mine.size < mines) mine.add(Math.floor(r() * N));
    const near = (i) => {
      const out = [], rr = Math.floor(i / cols), cc = i % cols;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const y = rr + a, x = cc + b;
        if ((a || b) && y >= 0 && x >= 0 && y < rows && x < cols) out.push(y * cols + x);
      }
      return out;
    };
    const cells = new Array(N).fill(-1);
    const open = (i) => {
      const todo = [i];
      while (todo.length) {
        const j = todo.pop();
        if (cells[j] !== -1 || mine.has(j)) continue;
        cells[j] = near(j).filter((k) => mine.has(k)).length;
        if (!cells[j]) todo.push(...near(j));
      }
    };
    for (let k = 0; k < opens; k++) { let i; do i = Math.floor(r() * N); while (mine.has(i)); open(i); }
    return { cells, mine };
  }

  /* ------------------------------------------------------------------ */

  await t.load(null);

  await section('First visit', async () => {
    eq('a 9 × 9 board, all covered', [squares().length, marked('covered').length], [81, 81]);
    eq('with 10 mines', $('#mines').textContent, '10');
    check('9 × 9 is the size picked', $('[data-level="beginner"]').getAttribute('aria-checked') === 'true');
    check('the first tap goes in a corner', /^Try row (1|9), column (1|9)$/.test(answer()), answer());
    eq('and the corner is ringed', marked('is-suggested').length, 1);
    t.buttons('every square is a button with a name', squares());
    t.buttons('and every key on the pad', $$('#pad button'));
    const row = $('.mines-row').getBoundingClientRect(), num = $('.mines-row .hl-stepper').getBoundingClientRect();
    check('the mines row has room inside its box', num.right <= row.right - 8 && row.height >= 44, `${row.right - num.right} ${row.height}`);
    t.fitsPhone();
  });

  await section('Copying in a board', async () => {
    // A real corner: a 0, then 1, 1 and 2 around it, as a game would show.
    await show(0, 0);
    eq('a 0 makes its neighbors safe', marked('safe').sort((a, b) => a - b), [1, 9, 10]);
    check('the advice says so', answer() === '3 squares are safe', answer());
    await show(1, 1);
    await show(9, 1);
    await show(10, 2);
    eq('then the square they all touch, beyond the corner, is safe', marked('safe'), [20]);
    eq('and the advice names it', answer(), 'Open row 3, column 3');
    await show(10, 8);
    eq('an 8 with only 5 covered squares beside it doesn\'t add up', answer(), 'That doesn\'t add up');
    check('and the panel turns red', $('#advice').classList.contains('trouble'));
    await t.click($('#undo'));
    check('Undo takes it back', answer() !== 'That doesn\'t add up');
  });

  await section('A real game', async () => {
    const { cells, mine } = game(9, 9, 10, 7, 3);
    await t.load({ state: { level: 'beginner', mines: 10, cells } });
    const safe = marked('safe'), sure = marked('sure');
    check('some squares are safe', safe.length > 0, answer());
    check('every green square really is safe', safe.every((i) => !mine.has(i)));
    check('every red square really is a mine', sure.every((i) => mine.has(i)));
    check('the advice counts them', answer() === (safe.length === 1 ? answer() : `${safe.length} squares are safe`), answer());
  });

  await section('Flags and the mine count', async () => {
    await t.load(null);
    await show(0, -2);
    check('a flag shows on the square', !!squares()[0].querySelector('svg'));
    check('and says so to a screen reader', squares()[0].getAttribute('aria-label').includes('flagged'));
    await t.click($('#fewer'));
    eq('the count goes down', $('#mines').textContent, '9');
    await t.click($('#more'));
    await t.click($('#more'));
    eq('and up', $('#mines').textContent, '11');
  });

  await section('The odds', async () => {
    const { cells } = game(9, 9, 10, 21, 2);
    await t.load({ state: { level: 'beginner', mines: 10, cells } });
    check('no odds shown at first', !$('.sq small'));
    await t.click($('#show-odds'));
    const shown = $$('.sq small').map((s) => s.textContent);
    check('with the switch on, covered squares show their odds', shown.length > 0 && shown.every((x) => /^(<1|>99|\d{1,2})$/.test(x)), shown.slice(0, 5).join(' '));
    check('a square\'s name says its chance', squares().some((s) => /% chance of a mine/.test(s.getAttribute('aria-label'))));
    await t.load();
    check('the switch is saved', $('#show-odds').checked && $$('.sq small').length > 0);
  });

  await section('The keyboard', async () => {
    await t.load(null);
    squares()[0].focus();
    await t.key(squares()[0], 'ArrowRight');
    await t.key(null, 'ArrowDown');
    await t.key(null, '3');
    eq('arrows move, a digit opens the square with that number', squares()[10].textContent, '3');
    check('the focus follows', t.doc.activeElement === squares()[10]);
    await t.key(null, 'f');
    check('F flags it', squares()[10].classList.contains('flagged'));
    await t.key(null, 'Backspace');
    check('Backspace covers it again', squares()[10].classList.contains('covered') && !squares()[10].classList.contains('flagged'));
  });

  await section('Bigger boards', async () => {
    await t.load(null);
    await show(0, 1);
    await t.click($('[data-level="intermediate"]'));
    eq('16 × 16, with 40 mines, starts fresh', [squares().length, $('#mines').textContent, marked('covered').length], [256, '40', 256]);
    t.fitsPhone();
    const { cells, mine } = game(16, 30, 99, 3, 4);
    await t.load({ state: { level: 'expert', mines: 99, cells } });
    eq('30 × 16 has 480 squares', squares().length, 480);
    check('its safe squares really are safe', marked('safe').every((i) => !mine.has(i)));
    t.fitsPhone('the 30 × 16 board scrolls in its tray instead of spilling');
    const w = $('#wrap');
    check('the tray scrolls sideways on a phone', w.scrollWidth > w.clientWidth, `${w.scrollWidth} ${w.clientWidth}`);
    await t.click($('#undo'));
  });

  await section('Random boards', async () => {
    await t.load(null);
    await t.click($('#random'));
    const first = squares().map((s) => s.className + s.textContent).join();
    check('a board from a game in progress', marked('open').length > 0 && marked('covered').length > 20);
    check('with something safe to open', marked('safe').length > 0, answer());
    eq('and the usual mines', $('#mines').textContent, '10');
    await t.click($('#random'));
    check('another tap, another board', squares().map((s) => s.className + s.textContent).join() !== first);
    await t.click($('[data-level="expert"]'));
    await t.click($('#random'));
    eq('each size has its own', [squares().length, $('#mines').textContent], [480, '99']);
    await t.click($('#undo'));
    eq('Undo goes back to the empty 30 × 16', marked('covered').length, 480);
  });

  await section('Saving', async () => {
    const { cells } = game(9, 9, 10, 11, 2);
    await t.load({ state: { level: 'beginner', mines: 12, cells } });
    await show(80, -2);
    await t.load();
    eq('the board and count are kept after a reload', [$('#mines').textContent, squares()[80].classList.contains('flagged')], ['12', true]);
    await t.click($('#undo'));
    check('with its Undo', !squares()[80].classList.contains('flagged'));
    await t.load('{not json');
    eq('a broken save starts fresh', [squares().length, marked('covered').length], [81, 81]);
    await t.load({ state: { level: 'giant', mines: -4, cells: [9, 9] }, history: 'x' });
    eq('a strange save starts fresh too', [squares().length, $('#mines').textContent], [81, '10']);
  });

  await section('Quick taps', async () => {
    await t.load(null);
    for (let i = 0; i < 10; i++) await t.click($('#more'), 0);
    for (let i = 0; i < 5; i++) await t.click(key(i % 3), 0);
    eq('the count keeps up', $('#mines').textContent, '20');
    check('and the advice is there', answer().length > 0);
  });

  await section('A big screen', async () => {
    const { cells } = game(16, 30, 99, 3, 4);
    await t.load({ state: { level: 'expert', mines: 99, cells } });
    await t.wide(1440, async () => {
      const w = $('#wrap'), a = $('#advice').getBoundingClientRect(), b = $('#board').getBoundingClientRect();
      const p = $('#pad').getBoundingClientRect();
      check('the 30 × 16 board fits without scrolling', w.scrollWidth <= w.clientWidth + 1, `${w.scrollWidth} ${w.clientWidth}`);
      check('the pad and the advice sit beside it', a.left > b.right && p.left > b.right, `${b.right} ${p.left} ${a.left}`);
      for (const level of ['beginner', 'intermediate', 'expert']) {
        await t.click($(`[data-level="${level}"]`));
        const h = t.doc.defaultView.innerHeight, bottom = $('#wrap').getBoundingClientRect().bottom;
        check(`the ${level} board fits the window's height`, bottom <= h, `${Math.round(bottom)} of ${h}`);
      }
    });
    await t.click($('#undo'));
    await t.click($('#undo'));
  });
});
