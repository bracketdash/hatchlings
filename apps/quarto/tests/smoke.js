'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real controls.
   The saved game is put back afterwards. Each turn has two steps: one player
   gives a piece from the pool, the other places it on the board. */
const KEY = 'quartohelper';
HLSmoke.run({ key: KEY, note: 'The rules have their own suite: node tests/rules.test.js.' }, async (t) => {
  const { check, eq, section, tick, until, $, $$ } = t;
  let win, doc;
  async function load(history) {
    await t.load(history);
    ({ win, doc } = t);
    await settle();
  }
  const settle = () => until(() => $$('.suggested').length > 0, { max: 15000 });

  // Pieces as the app names them: size (l/b), color (l lime / o orange), fill (s/h), shape (s/c).
  const ALL = [['llhs', 'llsc', 'lohs', 'losc'], ['llss', 'llhc', 'loss', 'lohc'], ['blhs', 'blsc', 'bohs', 'bosc'], ['blss', 'blhc', 'boss', 'bohc']];
  const square = (r, c) => $$('.board .row')[r].children[c];
  const poolPiece = (r, c) => $$('.pool .row')[r].children[c];
  /** What a cell shows, as a piece code, or e. */
  function code(el) {
    const k = el.classList;
    if (k.contains('empty')) return 'e';
    return (k.contains('little') ? 'l' : 'b') + (k.contains('lime') ? 'l' : 'o') + (k.contains('solid') ? 's' : 'h') + (k.contains('square') ? 's' : 'c');
  }
  const board = () => $$('.board .row').map((row) => [...row.children].map(code).join(' '));
  const poolLeft = () => $$('.pool .row > *').filter((el) => !el.classList.contains('empty')).length;
  const step = () => ($('.container').classList.contains('mode-placing') ? 'placing' : 'selecting');
  const shown = () => $$('.hl-lead.step').find((p) => win.getComputedStyle(p).display !== 'none').textContent;
  const suggested = () => $$('.suggested').map((el) => (el.closest('.board') ? 'board' : 'pool'));
  const shadow = (sel) => $('.minniemax').shadowRoot.querySelector(sel);
  const saved = (rows, selectedPiece = null) => [{ state: { board: rows.map((r) => r.split(' ')), selectedPiece }, player: 1 }];
  const E = 'e e e e';
  async function give(r, c) { await t.click(poolPiece(r, c)); await settle(); }
  async function put(r, c) { await t.click(square(r, c)); await settle(); }

  /* ------------------------------------------------------------------ */

  await load(null);

  await section('A new game', async () => {
    eq('an empty board', board(), [E, E, E, E]);
    eq('all 16 pieces in the pool', poolLeft(), 16);
    check('and each is different', new Set($$('.pool .row > *').map(code)).size === 16);
    eq('first, a piece is given', step(), 'selecting');
    eq('the lead line says so', shown(), 'Tap the piece you\'ve been given (or are giving). The ringed piece is the best one to hand over.');
    eq('a piece is ringed to give', suggested(), ['pool']);
    eq('looking 4 steps ahead', shadow('.value').textContent, '4');
    t.fitsPhone();
  });

  await section('Giving and placing', async () => {
    await put(0, 0);
    eq('the board waits until a piece is given', board(), [E, E, E, E]);
    await give(0, 0);
    check('a tapped piece is picked', poolPiece(0, 0).classList.contains('selected'));
    eq('then it\'s placing', [step(), shown()], ['placing', 'Now tap a square to place it. The ringed square is the best spot.']);
    eq('and a square is ringed', suggested(), ['board']);
    await give(3, 3);
    check('tapping another piece changes which one', poolPiece(3, 3).classList.contains('selected') && !poolPiece(0, 0).classList.contains('selected'));
    eq('still placing', step(), 'placing');
    await put(1, 2);
    eq('the piece goes on the board', board(), [E, 'e e bohc e', E, E]);
    check('and leaves the pool', poolPiece(3, 3).classList.contains('empty') && poolLeft() === 15);
    eq('then the next piece is given', [step(), suggested()], ['selecting', ['pool']]);
    await t.click(poolPiece(3, 3));
    eq('a piece on the board can\'t be given again', step(), 'selecting');
    await give(0, 1);
    await put(1, 2);
    eq('a taken square can\'t be used', board()[1], 'e e bohc e');
  });

  await section('Quarto', async () => {
    // Three little pieces in the top row, and a fourth little one to place.
    await load(saved(['llhs llsc lohs e', E, E, E], [0, 3]));
    eq('placing: the winning square is ringed', [step(), $$('.board .suggested').map((el) => [...el.parentNode.children].indexOf(el) + ',' + $$('.board .row').indexOf(el.parentNode))], ['placing', ['3,0']]);
    await t.click(square(0, 3));
    await tick(300);
    eq('four in a row sharing a trait', board()[0], 'llhs llsc lohs losc');
    check('ends the game: nothing is ringed', $$('.suggested').length === 0);
    await t.click(poolPiece(2, 2));
    eq('and no more pieces can be given', step(), 'selecting');
  });

  await section('Undo, New Game and thinking', async () => {
    await load(null);
    await give(0, 0);
    await put(0, 0);
    await t.click(shadow('.undo'));
    await settle();
    eq('Undo takes back the placing', [board()[0], step()], [E, 'placing']);
    await t.click(shadow('.undo'));
    await settle();
    eq('and then the giving', [step(), poolLeft()], ['selecting', 16]);
    await give(0, 0);
    await t.click(shadow('.reset'));
    await settle();
    eq('New Game starts over', [board(), step()], [[E, E, E, E], 'selecting']);
    await t.click(poolPiece(1, 1));
    await t.click(square(2, 2));
    await settle();
    await tick(600);
    eq('quick moves never leave an old suggestion ringed', suggested(), ['pool']);
  });

  await section('Saved games', async () => {
    await load(null);
    await give(2, 1);
    await put(3, 3);
    await load(undefined);
    eq('the game is still there after a reload', board()[3], 'e e e blsc');
    await load('{not json');
    eq('a broken save starts fresh', board(), [E, E, E, E]);
    await load([{ state: { board: [['zz']], selectedPiece: 'x' }, player: 1 }]);
    eq('a save from something else starts fresh too', [board(), step(), suggested()], [[E, E, E, E], 'selecting', ['pool']]);
    await load([{ state: { board: [['llhs', 'llhs', 'e', 'e'], ['e', 'e', 'e', 'e'], ['e', 'e', 'e', 'e'], ['e', 'e', 'e', 'e']], selectedPiece: null }, player: 1 }]);
    eq('or one with a piece twice', board()[0], E);
  });

  await section('Keyboard', async () => {
    await load(null);
    t.buttons('every square is a button with a name', $$('.board .row > *'));
    t.buttons('and every piece in the pool', $$('.pool .row > *'));
    eq('a piece says what it is', poolPiece(3, 3).getAttribute('aria-label'), 'Big orange hollow circle');
    await give(3, 3);
    eq('the piece in hand is pressed', poolPiece(3, 3).getAttribute('aria-pressed'), 'true');
    await put(0, 1);
    eq('placed, it\'s named on its square', square(0, 1).getAttribute('aria-label'), 'Big orange hollow circle, row 1, column 2');
    check('and its empty spot in the pool is skipped', poolPiece(3, 3).disabled && !poolPiece(0, 0).disabled);
  });

  await section('A big screen', async () => {
    await t.wide(1440, async () => {
      const b = $('.board').getBoundingClientRect(), p = $('.pool').getBoundingClientRect();
      check('the board and the pool sit side by side', p.left >= b.right - 1, `${b.right} ${p.left}`);
    });
  });
});
