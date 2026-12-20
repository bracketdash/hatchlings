'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real controls. */
HLSmoke.run({ key: 'crisscross', note: "The solver and the puzzle list have their own suite: node tests/solver.test.js." }, async (t) => {
  const { check, eq, section, tick, until, $, $$ } = t;
  let win, doc;
  /** Reload the page: with nothing saved, or with `saved` (undefined keeps what's there). */
  async function load(...saved) {
    await t.load(saved.length ? saved[0] : null);
    ({ win, doc } = t);
  }

  const ops = () => $$('.operator > input');
  const totals = () => $$('.solution > input');
  const blanks = () => $$('.blank').map((b) => b.textContent);
  const bar = () => $('.hl-status-bar').className.replace('hl-status-bar', '').trim() || 'waiting';
  // How the shared bar is drawn: its height and color, and a token's color to compare it with.
  const drawn = async () => { await new Promise((r) => setTimeout(r, 300)); const s = getComputedStyle($('.hl-status-bar')); return [s.height, s.backgroundColor]; }; // after its 140ms color fade
  const shade = (token) => { const d = $('.hl-status-bar').ownerDocument, i = d.createElement('i'); i.style.background = `var(${token})`; d.body.append(i); const c = getComputedStyle(i).backgroundColor; i.remove(); return c; };
  const settled = () => until(() => bar() !== 'is-busy', { max: 5000 });
  /** Type into a box, the way any keyboard does. */
  async function type(el, text) {
    el.focus();
    el.value = text;
    el.dispatchEvent(new win.InputEvent('input', { bubbles: true, data: text }));
    await tick(5);
  }
  async function fill(opString, totalList) {
    for (let i = 0; i < 12; i++) await type(ops()[i], opString[i]);
    for (let i = 0; i < 6; i++) await type(totals()[i], String(totalList[i]));
  }
  /** Do the numbers shown fit the clues, worked left to right and top to bottom? */
  function fits() {
    const p = blanks().map(Number), o = ops().map((i) => i.value), s = totals().map((i) => Number(i.value));
    const f = { '+': (a, b) => a + b, '−': (a, b) => a - b, '×': (a, b) => a * b, '÷': (a, b) => a / b };
    const lines = [[p[0], o[0], p[1], o[1], p[2]], [p[3], o[5], p[4], o[6], p[5]], [p[6], o[10], p[7], o[11], p[8]],
      [p[0], o[2], p[3], o[7], p[6]], [p[1], o[3], p[4], o[8], p[7]], [p[2], o[4], p[5], o[9], p[8]]];
    return [...p].sort().join('') === '123456789' && lines.every((l, i) => Math.abs(f[l[3]](f[l[1]](l[0], l[2]), l[4]) - s[i]) < 1e-9);
  }

  /* ------------------------------------------------------------------ */

  await load();

  await section('First visit', async () => {
    eq('nine squares for the numbers, all empty', blanks(), Array(9).fill(''));
    eq('twelve operators and six totals to type', [ops().length, totals().length], [12, 6]);
    check('the first operator is ready to type in', doc.activeElement === ops()[0]);
    eq('the bar waits', bar(), 'waiting');
    t.fitsPhone();
  });

  await section('Typing a puzzle', async () => {
    await fill('+-XX-+/+++++', [7, 5, 18, 14, 32]);
    check('the numbers wait for every clue', blanks().every((b) => b === '') && bar() === 'waiting');
    await type(totals()[5], '9');
    eq('then it works', bar(), 'is-busy');
    await settled();
    eq('and fills in the answer', bar(), 'is-done');
    eq('the shared status bar draws it: a 6px green bar', await drawn(), ['6px', shade('--hl-success')]);
    check('using 1 to 9 once each, fitting every line', fits(), blanks().join(''));
  });

  await section('Operators', async () => {
    const cases = [['*', '×', 'multiply'], ['x', '×', 'multiply'], ['X', '×', 'multiply'], ['×', '×', 'multiply'], ['/', '÷', 'divide'], ['÷', '÷', 'divide'], ['%', '÷', 'divide'], ['-', '−', 'subtract'], ['−', '−', 'subtract'], ['+', '+', 'add']];
    const got = [];
    for (const [typed] of cases) { await type(ops()[0], typed); got.push([ops()[0].value, ops()[0].className]); }
    eq('the boxes show the real signs: × * x X mean times, ÷ / % divide, − - minus', got, cases.map(([, v, c]) => [v, c]));
    check('every box has a name a screen reader can say', [...ops(), ...totals()].every((i) => i.getAttribute('aria-label')));
    eq('named for its problem', [ops()[2].getAttribute('aria-label'), totals()[3].getAttribute('aria-label')], ['Column 1, first sign', 'Column 1 total']);
    await type(ops()[0], 'q');
    check('anything else is left out', ops()[0].value === '' && bar() === 'waiting' && blanks().every((b) => b === ''));
  });

  await section('Totals and wrong clues', async () => {
    await load();
    await type(totals()[0], '999');
    eq('no total can be more than 9 × 8 × 7', totals()[0].value, '504');
    await fill('++++++++++++', [1, 1, 1, 1, 1, 1]);
    await settled();
    eq('clues no numbers fit: the bar turns red', bar(), 'is-error');
    check('and no numbers show', blanks().every((b) => b === ''));
  });

  await section('Random puzzles', async () => {
    const seen = new Set();
    for (let i = 0; i < 4; i++) {
      await t.click($('#random'));
      check(`puzzle ${i + 1}: the clues fill in`, ops().every((o) => o.value) && totals().every((s) => s.value));
      check(`puzzle ${i + 1}: the old answer goes at once`, blanks().every((b) => b === ''));
      await settled();
      check(`puzzle ${i + 1}: solved, and the answer fits`, bar() === 'is-done' && fits(), blanks().join(''));
      seen.add(ops().map((o) => o.value).join('') + totals().map((s) => s.value).join());
    }
    check('never the same one twice in a row', seen.size >= 3, seen.size);
    await t.click($('#random'));
    await t.click($('#random'));
    await settled();
    check('tapped twice quickly: only the newest answer shows', fits());
    t.fitsPhone();
  });

  await section('Saving', async () => {
    await load();
    await fill('+-XX-+/+++++', [7, 5, 18, 14, 32]);
    await load(undefined);
    eq('the clues come back after a reload', [ops().map((o) => o.value).join(''), totals().map((s) => s.value).join()], ['+−××−+÷+++++', '7,5,18,14,32,']);
    eq('with their colors', [ops()[2].className, ops()[6].className], ['multiply', 'divide']);
    check('one total short: no numbers yet', blanks().every((b) => b === '') && bar() === 'waiting');
    await type(totals()[5], '9');
    await settled();
    await load(undefined);
    await settled();
    check('a whole puzzle comes back solved', bar() === 'is-done' && fits(), blanks().join(''));
    await load('{ broken');
    check('a broken save starts fresh', ops().every((o) => o.value === '') && totals().every((s) => s.value === '') && bar() === 'waiting');
    await load({ signs: ['X', '*', 7, '/', '-'], totals: [12, '30', 999, 'abc', 2.5, null] });
    eq('a bad save is cleaned up', [ops().map((o) => o.value || '?').join(''), totals().map((s) => s.value).join()], ['×??÷−???????', '12,30,,,,']);
    await load({ signs: 'nope' });
    check('a save of the wrong shape starts fresh', ops().every((o) => o.value === '') && totals().every((s) => s.value === ''));
  });

  await section('Clear', async () => {
    await load({ signs: [...'+-XX-+/+++++'], totals: [7, 5, 18, 14, 32, 9] });
    await settled();
    const link = $('.legend #clear');
    check('the hint offers to clear the grid', !!link && link.tagName === 'BUTTON' && /random puzzle, or clear the grid\.$/.test(link.parentElement.textContent));
    await t.click(link);
    check('it empties every sign, total and number', ops().every((o) => o.value === '' && o.className === '') && totals().every((s) => s.value === '') && blanks().every((b) => b === '') && bar() === 'waiting');
    check('ready to type', doc.activeElement === ops()[0]);
    await load(undefined);
    check('and stays empty after a reload', ops().every((o) => o.value === '') && totals().every((s) => s.value === ''));
  });

  await section('A big screen', async () => {
    await t.wide(1440, async () => {
      const g = $('.grid').getBoundingClientRect();
      check('the grid sits in the middle', Math.abs((g.left + g.right) / 2 - 720) < 40, `${g.left} ${g.right}`);
    });
  });
});
