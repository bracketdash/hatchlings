'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real controls.
   Squares are numbered row by row from the top left. */
HLSmoke.run({ key: 'kakuro', note: 'The solver and the puzzle list have their own suite: node tests/solver.test.js.' }, async (t) => {
  const { check, eq, section, until, $, $$ } = t;

  const squares = () => $$('.sq');
  const size = () => Number($('#board').dataset.size);
  const whites = () => squares().map((s) => (s.classList.contains('white') ? 1 : 0));
  const digits = () => squares().map((s) => Number(s.querySelector('.digit').textContent) || 0);
  const bar = () => $('.hl-status-bar').className.replace('hl-status-bar', '').trim() || 'waiting';
  const settled = () => until(() => bar() !== 'is-busy', { max: 8000 });
  const mode = async (m) => t.click($(`#modes [data-mode="${m}"]`));
  async function solve() {
    await t.click($('#solve'));
    await settled();
  }
  const type = (input, value) => t.type(input, String(value));
  /** The sums shown on the board: { i: [across, down] } for each black square with one. */
  function shownSums() {
    const out = {};
    squares().forEach((s, i) => {
      const a = Number(s.querySelector('.ac').textContent) || 0, d = Number(s.querySelector('.dn').textContent) || 0;
      if (a || d) out[i] = [a, d];
    });
    return out;
  }
  /** Does the board on screen keep every rule? Written here from scratch. */
  function fits() {
    const n = size(), w = whites(), g = digits(), sums = shownSums();
    if (w.some((v, i) => v && !(g[i] >= 1 && g[i] <= 9))) return false;
    for (let i = 0; i < n * n; i++) {
      if (w[i]) continue;
      for (const [k, step, ok] of [[0, 1, (j) => j % n !== 0], [1, n, () => true]]) {
        const cells = [];
        for (let j = i + step; j < n * n && ok(j) && w[j]; j += step) cells.push(g[j]);
        if (cells.length < 2) continue;
        if (new Set(cells).size !== cells.length) return false;
        const want = (sums[i] || [0, 0])[k];
        if (want && cells.reduce((a, b) => a + b, 0) !== want) return false;
      }
    }
    return true;
  }

  /* ------------------------------------------------------------------ */

  await t.load(null);

  await section('First visit', async () => {
    eq('an 8 × 8 board', squares().length, 64);
    eq('black along the top and left, white inside', whites().filter(Boolean).length, 49);
    check('8 × 8 is the size picked', $('#sizes [data-size="8"]').getAttribute('aria-checked') === 'true');
    check('taps paint squares', $('#modes [data-mode="paint"]').getAttribute('aria-checked') === 'true');
    check('the sum fields wait their turn', $('#sums').hidden);
    eq('the bar waits', bar(), 'waiting');
    check('Undo and Clear have nothing to do yet', $('#undo').disabled && $('#clear').disabled);
    t.buttons('every square is a button with a name', squares());
    t.fitsPhone();
  });

  await section('Painting and sums', async () => {
    // A 6 × 6 with a 2 × 2 white block at rows 1-2, columns 1-2: rows make 3 and 17,
    // columns 9 and 11, so the only answer is 1 2 / 8 9.
    await t.click($('#sizes [data-size="6"]'));
    for (let r = 1; r < 6; r++) for (let c = 1; c < 6; c++) {
      if (!(r <= 2 && c <= 2)) await t.click(squares()[r * 6 + c]);
    }
    eq('painting makes squares black', whites().filter(Boolean).length, 4);
    await mode('sums');
    check('sum mode shows the fields', !$('#sums').hidden);
    await t.click(squares()[6]); // row 1, column 0: heads the across run of row 1
    check('a square heading an across run: Across is on, Down is off', !$('#across').disabled && $('#down').disabled);
    eq('with the sums a run of 2 can have', $('#across').placeholder, '3 to 17');
    await type($('#across'), 3);
    await t.click(squares()[12]); await type($('#across'), 17);
    await t.click(squares()[1]);
    check('a square heading a down run: Down is on', $('#across').disabled && !$('#down').disabled);
    await type($('#down'), 9);
    await t.click(squares()[2]); await type($('#down'), 11);
    eq('the sums show on the board', [shownSums()[6], shownSums()[2]], [[3, 0], [0, 11]]);
    await t.click(squares()[30]);
    check('a black square heading nothing turns both off', $('#across').disabled && $('#down').disabled);
    await solve();
    eq('Solve: 1 2 / 8 9', [bar(), digits().filter(Boolean).join('')], ['is-done', '1289']);
    check('keeping every rule', fits());
    check('and it says nothing more', $('#note').hidden);
  });

  await section('No answer, and too-big sums', async () => {
    await t.click(squares()[12]);
    await type($('#across'), 18);
    check('a sum too big for its run turns red', squares()[12].classList.contains('is-error') && $('#across').classList.contains('is-invalid'));
    await solve();
    eq('and has no answer', bar(), 'is-error');
    await t.click($('#undo'));
    check('Undo takes it back', !squares()[12].classList.contains('is-error'));
    await type($('#across'), 16);
    await solve();
    eq('a sum that fits but can\'t work with the others: no answer', bar(), 'is-error');
  });

  await section('Missing sums', async () => {
    await t.load(null);
    await t.click($('#sizes [data-size="6"]'));
    await t.click($('#solve'));
    await settled();
    eq('a board with no sums still fills in', bar(), 'is-done');
    check('and says so', !$('#note').hidden && /no sum/.test($('#note').textContent), $('#note').textContent);
    check('keeping the rules it has', fits());
  });

  await section('Random puzzles', async () => {
    for (const n of [6, 8, 10, 12]) {
      await t.load(null);
      await t.click($(`#sizes [data-size="${n}"]`));
      await t.click($('#random'));
      check(`${n} × ${n}: a puzzle with its sums`, size() === n && Object.keys(shownSums()).length > 4);
      check(`${n} × ${n}: in sum mode`, $('#modes [data-mode="sums"]').getAttribute('aria-checked') === 'true');
      await solve();
      check(`${n} × ${n}: solved, keeping every rule, with one answer`, bar() === 'is-done' && fits() && $('#note').hidden);
    }
    t.fitsPhone('a 12 × 12 still fits a phone');
    const first = JSON.stringify(shownSums());
    await t.click($('#random'));
    check('another tap, another puzzle', JSON.stringify(shownSums()) !== first);
  });

  await section('Changing size', async () => {
    await t.load(null);
    await t.click(squares()[9]);
    await t.click($('#sizes [data-size="10"]'));
    eq('the black square stays where it was', [size(), whites()[10 + 1]], [10, 0]);
    eq('and new squares start white', whites()[10 * 10 - 1], 1);
    await t.click($('#undo'));
    eq('Undo brings back the 8 × 8', size(), 8);
  });

  await section('Running out of time', async () => {
    await t.load(null);
    await t.click($('#random'));
    // A solver that stops on its time limit, with or without an answer by then.
    const S = t.win.KakuroSolver, real = S.solveAll;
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
    const before = digits().join();
    await t.load();
    await settled();
    eq('a solved puzzle is solved again after a reload', [bar(), digits().join()], ['is-done', before]);
    check('still in sum mode', !$('#sums').hidden);
    await t.load('{oops');
    eq('a broken save starts fresh', [size(), whites().filter(Boolean).length], [8, 49]);
    await t.load({ state: { size: 7, white: 'x' }, mode: 'nope' });
    eq('a strange save starts fresh too', [size(), $('#sums').hidden], [8, true]);
    await t.load({ state: { size: 6, white: new Array(36).fill(1), across: new Array(36).fill(99), down: [1] } });
    eq('sums out of range are dropped', [whites().filter(Boolean).length, Object.keys(shownSums()).length], [36, 0]);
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
      const b = $('#board').getBoundingClientRect(), p = $('#modes').getBoundingClientRect();
      check('the controls sit beside the board', p.left > b.right, `${b.right} ${p.left}`);
    });
  });
});
