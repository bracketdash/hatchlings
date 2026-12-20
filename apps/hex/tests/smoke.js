'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real controls.
   The saved game is put back afterwards. */
const KEY = 'hexhelper';
HLSmoke.run({ key: [KEY, KEY + '-p1', KEY + '-p2', KEY + '-highlight'], note: 'The rules have their own suite: node tests/hex.test.js.' }, async (t) => {
  const { check, eq, section, tick, until, $, $$ } = t;
  let win, doc;
  /** Load the page, optionally with a saved history ([{ state, player }] or raw text), and wait for its advice. */
  async function load(history) {
    await t.load(history);
    ({ win, doc } = t);
    await settle();
  }
  /** Wait until the scores for the position shown are in (or the game is over, or the board is being edited). */
  const settle = () => until(() => win.HexApp && (win.HexApp.scores || win.HexApp.editing || $('#board').classList.contains('over') || yourTurn()));
  /** No best move to show (Highlight best move is off), and MinnieMax is done with its move? */
  const yourTurn = () => !win.HexApp.minnie.shouldShowBestMove() && !win.HexApp.minnie.isAiTurn() && !t.thinking();

  const hexes = () => $$('#board .hexcell');
  const board = () => hexes().map((h) => {
    const d = h.querySelector('.hl-dot');
    return d.classList.contains('hl-dot--ghost') ? '.' : d.classList.contains('hl-dot--red') ? 'r' : d.classList.contains('hl-dot--blue') ? 'b' : '.';
  }).join('');
  const stones = () => board().replace(/\./g, '').length;
  const ringed = () => hexes().findIndex((h) => h.querySelector('.hl-dot').classList.contains('is-suggested'));
  const status = () => $('#status').textContent;
  const hint = () => $('#hint').textContent;
  const shadow = (sel) => $('.minniemax').shadowRoot.querySelector(sel);
  async function tap(...is) {
    for (const i of is) { await t.click(hexes()[i]); await settle(); }
  }
  /** A saved game: one position on an n × n board, from its rows, top first. */
  const saved = (rows, player = 1, swap = true) => {
    const b = rows.join('');
    return [{ state: { n: rows.length, b, swap, w: '' }, player }];
  };

  /* ------------------------------------------------------------------ */

  await load(null);

  await section('A new game', async () => {
    eq('a 7 × 7 board, empty', [hexes().length, board()], [49, '.'.repeat(49)]);
    eq('red to move', status(), 'Red to move');
    check('with a red stone beside it', !!$('#status .hl-dot--red'));
    check('a hex is ringed, as a faint red stone', ringed() >= 0 && hexes()[ringed()].querySelector('.hl-dot').classList.contains('hl-dot--red'));
    check('and named as the best move', hexes()[ringed()].getAttribute('aria-label').endsWith('best move'));
    check('the hint says how far it looked', /^Best move, looking \d+ moves ahead: the ringed hex\.$/.test(hint()), hint());
    eq('7 × 7 is chosen, and the swap rule is on', [$('#sizes [aria-checked="true"]').textContent, $('#swap-rule').checked], ['7 × 7', true]);
    check('the board has its colored edges', $$('#board .edge.red').length === 2 && $$('#board .edge.blue').length === 2);
    check('Swap and Clear are hidden', $('#swap').hidden && $('#clear').hidden);
    eq('both rows on Manual to start', await t.players(), ['Manual', 'Manual']);
    t.buttons('every hex is a button', hexes());
    t.fitsPhone();
  });

  await section('Playing', async () => {
    await tap(24);
    eq('a tap places a red stone', board()[24], 'r');
    eq('then it\'s blue\'s turn', status(), 'Blue to move');
    check('the hexes taken can\'t be tapped', hexes()[24].disabled);
    check('blue may swap now', !$('#swap').hidden);
    await tap(10);
    eq('blue plays instead of swapping', [board()[10], status()], ['b', 'Red to move']);
    check('and the chance to swap is gone', $('#swap').hidden);
    await t.click(shadow('.undo'));
    await settle();
    eq('Undo takes back the last move', [stones(), status()], [1, 'Blue to move']);
    await t.click(shadow('.reset'));
    await settle();
    eq('New Game clears the board', [board(), status()], ['.'.repeat(49), 'Red to move']);
  });

  await section('The swap rule', async () => {
    await load(null);
    await tap(3);
    await t.click($('#swap'));
    await settle();
    eq('Swap turns red\'s stone into a blue one at its mirror image', [board().indexOf('b'), stones()], [21, 1]);
    eq('and red moves next', status(), 'Red to move');
    await t.click($('#swap-rule'));
    await settle();
    eq('turning the rule off starts a new game without it', [board(), $('#swap-rule').checked], ['.'.repeat(49), false]);
    await tap(24);
    check('so blue can\'t swap', $('#swap').hidden);
    await t.click(shadow('.undo'));
    await settle();
    await t.click(shadow('.undo'));
    await settle();
    eq('Undo goes back to the game with the rule', [$('#swap-rule').checked, board()[21]], [true, 'b']);
  });

  await section('Sizes', async () => {
    await load(null);
    await t.click($('#sizes [data-size="5"]'));
    await settle();
    eq('5 × 5', hexes().length, 25);
    await t.click($('#sizes [data-size="11"]'));
    await settle();
    eq('11 × 11', hexes().length, 121);
    t.fitsPhone('11 × 11 still fits a phone');
    await t.click(shadow('.reset'));
    await settle();
    eq('New Game keeps the size', hexes().length, 121);
    await t.click($('#sizes [data-size="7"]'));
    await settle();
  });

  await section('Winning and losing', async () => {
    const nearly = ['r....', 'r....', '.....', 'r....', 'r....'];
    await load(saved(nearly, 1, false));
    eq('red can win now', [ringed(), hint()], [10, 'Red wins with the ringed hex.']);
    await load(saved(nearly, 2, false));
    eq('blue must block', ringed(), 10);
    await tap(10);
    check('and blocks', board()[10] === 'b');
    await load(saved(nearly, 1, false));
    await tap(10);
    eq('joining the edges wins', status(), 'Red wins!');
    eq('the chain is marked', hexes().filter((h) => h.querySelector('.hl-dot').classList.contains('is-won')).length, 5);
    check('the rest fade', hexes().filter((h) => h.classList.contains('dim')).length === 20);
    check('and nothing more can be played', hexes().every((h) => h.disabled));
    eq('the hint says what\'s next', hint(), 'Undo a move, edit the board or start a new game.');
  });

  await section('Keyboard', async () => {
    await load(saved(['.....', '.r...', '.....', '.....', '.....'], 2, false));
    const focused = () => hexes().indexOf(doc.activeElement);
    hexes()[5].focus();
    await t.key(hexes()[5], 'ArrowRight');
    eq('right skips the taken hex', focused(), 7);
    await t.key(doc.activeElement, 'ArrowDown');
    eq('down goes to the next row', focused(), 12);
    await t.click(doc.activeElement);
    await settle();
    eq('and a press plays there', board()[12], 'b');
  });

  await section('Switching turns', async () => {
    await load(null);
    await t.click($('#switch-turn'));
    await settle();
    eq('the other player moves instead', status(), 'Blue to move');
    eq('the button flips', $('#switch-turn').textContent, 'Red\'s turn instead');
    eq('and it\'s saved', JSON.parse(localStorage.getItem(KEY)).slice(-1)[0].player, 2);
  });

  await section('Editing the board', async () => {
    await load(null);
    await t.click($('#edit'));
    await tick(20);
    check('Edit board turns into Done, and Clear shows', $('#edit').textContent === 'Done' && !$('#clear').hidden);
    check('Done is the main button while editing', $('#edit').classList.contains('hl-btn--primary'));
    eq('the hint says how', hint(), 'Tap a hex to change it: red, blue, empty. Tap Done when the board matches yours.');
    await t.click(hexes()[0]);
    eq('a tap makes a hex red', board()[0], 'r');
    await t.click(hexes()[0]);
    eq('another makes it blue', board()[0], 'b');
    await t.click(hexes()[0]);
    eq('another empties it', board()[0], '.');
    check('nothing is suggested while editing', ringed() === -1);
    for (const i of [0, 7, 14, 21, 28, 35]) await t.click(hexes()[i]);
    await t.click($('#edit'));
    await settle();
    eq('Done plays from the edited board', [stones(), status()], [6, 'Red to move']);
    eq('red wins by finishing the column', ringed(), 42);
    await t.click($('#edit'));
    await t.click($('#clear'));
    eq('Clear empties it', board(), '.'.repeat(49));
    await t.click($('#edit'));
    await settle();
    await t.click(shadow('.undo'));
    await settle();
    eq('Undo brings back the board before the edit', stones(), 6);
  });

  await section('Playing against MinnieMax', async () => {
    await load(null);
    await t.players('Manual', 'Mid');
    eq('Highlight best move is ticked, and not grayed out', await t.highlight(), { on: true, grayed: false });
    await t.highlight(false);
    eq('playing it, nothing is ringed, and the hint says how to move', [ringed(), hint()], [-1, 'Your move: join the top and bottom edges.']);
    await t.click(hexes()[24]);
    eq('after your move, MinnieMax says it\'s choosing', hint(), 'MinnieMax is choosing Blue\'s move…');
    check('the board, Edit board and the turn button wait for it', hexes().every((h) => h.disabled) && $('#edit').disabled && $('#switch-turn').disabled);
    check('MinnieMax answers by itself', await until(() => board().replace(/\./g, '').length === 2 || (stones() === 1 && board().indexOf('b') >= 0 && yourTurn()), { max: 15000 }), board());
    check('then it\'s your move again, with no advice', await until(() => status() === 'Red to move' && ringed() === -1));
    await load(saved(['r....', 'r....', '.....', 'r....', 'r....'], 1, false));
    await t.players('Manual', 'Manual');
    await t.players('Mid', 'Manual');
    check('MinnieMax takes a win when it has one', await until(() => status() === 'Red wins!', { max: 15000 }), board());
    await t.players('Manual', 'Manual');
    await t.highlight(true);
  });

  await section('Watching MinnieMax play itself', async () => {
    await load(null);
    await t.click($('#sizes [data-size="5"]'));
    await settle();
    await t.players('Low', 'Low');
    eq('Highlight best move is grayed out', await t.highlight(), { on: true, grayed: true });
    check('MinnieMax plays a whole game to a winner', await until(() => /wins!$/.test(status()), { max: 60000 }), board());
    await t.players('Manual', 'Manual');
  });

  await section('Saved games', async () => {
    await load(null);
    await tap(24, 10);
    await load(undefined);
    eq('the game is still there after a reload', [board()[24], board()[10]], ['r', 'b']);
    await load('{not json');
    eq('a broken save starts fresh', [board(), status()], ['.'.repeat(49), 'Red to move']);
    await load([{ state: { n: 6, b: 'zz' }, player: 9 }]);
    eq('a nonsense save is cleaned up', [hexes().length, status()], [49, 'Red to move']);
  });

  await section('A big screen', async () => {
    await load(null);
    await t.wide(1440, async () => {
      const b = $('#board').getBoundingClientRect();
      check('the board keeps its shape', Math.abs(b.width / b.height - 352 / 227.9) < 0.05, [b.width, b.height]);
      check('and sits in the middle of its pane', b.left > 100);
    });
  });
});
