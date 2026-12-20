'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real controls.
   The saved game is put back afterwards. */
const KEY = 'connectfourhelper';
HLSmoke.run({ key: [KEY, KEY + '-p1', KEY + '-p2', KEY + '-highlight', KEY + '-ai', KEY + '-effort'], note: 'The rules have their own suite: node tests/connectfour.test.js.' }, async (t) => {
  const { check, eq, section, tick, until, $, $$ } = t;
  let win, doc;
  /** Load the page, optionally with a saved history ([{ state, player }] or raw text), and wait for its advice. */
  async function load(history) {
    await t.load(history);
    ({ win, doc } = t);
    await settle();
  }
  /** Wait until the scores for the position shown are in (or the game is over, or the board is being edited). */
  const settle = () => until(() => win.ConnectFourApp && (win.ConnectFourApp.scores || win.ConnectFourApp.editing || $('#board').classList.contains('over') || yourTurn()));
  /** No best move to show (Highlight best move is off), and MinnieMax is done with its move? */
  const yourTurn = () => !win.ConnectFourApp.minnie.shouldShowBestMove() && !win.ConnectFourApp.minnie.isAiTurn() && !t.thinking();
  const pieces = () => board().replace(/\./g, '').length;

  const spots = () => $$('#board .spot');
  const board = () => spots().map((s) => {
    const d = s.firstChild;
    return d.classList.contains('hl-dot--ghost') ? '.' : d.classList.contains('hl-dot--red') ? 'r' : d.classList.contains('hl-dot--yellow') ? 'y' : '.';
  }).join('');
  /** The bottom rows, top first, as strings. */
  const rows = (n = 2) => { const b = board(); return Array.from({ length: n }, (_, k) => b.slice((6 - n + k) * 7, (7 - n + k) * 7)); };
  const ringed = () => spots().findIndex((s) => s.firstChild.classList.contains('is-suggested'));
  const ringedColumn = () => { const i = ringed(); return i < 0 ? -1 : i % 7; };
  const status = () => $('#status').textContent;
  const hint = () => $('#hint').textContent;
  const shadow = (sel) => $('.minniemax').shadowRoot.querySelector(sel);
  /** Tap the top spot of each column in turn, waiting for the advice after each. */
  async function drop(...cols) {
    for (const c of cols) { await t.click(spots()[c]); await settle(); }
  }
  /** A saved game: one position, given by its rows from the top, settled to the bottom. */
  const saved = (rowsFromTop, player = 1) => [{ state: { b: '.'.repeat(7 * (6 - rowsFromTop.length)) + rowsFromTop.join(''), w: '' }, player }];

  /* ------------------------------------------------------------------ */

  await load(null);

  await section('A new game', async () => {
    eq('an empty 7 × 6 board', [spots().length, board()], [42, '.'.repeat(42)]);
    eq('red to move', status(), 'Red to move');
    check('with a red piece beside it', !!$('#status .hl-dot--red'));
    check('a spot on the bottom row is ringed', ringed() >= 35, ringed());
    check('as a faint red piece', spots()[ringed()].firstChild.classList.contains('hl-dot--ghost') && spots()[ringed()].firstChild.classList.contains('hl-dot--red'));
    check('and named as the best move', spots()[ringed()].getAttribute('aria-label').endsWith('best move'));
    check('the hint says how far it looked', /^Best move, looking \d+ moves ahead: the ringed spot\.$/.test(hint()), hint());
    eq('both rows on Manual to start', await t.players(), ['Manual', 'Manual']);
    eq('the turn button offers yellow', $('#switch-turn').textContent, 'Yellow\'s turn instead');
    check('Clear only shows while editing', $('#clear').hidden);
    t.buttons('every spot is a button', spots());
    t.fitsPhone();
  });

  await section('Playing', async () => {
    await drop(3);
    eq('a tap at the top of a column drops a piece to the bottom', rows(1), ['...r...']);
    eq('then it\'s yellow\'s turn', status(), 'Yellow to move');
    check('with a faint yellow piece as the suggestion', spots()[ringed()].firstChild.classList.contains('hl-dot--yellow'));
    await t.click(spots()[38]);
    await settle();
    eq('a tap on a piece drops onto it', rows(2), ['...y...', '...r...']);
    await t.click(shadow('.undo'));
    await settle();
    eq('Undo takes back the last move', rows(2), ['.......', '...r...']);
    eq('and the turn', status(), 'Yellow to move');
    await t.click(shadow('.reset'));
    await settle();
    eq('New Game clears the board', [board(), status()], ['.'.repeat(42), 'Red to move']);
    await load(saved(['r......', 'y......', 'r......', 'y......', 'r......', 'y......'], 1));
    check('a full column offers no spot', spots().slice(0, 42).filter((s, i) => i % 7 === 0).every((s) => s.getAttribute('aria-disabled') === 'true'));
    await t.click(spots()[0]);
    await tick(50);
    eq('and a tap there does nothing', [rows(1), status()], [['y......'], 'Red to move']);
  });

  await section('Winning and losing', async () => {
    await load(saved(['rrr.yy.']));
    eq('red can win now', [ringedColumn(), hint()], [3, 'Red wins by dropping a piece in the ringed spot.']);
    await load(saved(['rrr.yy.'], 2));
    eq('yellow must block', ringedColumn(), 3);
    check('and sees it\'s lost all the same', /^Best move, looking \d+ moves ahead: the ringed spot\.$/.test(hint()), hint());
    await load(saved(['..rr.y.']));
    check('two ways to win next turn: red can force it', /^Best move: the ringed spot\. Red can force a win in 2 moves\.$/.test(hint()), hint());
    await load(saved(['.rrr.y.'], 2));
    eq('and yellow, facing that, can only hold out', hint(), 'Red can force a win from here. The ringed spot holds out longest.');
    await load(saved(['rrr.yy.']));
    await drop(3);
    eq('four in a row wins', status(), 'Red wins!');
    check('the four is marked', spots().filter((s) => s.firstChild.classList.contains('is-won')).length === 4);
    eq('the rest fade', spots().filter((s) => s.classList.contains('dim')).length, 42 - 4);
    check('and nothing more can be played', spots().every((s) => s.disabled));
    eq('the hint says what\'s next', hint(), 'Undo a move, edit the board or start a new game.');
  });

  await section('Keyboard', async () => {
    await load(saved(['r......', 'y......', 'r......', 'y......', 'r......', 'yr.....'], 1));
    const focused = () => spots().indexOf(doc.activeElement);
    check('only the landing spots take Tab', spots().filter((s) => s.tabIndex === 0).length === 6);
    spots()[29].focus();
    await t.key(spots()[29], 'ArrowLeft');
    eq('left from column 2 skips the full first column, so it stays put', focused(), 29);
    await t.key(doc.activeElement, 'ArrowRight');
    eq('right lands on the next column\'s top piece spot', focused(), 37);
    await t.click(doc.activeElement);
    await settle();
    eq('and a press drops a piece there', rows(1), ['yrr....']);
  });

  await section('Switching turns', async () => {
    await load(saved(['rrr.yy.']));
    await t.click($('#switch-turn'));
    await settle();
    eq('the other player moves instead', [status(), ringedColumn()], ['Yellow to move', 3]);
    eq('the button flips', $('#switch-turn').textContent, 'Red\'s turn instead');
    eq('and it\'s saved', JSON.parse(localStorage.getItem(KEY)).slice(-1)[0].player, 2);
  });

  await section('Editing the board', async () => {
    await load(null);
    await t.click($('#edit'));
    await tick(20);
    check('Edit board turns into Done, and Clear shows', $('#edit').textContent === 'Done' && !$('#clear').hidden);
    check('Done is the main button while editing', $('#edit').classList.contains('hl-btn--primary'));
    eq('the hint says how', hint(), 'Tap a column to add a piece, and tap a piece to change it: red, yellow, gone. Tap Done when the board matches yours.');
    await t.click(spots()[0]);
    eq('a tap high in a column adds a red piece at the bottom', rows(1), ['r......']);
    await t.click(spots()[35]);
    eq('a tap on it makes it yellow', rows(1), ['y......']);
    await t.click(spots()[7]);
    eq('another tap in the column stacks a red one on top', rows(2), ['r......', 'y......']);
    await t.click(spots()[35]);
    eq('taking out the bottom piece drops the one above', rows(2), ['.......', 'r......']);
    check('nothing is suggested while editing', ringed() === -1);
    await t.click($('#clear'));
    eq('Clear empties it', board(), '.'.repeat(42));
    for (const i of [0, 1, 2, 4, 5]) await t.click(spots()[i]);
    await t.click(spots()[39]); await t.click(spots()[40]);
    eq('set up a position', rows(1), ['rrr.yy.']);
    await t.click($('#edit'));
    await settle();
    eq('Done plays from the edited board', [rows(1), status(), ringedColumn()], [['rrr.yy.'], 'Red to move', 3]);
    await t.click(shadow('.undo'));
    await settle();
    eq('Undo brings back the board before the edit', board(), '.'.repeat(42));
  });

  await section('Playing against MinnieMax', async () => {
    await load(null);
    eq('the control bar has a row for each player', [...shadow('.players').querySelectorAll('.player')].map((row) => [...row.querySelectorAll('button')].map((b) => b.textContent).join()), ['Manual,Low,Mid,High', 'Manual,Low,Mid,High']);
    await t.players('Manual', 'Mid');
    eq('Highlight best move is ticked, and not grayed out: it\'s for you, playing against MinnieMax', await t.highlight(), { on: true, grayed: false });
    check('so on your turn you still get the best move', await t.until(() => /ringed|highlighted|best move/i.test(t.$('#hint').textContent)));
    await t.highlight(false);
    eq('playing it, nothing is ringed, and the hint says how to move', [ringed(), hint()], [-1, 'Your move: tap a column to drop a piece in it.']);
    await t.click(spots()[3]);
    eq('after your move, MinnieMax says it\'s choosing', hint(), 'MinnieMax is choosing Yellow\'s move…');
    check('the board, Edit board and the turn button wait for it', spots().every((s) => s.disabled) && $('#edit').disabled && $('#switch-turn').disabled);
    check('MinnieMax drops a yellow piece by itself', await until(() => pieces() === 2 && yourTurn(), { max: 15000 }), rows());
    eq('then it\'s your move again, with no advice', [status(), ringed()], ['Red to move', -1]);
    await t.click(shadow('.undo'));
    await settle();
    eq('Undo takes back your move and its reply', pieces(), 0);
    await t.players('Mid', 'Manual');
    check('the orb lights in the P1 row, not the P2 row', await until(() => t.thinking(1), { max: 2000 }) && !t.thinking(2));
    check('switching sides mid-game: MinnieMax plays red now, and moves', await until(() => pieces() === 1 && yourTurn(), { max: 15000 }), rows());
    await t.players('Manual', 'Mid');
    await load(saved(['r......', 'yyy.r.r']));
    await t.click(spots()[6]);
    check('MinnieMax takes a win when it has one', await until(() => status() === 'Yellow wins!', { max: 15000 }), rows());
    await load(undefined);
    eq('the choices are still there after a reload', await t.players(), ['Manual', 'Mid']);
    await t.highlight(true);
    await t.players('Manual', 'Manual');
    await load(null);
    check('Ticked again, with Manual for both: that brings the advice back', ringed() >= 0 && /ringed/.test(hint()), hint());
  });

  await section('Watching MinnieMax play itself', async () => {
    await load(null);
    await t.highlight(true);
    const bar = (sel) => $('.minniemax').shadowRoot.querySelector(sel);
    /** The saved game: every step so far. */
    const steps = () => JSON.parse(win.localStorage.getItem(KEY) || '[]');
    eq('both rows start on Manual', await t.players(), ['Manual', 'Manual']);
    const chosen = performance.now(); // just before the click: a long pass can hold up this test's own timers
    await t.players('Low', 'Low');
    eq('Highlight best move is grayed out: there\'s no one on Manual to show it to', await t.highlight(), { on: true, grayed: true });
    check('Undo Move waits: it would only play the same move again', bar('.undo').disabled);
    check('and the board waits for it', await until(() => $$('#board .spot').every((s) => s.disabled) && $('#edit').disabled, { max: 5000 }));
    const moved = () => steps().length - 1;
    check('MinnieMax makes the first move by itself', await until(() => moved() >= 1, { max: 15000 }), moved());
    check('and keeps playing, for both sides', await until(() => moved() >= 2 && new Set(steps().slice(0, -1).map((s) => s.player)).size === 2, { max: 20000 }), steps().map((s) => s.player));
    check('taking at least a third of a second over each move (two moves here)', performance.now() - chosen >= 600, Math.round(performance.now() - chosen));
    await load(undefined);
    eq('Low and Low are still chosen after a reload', await t.players(), ['Low', 'Low']);
    await t.players('Manual', 'Manual');
    check('Manual for both: MinnieMax stops playing, and Undo Move is back', !bar('.undo').disabled === steps().length > 1);
  });

  await section('Saved games', async () => {
    await load(null);
    await drop(3, 3);
    await load(undefined);
    eq('the game is still there after a reload', rows(2), ['...y...', '...r...']);
    await load('{not json');
    eq('a broken save starts fresh', [board(), status()], ['.'.repeat(42), 'Red to move']);
    await load([{ state: { b: 'zz' }, player: 9 }]);
    eq('a nonsense save is cleaned up', [board(), status()], ['.'.repeat(42), 'Red to move']);
  });

  await section('A big screen', async () => {
    await load(null);
    await t.wide(1440, async () => {
      const b = $('#board').getBoundingClientRect();
      check('the board keeps its shape', Math.abs(b.width / b.height - 7 / 6) < 0.05, [b.width, b.height]);
      check('and sits in the middle of its pane', b.left > 100);
    });
  });
});
