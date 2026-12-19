'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real controls. */
HLSmoke.run({ key: 'katamino', note: 'The solver has its own suite: node tests/solver.test.js.' }, async (t) => {
  const { check, eq, section, until, $, $$ } = t;

  const piece = (L) => $(`.piece[data-piece="${L}"]`);
  const picked = () => $$('.piece[aria-pressed="true"]').map((b) => b.dataset.piece).join('');
  const squares = () => $$('#board .sq');
  const layout = () => squares().map((s) => (s.className.match(/p-([A-Z])/) || [])[1] || '');
  const bar = () => $('.hl-status-bar').className.replace('hl-status-bar', '').trim() || 'waiting';
  const which = () => $('#which').textContent;
  const settled = () => until(() => bar() !== 'is-busy' && !which().includes('…'), { max: 8000 });
  async function pick(letters) { for (const L of letters) await t.click(piece(L)); }
  async function solve() {
    await t.click($('#solve'));
    await settled();
  }
  /** Does the board shown fill 5 × N with the picked pieces, each the right shape? */
  function fits() {
    const set = picked(), cols = set.length, lay = layout();
    if (lay.length !== 5 * cols || lay.some((x) => !set.includes(x))) return false;
    const S = t.win.KataminoSolver;
    return S.check([...set], lay);
  }

  /* ------------------------------------------------------------------ */

  await t.load(null);

  await section('First visit', async () => {
    eq('twelve pieces to pick from, none picked', [$$('.piece').length, picked()], [12, '']);
    t.buttons('each piece is a button with a name', $$('.piece'));
    check('Solve, Undo and Clear wait', $('#solve').disabled && $('#undo').disabled && $('#clear').disabled);
    check('the answers bar is hidden', $('#answers').hidden);
    t.fitsPhone();
  });

  await section('Picking pieces', async () => {
    await pick('LPV');
    eq('three picked', picked(), 'LPV');
    eq('the board is 5 × 3', [squares().length, $('#count').textContent], [15, '3 pieces: a 5 × 3 board']);
    const b = $('#board').getBoundingClientRect();
    check('a narrow board isn\'t too tall', b.height < 300, b.height);
    await t.click(piece('P'));
    eq('tap again to put one back', picked(), 'LV');
    await t.click(piece('P'));
  });

  await section('Solving', async () => {
    await solve();
    eq('the bar turns green', bar(), 'is-done');
    check('the board fills with the three pieces, each the right shape', fits(), layout().join(''));
    eq('each piece is labeled once', $$('#board .sq').filter((s) => s.textContent).map((s) => s.textContent).sort().join(''), 'LPV');
    check('the answers bar shows', !$('#answers').hidden && /^1 of \d+$/.test(which()), which());
    await t.click(piece('X'));
    eq('picking another piece takes the answer away', [bar(), layout().join(''), $('#answers').hidden], ['waiting', '', true]);
    await solve();
    eq('L, P, V and X can\'t fill a 5 × 4: the bar turns red', bar(), 'is-error');
    check('screen readers hear why', $('#said').textContent.includes('can\'t fill'));
  });

  await section('Other answers', async () => {
    await t.click($('#clear'));
    await pick('FILNPTUV');
    await solve();
    const total = Number(which().split(' of ')[1]);
    check('eight pieces have several answers', total > 5, which());
    const first = layout().join('');
    check('◀ waits on the first', $('#prev').disabled);
    await t.click($('#next'));
    eq('▶ shows the second', which(), `2 of ${total}`);
    check('a different layout, still keeping every rule', layout().join('') !== first && fits());
    await t.click($('#prev'));
    eq('◀ goes back to the first', layout().join(''), first);
    for (let i = 0; i < total + 3; i++) await t.click($('#next'), 0);
    eq('▶ stops at the last', which(), `${total} of ${total}`);
    check('the last fits too', fits());
  });

  await section('All twelve', async () => {
    await t.click($('#clear'));
    await pick('FILNPTUVWXYZ');
    await solve();
    check('a 5 × 12 solves', bar() === 'is-done' && fits());
    eq('with more answers than it counts', which(), '1 of 50+');
    t.fitsPhone();
  });

  await section('Random sets', async () => {
    await t.load(null);
    await t.click($('#random'));
    eq('with nothing picked: five pieces', picked().length, 5);
    const sets = new Set();
    for (let i = 0; i < 4; i++) {
      await t.click($('#random'));
      sets.add(picked());
      await solve();
      check(`set ${i + 1} (${picked()}) fills its board`, bar() === 'is-done' && fits());
    }
    check('a new set each time', sets.size >= 3, [...sets].join(' '));
    await t.load(null);
    eq('the size starts at 5', $('#size').textContent, '5');
    await t.click($('#fewer'));
    await t.click($('#fewer'));
    eq('− deals smaller sets, down to 3', [picked().length, $('#size').textContent, $('#fewer').disabled], [3, '3', true]);
    await solve();
    check(`the 3-piece set (${picked()}) fills its board`, bar() === 'is-done' && fits());
    for (let n = 4; n <= 12; n++) {
      await t.click($('#more'));
      if (picked().length !== n) break;
    }
    eq('+ deals bigger sets, up to all 12', [picked().length, $('#more').disabled], [12, true]);
    await t.click($('#fewer'));
    await solve();
    check(`an 11-piece set (${picked()}) fills its board`, picked().length === 11 && bar() === 'is-done' && fits());
    t.fitsPhone();
  });

  await section('Undo and Clear', async () => {
    await t.load(null);
    await pick('LP');
    await t.click($('#undo'));
    eq('Undo puts back the last piece', picked(), 'L');
    await t.click($('#clear'));
    eq('Clear picks none', picked(), '');
    await t.click($('#undo'));
    eq('Undo brings them back', picked(), 'L');
  });

  await section('Saving', async () => {
    await t.load(null);
    await pick('LTY');
    await solve();
    await t.load();
    eq('the pieces are still picked after a reload', picked(), 'LTY');
    await settled();
    check('and it\'s solved again', bar() === 'is-done' && fits());
    await t.click($('#undo'));
    eq('with its Undo', picked(), 'LT');
    await t.load('{not json');
    eq('a broken save starts fresh', picked(), '');
    await t.load({ state: { pieces: 'QQLLX9' }, history: 7 });
    eq('a strange save keeps only real pieces, once each', picked(), 'LX');
  });

  await section('Quick taps', async () => {
    await t.load(null);
    await pick('FILNPTUVWXY');
    for (let i = 0; i < 5; i++) await t.click($('#solve'), 0);
    await settled();
    check('Solve tapped again and again: one answer, keeping every rule', bar() === 'is-done' && fits());
    await t.click($('#solve'), 0);
    await t.click(piece('Y'), 0);
    await new Promise((r) => setTimeout(r, 1500));
    check('a piece changed while solving: no stale answer', layout().join('') === '' && bar() === 'waiting');
  });

  await section('A big screen', async () => {
    await t.wide(1440, async () => {
      const b = $('#board').getBoundingClientRect(), p = $('#picker').getBoundingClientRect();
      check('the pieces sit beside the board', p.left > b.right, `${b.right} ${p.left}`);
    });
  });
});
