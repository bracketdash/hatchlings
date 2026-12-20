'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real controls.
   Squares are numbered row by row from the top left. */
HLSmoke.run({ key: 'hashi', note: 'The solver and the puzzle list have their own suite: node tests/solver.test.js.' }, async (t) => {
  const { check, eq, section, until, $, $$ } = t;

  const squares = () => $$('.sq');
  const board = () => squares().map((s) => Number(s.textContent) || 0);
  const bar = () => $('.hl-status-bar').className.replace('hl-status-bar', '').trim() || 'waiting';
  const lines = () => $$('#bridges line').length;
  const key = (n) => $(`#pad [data-n="${n}"]`);
  const settled = () => until(() => bar() !== 'is-busy', { max: 5000 });
  async function place(i, n) {
    await t.click(squares()[i]);
    await t.click(key(n));
  }
  async function solve() {
    await t.click($('#solve'));
    await settled();
  }
  /** The bridges drawn, as { "a-b": count }, read back from the picture. */
  function drawn() {
    const n = Number($('#board').dataset.size), out = {};
    for (const l of $$('#bridges line')) {
      const [x1, y1, x2, y2] = ['x1', 'y1', 'x2', 'y2'].map((a) => Math.floor(Number(l.getAttribute(a))));
      const k = `${y1 * n + x1}-${y2 * n + x2}`;
      out[k] = (out[k] || 0) + 1;
    }
    return out;
  }
  /** Does the picture keep every rule? Each island gets its number, and all are joined. */
  function fits() {
    const cells = board(), got = cells.map(() => 0), links = drawn(), join = new Map();
    for (const [k, c] of Object.entries(links)) {
      const [a, b] = k.split('-').map(Number);
      got[a] += c; got[b] += c;
      join.set(a, [...(join.get(a) || []), b]); join.set(b, [...(join.get(b) || []), a]);
    }
    if (cells.some((v, i) => v !== got[i])) return false;
    const isl = cells.map((v, i) => (v ? i : -1)).filter((i) => i >= 0);
    const seen = new Set([isl[0]]), todo = [isl[0]];
    while (todo.length) for (const j of join.get(todo.pop()) || []) if (!seen.has(j)) { seen.add(j); todo.push(j); }
    return seen.size === isl.length;
  }

  /* ------------------------------------------------------------------ */

  await t.load(null);

  await section('First visit', async () => {
    eq('a 7 × 7 board of water', [squares().length, board().every((v) => v === 0)], [49, true]);
    check('7 × 7 is the size picked', $('#sizes [data-size="7"]').getAttribute('aria-checked') === 'true');
    eq('the bar waits', bar(), 'waiting');
    check('Solve, Undo and Clear wait for islands', $('#solve').disabled && $('#undo').disabled && $('#clear').disabled);
    t.buttons('every square is a button with a name', squares());
    t.buttons('and every key on the pad', $$('#pad button'));
    t.fitsPhone();
  });

  await section('Placing islands', async () => {
    await place(0, 2);
    await place(2, 2);
    eq('two 2s across the top', board().slice(0, 3), [2, 0, 2]);
    check('the island says its number to a screen reader', squares()[0].getAttribute('aria-label').includes('island 2'));
    await solve();
    eq('solving joins them with two bridges', [bar(), drawn()], ['is-done', { '0-2': 2 }]);
    await place(2, 1);
    eq('changing an island takes the answer away', [bar(), lines()], ['waiting', 0]);
    await solve();
    eq('a 2 and a 1 can\'t be joined: the bar turns red', bar(), 'is-error');
    check('screen readers hear why', $('#said').textContent.includes('No answer'));
    check('and it says so under the bar', !$('#note').hidden && $('#note').textContent.includes('No answer'));
    await t.click(key(0));
    eq('erase turns it back to water', board()[2], 0);
    check('an island that sees no other is marked', squares()[0].classList.contains('is-error'));
  });

  await section('More than one answer', async () => {
    await t.click($('#clear'));
    // Four 3s on the corners of a square: doubled across and single down, or the other way.
    for (const i of [0, 2, 14, 16]) await place(i, 3);
    await solve();
    eq('it shows one answer', bar(), 'is-done');
    check('one that keeps every rule', fits());
    check('and says there are others', !$('#note').hidden && $('#note').textContent.includes('more than one answer'), $('#note').textContent);
    await place(14, 2);
    check('changing an island takes the words away', $('#note').hidden);
    await t.click($('#clear'));
  });

  await section('The keyboard', async () => {
    await t.load(null);
    squares()[0].focus();
    await t.key(squares()[0], 'ArrowRight');
    await t.key(null, 'ArrowDown');
    await t.key(null, '3');
    eq('arrows move, a digit places an island', board()[8], 3);
    check('the focus follows', t.doc.activeElement === squares()[8]);
    await t.key(null, '9');
    eq('9 isn\'t an island', board()[8], 3);
    await t.key(null, 'Backspace');
    eq('Backspace takes it away', board()[8], 0);
  });

  await section('Random puzzles', async () => {
    const seen = new Set();
    for (let i = 0; i < 4; i++) {
      await t.click($('#random'));
      check(`puzzle ${i + 1}: islands fill in, no bridges yet`, board().some(Boolean) && lines() === 0 && bar() === 'waiting');
      seen.add(board().join(''));
      await solve();
      check(`puzzle ${i + 1}: solved, keeping every rule`, bar() === 'is-done' && fits(), JSON.stringify(drawn()));
    }
    check('never the same one twice in a row', seen.size >= 3, seen.size);
    await t.click($('#solve'));
    await t.click($('#random'));
    await settled();
    check('a new puzzle while solving: the old answer never shows', lines() === 0 && bar() === 'waiting');
    t.fitsPhone();
  });

  await section('Sizes', async () => {
    await t.load(null);
    await place(8, 4);
    await place(48, 1);
    await t.click($('#sizes [data-size="11"]'));
    eq('11 × 11 has 121 squares', squares().length, 121);
    eq('islands stay where they were', [board()[12], board()[72]], [4, 1]);
    await t.click($('#random'));
    await solve();
    check('an 11 × 11 puzzle solves', bar() === 'is-done' && fits());
    await t.click($('#sizes [data-size="9"]'));
    eq('9 × 9 keeps what fits', squares().length, 81);
    t.fitsPhone();
  });

  await section('Undo and Clear', async () => {
    await t.load(null);
    await place(0, 1);
    await place(1, 1);
    await t.click($('#undo'));
    eq('Undo takes back the last island', board().slice(0, 2), [1, 0]);
    await t.click($('#clear'));
    check('Clear empties the board', board().every((v) => v === 0));
    await t.click($('#undo'));
    eq('and Undo brings it back', board()[0], 1);
    await t.click($('#sizes [data-size="9"]'));
    await t.click($('#undo'));
    eq('Undo goes back to the old size too', squares().length, 49);
  });

  await section('Saving', async () => {
    await t.load(null);
    await t.click($('#random'));
    const puzzle = board().join('');
    await solve();
    await t.load();
    eq('the puzzle is still there after a reload', board().join(''), puzzle);
    await settled();
    check('and it\'s solved again', bar() === 'is-done' && fits());
    await t.click($('#undo'));
    check('with its Undo', board().every((v) => v === 0));
    await t.load('{not json');
    check('a broken save starts fresh', squares().length === 49 && board().every((v) => v === 0));
    await t.load({ state: { size: 9, cells: [1, 2, 'x'] }, history: 'nope' });
    check('a save of the wrong shape starts fresh', squares().length === 81 && board().every((v) => v === 0));
    await t.load({ state: { size: 5, cells: [] } });
    eq('an unknown size falls back to 7 × 7', squares().length, 49);
  });

  await section('Quick taps', async () => {
    await t.load(null);
    await t.click($('#random'));
    for (let i = 0; i < 6; i++) await t.click($('#solve'), 0);
    await settled();
    check('Solve tapped again and again: one answer, keeping every rule', bar() === 'is-done' && fits());
    for (let i = 0; i < 5; i++) await t.click($('#random'), 0);
    check('random puzzle tapped again and again: a puzzle, no stale bridges', board().some(Boolean) && lines() === 0);
  });

  await section('A big screen', async () => {
    await t.wide(1440, async () => {
      const b = $('#board').getBoundingClientRect(), p = $('#pad').getBoundingClientRect();
      check('the board is square', Math.abs(b.width - b.height) < 2, `${b.width} × ${b.height}`);
      check('the pad sits beside the board', p.left > b.right, `${b.right} ${p.left}`);
    });
  });
});
