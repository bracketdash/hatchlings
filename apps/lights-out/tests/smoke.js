'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real controls.
   Lights are numbered row by row from the top left. */
HLSmoke.run({ key: 'lightsout', note: 'The solver has its own suite: node tests/solver.test.js.' }, async (t) => {
  const { check, eq, section, $, $$ } = t;

  const lights = () => $$('.light');
  const size = () => Math.round(Math.sqrt(lights().length));
  const on = () => lights().map((l) => (l.classList.contains('is-on') ? 1 : 0));
  const marked = () => lights().map((l, i) => (l.classList.contains('is-press') ? i : -1)).filter((i) => i >= 0);
  const bar = () => $('.hl-status-bar').className.replace('hl-status-bar', '').trim() || 'waiting';
  const note = () => ($('#note').hidden ? '' : $('#note').textContent);
  const mode = (m) => t.click($(`#modes [data-mode="${m}"]`));
  const tap = (i) => t.click(lights()[i]);
  async function showPresses(want) {
    if ($('#show').checked !== want) await t.click($('#show'));
  }
  /** Press the marked lights the plain way, written here from scratch, and see that every light goes off. */
  function clears(board, presses) {
    const n = size(), out = board.slice();
    for (const i of presses) {
      const r = Math.floor(i / n), c = i % n;
      for (const [y, x] of [[r, c], [r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]]) {
        if (y >= 0 && x >= 0 && y < n && x < n) out[y * n + x] ^= 1;
      }
    }
    return out.every((v) => !v);
  }

  /* ------------------------------------------------------------------ */

  await t.load(null);

  await section('First visit', async () => {
    eq('a 5 × 5 board, all off', [size(), on().every((v) => !v)], [5, true]);
    check('taps set up the board', $('#modes [data-mode="setup"]').getAttribute('aria-checked') === 'true');
    check('the presses are hidden', !$('#show').checked && !marked().length);
    eq('the bar waits', bar(), 'waiting');
    check('Undo and All off have nothing to do yet', $('#undo').disabled && $('#clear').disabled);
    t.buttons('every light is a button with a name', lights());
    t.fitsPhone();
  });

  await section('Setting up', async () => {
    await tap(12);
    eq('a tap turns one light on', on().map((v, i) => (v ? i : -1)).filter((i) => i >= 0), [12]);
    await tap(12);
    eq('and off again', on().every((v) => !v), true);
    // The plus sign a press in the middle makes: pressing the middle clears it.
    for (const i of [7, 11, 12, 13, 17]) await tap(i);
    check('the light says it is on', /: on$/.test(lights()[7].getAttribute('aria-label')));
  });

  await section('Showing the presses', async () => {
    await showPresses(true);
    eq('a plus sign: press the middle', [bar(), marked()], ['is-done', [12]]);
    eq('the bar says so', note(), 'Press the marked light.');
    check('the light to press says so', /press it$/.test(lights()[12].getAttribute('aria-label')));
    await mode('play');
    await tap(12);
    eq('pressing it in play turns them all off', [on().every((v) => !v), marked(), note()], [true, [], 'Every light is off.']);
    await t.click($('#undo'));
    eq('Undo brings them back', [on().filter(Boolean).length, marked()], [5, [12]]);
  });

  await section('Playing along', async () => {
    await t.load(null);
    await t.click($('#random'));
    check('a random puzzle switches to play', $('#modes [data-mode="play"]').getAttribute('aria-checked') === 'true' && on().some(Boolean));
    await showPresses(true);
    const board = on(), plan = marked();
    check('the marked presses clear it', plan.length > 0 && clears(board, plan), plan.join(' '));
    for (const i of plan) await tap(i);
    eq('press them in turn and every light goes off', [on().every((v) => !v), bar()], [true, 'is-done']);
  });

  await section('Boards that can\'t be cleared', async () => {
    await t.load(null);
    await mode('setup');
    await tap(0);
    await showPresses(true);
    eq('a lone corner light on 5 × 5', [bar(), note()], ['is-error', 'These lights can\'t all be turned off.']);
    await t.click($('#sizes [data-size="3"]'));
    await tap(0);
    eq('but on 3 × 3 it can', bar(), 'is-done');
    check('and the presses clear it', clears(on(), marked()));
  });

  await section('Every size', async () => {
    for (const n of [3, 4, 6, 7, 8, 9]) {
      await t.click($(`#sizes [data-size="${n}"]`));
      await t.click($('#random'));
      check(`${n} × ${n}: a random puzzle, and presses that clear it`, size() === n && on().some(Boolean) && clears(on(), marked()));
    }
    t.fitsPhone('a 9 × 9 still fits a phone');
  });

  await section('Saving', async () => {
    await t.load(null);
    await t.click($('#sizes [data-size="6"]'));
    await t.click($('#random'));
    await showPresses(true);
    const before = [on().join(''), marked().join()];
    await t.load();
    eq('the board, the mode and the marks come back after a reload', [on().join(''), marked().join(), $('#modes [data-mode="play"]').getAttribute('aria-checked')], [...before, 'true']);
    await t.load('{oops');
    eq('a broken save starts fresh', [size(), on().every((v) => !v), $('#show').checked], [5, true, false]);
    await t.load({ state: { size: 4, lights: [2, 2] }, show: 'yes' });
    eq('a strange save starts its size fresh', [size(), on().every((v) => !v), $('#show').checked], [4, true, false]);
  });

  await section('Quick taps', async () => {
    await t.load(null);
    await mode('play');
    await showPresses(true);
    for (let i = 0; i < 6; i++) t.click(lights()[i % 25], 0);
    await t.tick(30);
    check('the marks always fit the board shown', clears(on(), marked()));
    for (let i = 0; i < 6; i++) t.click($('#random'), 0);
    await t.tick(30);
    check('even after quick random puzzles', clears(on(), marked()));
  });

  await section('A big screen', async () => {
    await t.wide(1440, async () => {
      const b = $('#board').getBoundingClientRect(), p = $('#modes').getBoundingClientRect();
      check('the controls sit beside the board', p.left > b.right, `${b.right} ${p.left}`);
    });
  });
});
