'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real controls.
   Lines are numbered as the app does: rows 0 to n − 1, then columns n to 2n − 1. */
HLSmoke.run({ key: 'nonogram', note: 'The solver and the puzzle list have their own suite: node tests/solver.test.js.' }, async (t) => {
  const { check, eq, section, until, $, $$ } = t;

  const size = () => $$('.line--row').length;
  const picture = () => $$('.sq').map((s) => (s.classList.contains('is-on') ? 1 : 0));
  const clueOf = (el) => [...el.querySelectorAll('span')].map((s) => Number(s.textContent));
  const rowClues = () => $$('.line--row').map(clueOf);
  const colClues = () => $$('.line--col').map(clueOf);
  const bar = () => $('.hl-status-bar').className.replace('hl-status-bar', '').trim() || 'waiting';
  const settled = () => until(() => bar() !== 'is-busy', { max: 8000 });
  async function solve() {
    await t.click($('#solve'));
    await settled();
  }
  /** Type a clue for the current line, then Enter to the next. */
  async function enter(text) {
    await t.type($('#clue'), text);
    await t.key($('#clue'), 'Enter');
  }
  /** Does the picture on screen keep the clues on screen? Written here from scratch. */
  function fits() {
    const n = size(), p = picture();
    const runs = (line) => line.join('').split('0').filter(Boolean).map((s) => s.length);
    for (let k = 0; k < n; k++) {
      if (runs(p.slice(k * n, k * n + n)).join() !== rowClues()[k].join()) return false;
      if (runs(Array.from({ length: n }, (_, r) => p[r * n + k])).join() !== colClues()[k].join()) return false;
    }
    return true;
  }

  /* ------------------------------------------------------------------ */

  await t.load(null);

  await section('First visit', async () => {
    eq('a 10 × 10 board', [size(), $$('.sq').length], [10, 100]);
    check('10 is the size picked', $('#sizes [data-size="10"]').getAttribute('aria-checked') === 'true');
    eq('editing row 1', $('#line-name').textContent, 'Row 1');
    check('row 1 is marked', $$('.line')[10].classList.contains('is-current') || $('.line--row').classList.contains('is-current'));
    eq('the bar waits', bar(), 'waiting');
    check('Undo and Clear have nothing to do yet', $('#undo').disabled && $('#clear').disabled);
    check('Solve waits for a puzzle too', $('#solve').disabled);
    t.buttons('every clue is a button with a name', $$('.line'));
    t.buttons('and the steps', [$('#prev'), $('#next')]);
    t.fitsPhone();
  });

  await section('Typing clues', async () => {
    await t.click($('#sizes [data-size="5"]'));
    // A plus sign: rows 1 / 1 / 5 / 1 / 1, the same down the columns.
    for (const text of ['1', '1', '5', '1', '1']) await enter(text);
    eq('Enter moves on to the columns', $('#line-name').textContent, 'Column 1');
    for (const text of ['1', '1', '5', '1']) await enter(text);
    await t.type($('#clue'), '1');
    eq('the clues show beside the board', [rowClues(), colClues()], [[[1], [1], [5], [1], [1]], [[1], [1], [5], [1], [1]]]);
    await solve();
    eq('Solve: a plus sign', [bar(), picture().join('')], ['is-done', '0010000100111110010000100']);
    check('keeping every clue, with one answer', fits() && $('#note').hidden);
    await t.click($('#next'));
    eq('the last line steps round to the first', $('#line-name').textContent, 'Row 1');
    await t.click($('#prev'));
    eq('and back', $('#line-name').textContent, 'Column 5');
    await t.click($$('.line--col')[2]);
    eq('a tap on a clue edits it', [$('#line-name').textContent, $('#clue').value], ['Column 3', '5']);
  });

  await section('Ways of typing', async () => {
    await t.click($$('.line--row')[0]);
    await t.type($('#clue'), '1.1');
    eq('dots split numbers', rowClues()[0], [1, 1]);
    await t.type($('#clue'), ' 1, 1 ');
    eq('so do commas and spaces', rowClues()[0], [1, 1]);
    await t.type($('#clue'), '0');
    eq('0 means a blank line', [rowClues()[0], $$('.line--row')[0].getAttribute('aria-label')], [[], 'Row 1: blank']);
  });

  await section('Wrong clues', async () => {
    await t.type($('#clue'), '3 3');
    check('a clue too long for its line turns red', $$('.line--row')[0].classList.contains('is-error') && $('#clue').classList.contains('is-invalid'));
    await solve();
    check('and Solve says which', bar() === 'is-error' && /Row 1/.test($('#note').textContent), $('#note').textContent);
    await t.type($('#clue'), '2');
    await solve();
    check('rows and columns that fill different counts are caught', bar() === 'is-error' && /rows fill 10 squares but the columns fill 9/.test($('#note').textContent), $('#note').textContent);
    await t.type($('#clue'), '1 1');
    await solve();
    eq('clues that add up but can\'t fit have no answer', bar(), 'is-error');
    const steps = [];
    for (let k = 0; k < 3; k++) { await t.click($('#undo')); steps.push(rowClues()[0].join(' ')); }
    eq('Undo takes them back a step at a time', steps, ['2', '3 3', '']);
  });

  await section('More than one answer', async () => {
    await t.load(null);
    await t.click($('#sizes [data-size="5"]'));
    // Two squares on a diagonal: 1 / 1 / blank... either diagonal fits.
    for (const text of ['1', '1', '', '', '', '1', '1']) await enter(text);
    await solve();
    check('one is shown, and the note says there are more', bar() === 'is-done' && fits() && /More than one/.test($('#note').textContent));
  });

  await section('Random puzzles', async () => {
    for (const n of [5, 10, 15, 20]) {
      await t.load(null);
      await t.click($(`#sizes [data-size="${n}"]`));
      await t.click($('#random'));
      check(`${n} × ${n}: a puzzle with its clues`, size() === n && rowClues().every((c) => c.length));
      await solve();
      check(`${n} × ${n}: solved, keeping every clue, with one answer`, bar() === 'is-done' && fits() && $('#note').hidden);
    }
    t.fitsPhone('a 20 × 20 still fits a phone');
    const first = rowClues().join('|');
    await t.click($('#random'));
    check('another tap, another puzzle', rowClues().join('|') !== first);
  });

  await section('Running out of time', async () => {
    await t.load(null);
    await t.click($('#random'));
    // A solver that stops on its time limit, with or without an answer by then.
    const S = t.win.NonogramSolver, real = S.solveAll;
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
    await t.click($$('.line--col')[3]);
    const before = picture().join('');
    await t.load();
    await settled();
    eq('a solved puzzle is solved again after a reload', [bar(), picture().join('')], ['is-done', before]);
    eq('on the same line', $('#line-name').textContent, 'Column 4');
    await t.load('{oops');
    eq('a broken save starts fresh', [size(), rowClues().every((c) => !c.length)], [10, true]);
    await t.load({ state: { size: 5, rows: [[9], [], [], [], []], cols: 'x' }, line: 99 });
    eq('a strange save starts fresh too', [size(), $('#line-name').textContent], [5, 'Row 1']);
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
      const b = $('#board').getBoundingClientRect(), p = $('.edit').getBoundingClientRect();
      check('the controls sit beside the board', p.left > b.right, `${b.right} ${p.left}`);
    });
  });
});
