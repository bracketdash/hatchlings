'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real controls.
   The clues saved in this browser are put back when the run ends. Clue boxes come in
   the order top (left to right), left (top to bottom), right, bottom. */
HLSmoke.run({ key: 'skyscrapers', note: 'The solver and the puzzle list have their own suite: node tests/solver.test.js.' }, async (t) => {
  const { check, eq, section, tick, until, $, $$ } = t;
  let win, doc;
  /** Reload the page: with nothing saved when called bare, or as t.load takes it (undefined keeps the save). */
  async function load(...saved) {
    await t.load(saved.length ? saved[0] : null);
    ({ win, doc } = t);
  }

  const clues = () => $$('.board input');
  const city = () => $$('.city div').map((b) => b.textContent);
  const bar = () => $('.hl-status-bar').className.replace('hl-status-bar', '').trim() || 'waiting';
  // How the shared bar is drawn: its height and color, and a token's color to compare it with.
  const drawn = async () => { await new Promise((r) => setTimeout(r, 300)); const s = getComputedStyle($('.hl-status-bar')); return [s.height, s.backgroundColor]; }; // after its 140ms color fade
  const shade = (token) => { const d = $('.hl-status-bar').ownerDocument, i = d.createElement('i'); i.style.background = `var(${token})`; d.body.append(i); const c = getComputedStyle(i).backgroundColor; i.remove(); return c; };
  const settled = () => until(() => bar() !== 'is-busy', { max: 5000 });
  async function type(i, text) {
    const el = clues()[i];
    el.focus();
    el.value = text;
    el.dispatchEvent(new win.InputEvent('input', { bubbles: true, data: text }));
    await tick(5);
  }
  async function enter(list) {
    for (let i = 0; i < 20; i++) await type(i, list[i] ? String(list[i]) : '');
    await settled();
  }
  const seen = (line) => line.reduce(([n, top], h) => (h > top ? [n + 1, h] : [n, top]), [0, 0])[0];
  /** Does the city shown fit the clues on the page: 1 to 5 once in every row and column, and the right count seen from each side? */
  function fits() {
    const g = city().map(Number), c = clues().map((i) => Number(i.value) || 0);
    const row = (r) => g.slice(r * 5, r * 5 + 5), col = (k) => [0, 1, 2, 3, 4].map((r) => g[r * 5 + k]);
    const lines = [0, 1, 2, 3, 4].flatMap((i) => [row(i), col(i)]);
    if (!lines.every((l) => [...l].sort().join('') === '12345')) return false;
    return [0, 1, 2, 3, 4].every((i) =>
      (!c[i] || seen(col(i)) === c[i]) && (!c[5 + i] || seen(row(i)) === c[5 + i]) &&
      (!c[10 + i] || seen([...row(i)].reverse()) === c[10 + i]) && (!c[15 + i] || seen([...col(i)].reverse()) === c[15 + i]));
  }
  const PUZZLE = [4, 0, 0, 2, 0, 0, 0, 0, 2, 0, 2, 1, 0, 0, 4, 0, 4, 0, 0, 0];

  /* ------------------------------------------------------------------ */

  await load();

  await section('First visit', async () => {
    eq('twenty clue boxes round a 5 × 5 city', [clues().length, city().length], [20, 25]);
    check('the city starts empty', city().every((b) => b === ''));
    check('the first clue box is ready to type in', doc.activeElement === clues()[0]);
    check('clue boxes bring up a number pad', clues().every((i) => i.inputMode === 'numeric'));
    eq('the bar waits', bar(), 'waiting');
    t.fitsPhone();
  });

  await section('Typing clues', async () => {
    await type(0, '7');
    eq('only 1 to 5 can be typed', clues()[0].value, '');
    await type(0, '35');
    eq('a second digit takes the place of the first', clues()[0].value, '5');
    await type(0, '');
    eq('clearing every clue sets the bar back', bar(), 'waiting');
    await enter(PUZZLE);
    eq('as soon as the clues are in, it solves', bar(), 'is-done');
    eq('the shared status bar draws it: a 6px green bar', await drawn(), ['6px', shade('--hl-success')]);
    check('the city fits every clue', fits(), city().join(''));
    check('each building shows its height', $$('.city div').every((b) => b.dataset.height === b.textContent));
  });

  await section('Clues that can\'t work', async () => {
    await type(0, '1');
    await type(15, '1');
    await settled();
    eq('a column seen as 1 from both ends: the bar turns red', bar(), 'is-error');
    check('and the city empties', city().every((b) => b === ''));
    await type(15, '');
    await type(0, '4');
    await settled();
    eq('putting the clues back solves it again', bar(), 'is-done');
    check('and it still fits', fits());
  });

  await section('More than one answer, and Clear', async () => {
    await load();
    check('Clear starts off, with nothing to clear', $('#clear').disabled);
    await type(0, '1');
    await settled();
    eq('one clue fits many cities: it shows one', bar(), 'is-done');
    check('and it fits', fits());
    check('and says there are others', !$('#note').hidden && /more than one answer/.test($('#note').textContent), $('#note').textContent);
    await enter(PUZZLE);
    check('with only one answer, nothing more to say', $('#note').hidden);
    await type(0, '1');
    await type(15, '1');
    await settled();
    check('no answer: it says so in words too', !$('#note').hidden && /No answer/.test($('#note').textContent));
    check('and a screen reader hears it', /No answer/.test($('#said').textContent));
    check('Clear is on once there are clues', !$('#clear').disabled);
    await t.click($('#clear'));
    await settled();
    check('Clear empties every clue box', clues().every((c) => c.value === ''));
    check('and the city', city().every((b) => b === ''));
    eq('and sets the bar back', [bar(), $('#note').hidden, $('#clear').disabled], ['waiting', true, true]);
    t.fitsPhone();
  });

  await section('Random puzzles', async () => {
    await load();
    const puzzles = new Set();
    for (let i = 0; i < 4; i++) {
      await t.click($('#random'));
      check(`puzzle ${i + 1}: clues fill in, the old city goes at once`, clues().some((c) => c.value) && city().every((b) => b === ''));
      await settled();
      check(`puzzle ${i + 1}: solved, and it fits`, bar() === 'is-done' && fits(), city().join(''));
      puzzles.add(clues().map((c) => c.value).join());
    }
    check('never the same one twice in a row', puzzles.size >= 3, puzzles.size);
    await t.click($('#random'));
    await t.click($('#random'));
    await settled();
    check('tapped twice quickly: only the newest answer shows', fits());
    t.fitsPhone();
  });

  await section('Undo', async () => {
    await load();
    check('Undo waits for a change', $('#undo').disabled);
    await enter(PUZZLE);
    const answer = city().join('');
    await type(15, '4');
    await settled();
    eq('a clue that breaks it', bar(), 'is-error');
    await t.click($('#undo'));
    await settled();
    eq('Undo takes it back, and solves again', [clues()[15].value, bar(), city().join('')], ['', 'is-done', answer]);
    await type(0, '7');
    await t.click($('#undo'));
    await settled();
    eq('a digit that can\'t go in empties the box, and Undo brings the clue back', clues()[0].value, '4');
    await t.click($('#random'));
    await settled();
    await t.click($('#undo'));
    await settled();
    eq('Undo takes back a random puzzle', [clues().map((c) => Number(c.value) || 0).join(), city().join('')], [PUZZLE.join(), answer]);
    await t.click($('#clear'));
    await t.click($('#undo'));
    await settled();
    check('and a Clear', clues()[3].value === '2' && bar() === 'is-done');
    t.buttons('Undo is a real button', [$('#undo')]);
  });

  await section('Saving', async () => {
    await load();
    await enter(PUZZLE);
    const answer = city().join('');
    await load(undefined);
    await settled();
    eq('the clues come back after a reload, solved again', [clues().map((c) => Number(c.value) || 0).join(), bar(), city().join('')], [PUZZLE.join(), 'is-done', answer]);
    check('with Undo', !$('#undo').disabled);
    await t.click($('#clear'));
    await load(undefined);
    check('a cleared board stays clear, with its Undo', clues().every((c) => c.value === '') && bar() === 'waiting' && !$('#undo').disabled);
    await load('{oops');
    check('a broken save starts with no clues', clues().every((c) => c.value === '') && bar() === 'waiting' && $('#undo').disabled);
    await load({ state: { clues: [4, 9, 'x'] }, history: 7 });
    check('a strange save starts with no clues too', clues().every((c) => c.value === '') && city().every((b) => b === '') && $('#undo').disabled);
  });

  await section('A big screen', async () => {
    await t.wide(1440, async () => {
      const c = $('.city').getBoundingClientRect();
      check('the city is square', Math.abs(c.width - c.height) < 3, `${c.width} × ${c.height}`);
      const b = $('.board').getBoundingClientRect(), k = $('#clear').getBoundingClientRect();
      check('the hint and Clear sit beside the board', k.left > b.right, `${b.right} ${k.left}`);
    });
  });
});
