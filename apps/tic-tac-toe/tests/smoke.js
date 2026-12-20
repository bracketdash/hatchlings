'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real controls.
   The saved game and the control bar's choices are put back afterwards. */
const KEY = 'tictactoehelper';
HLSmoke.run({ key: [KEY, KEY + '-p1', KEY + '-p2', KEY + '-highlight', KEY + '-ai', KEY + '-effort'], note: 'The rules have their own suite: node tests/tictactoe.test.js.' }, async (t) => {
  const { check, eq, section, tick, until, $, $$ } = t;
  let win, doc;
  /** Load the page, optionally with a saved history ([{ state, player }] or raw text), and wait for its advice. */
  async function load(history) {
    await t.load(history);
    ({ win, doc } = t);
    await settle();
  }
  /** Wait until the scores for the position shown are in (or the game is over, or the board is being edited). */
  const settle = () => until(() => win.TicTacToeApp && (win.TicTacToeApp.scores || win.TicTacToeApp.editing || $('#board').classList.contains('over') || yourTurn()));
  /** No best move to show (Highlight best move is off), and MinnieMax is done with its move? */
  const yourTurn = () => !win.TicTacToeApp.minnie.shouldShowBestMove() && !win.TicTacToeApp.minnie.isAiTurn() && !t.thinking();

  const app = () => win.TicTacToeApp;
  const cells = () => $$('#board .cell');
  const board = () => cells().map((c) => (c.classList.contains('x') ? 'x' : c.classList.contains('o') ? 'o' : '.')).join('');
  const ringed = () => cells().findIndex((c) => c.classList.contains('suggested'));
  const labels = () => cells().map((c) => c.querySelector('.outcome').textContent);
  const status = () => $('#status').textContent;
  const hint = () => $('#hint').textContent;
  const shadow = (sel) => $('.minniemax').shadowRoot.querySelector(sel);
  async function play(...squares) {
    for (const i of squares) { await t.click(cells()[i]); await settle(); }
  }
  /** A saved game: one position, `b` row by row. */
  const saved = (b, player = 1, more = {}) => [{ state: { b, size: Math.sqrt(b.length), misere: false, w: '', ...more }, player }];

  /* ------------------------------------------------------------------ */

  await load(null);

  await section('A new game', async () => {
    eq('an empty 3 × 3 board', [cells().length, board()], [9, '.........']);
    eq('X to move', status(), 'X to move');
    check('a square is ringed', ringed() >= 0 && cells()[ringed()].getAttribute('aria-label').includes(', best move'));
    eq('perfect play from the start is a draw', hint(), 'Best move: the ringed square. With best play from here, it\'s a draw.');
    eq('both rows on Manual to start', await t.players(), ['Manual', 'Manual']);
    check('3 × 3 is picked, "making three in a row loses" is off', $('[data-size="3"]').getAttribute('aria-checked') === 'true' && !$('#misere').checked);
    eq('the turn button offers O', $('#switch-turn').textContent, 'O\'s turn instead');
    check('Clear only shows while editing', $('#clear').hidden);
    t.fitsPhone();
  });

  await section('Playing', async () => {
    await play(4);
    eq('a tap puts an X there', board(), '....x....');
    eq('then it\'s O\'s turn', status(), 'O to move');
    check('a taken square can\'t be tapped', cells()[4].disabled);
    await play(0, 8);
    eq('turns alternate', board(), 'o...x...x');
    eq('with O in a corner against the X diagonal, it\'s still a draw', hint(), 'Best move: the ringed square. With best play from here, it\'s a draw.');
    await t.click(shadow('.undo'));
    await settle();
    eq('Undo takes back the last move', board(), 'o...x....');
    eq('and the turn', status(), 'X to move');
    await t.click(shadow('.reset'));
    await settle();
    eq('New Game clears the board', [board(), status()], ['.........', 'X to move']);
  });

  await section('Winning and losing', async () => {
    await load(saved('xx.oo....'));
    eq('X can win now', [ringed(), hint()], [2, 'X wins with the ringed square.']);
    await load(saved('xx.oo....', 2));
    eq('O to move can win first', [ringed(), hint()], [5, 'O wins with the ringed square.']);
    await load(saved('x...o...x', 2));
    eq('O to move here must hold out', hint(), 'Best move: the ringed square. With best play from here, it\'s a draw.');
    await load(saved('x.x.o.o..', 1));
    await play(1);
    eq('three in a row wins', status(), 'X wins!');
    check('the line is marked', cells().filter((c) => c.classList.contains('won')).length === 3 && cells()[1].classList.contains('won'));
    check('and nothing more can be played', cells().every((c) => c.disabled) && $('#board').classList.contains('over'));
    eq('the hint says what\'s next', hint(), 'Undo a move, edit the board or start a new game.');
    await load(saved('xoxxoooxx', 1));
    eq('a full board with no line is a draw', status(), 'It\'s a draw.');
    await load(saved('xx.oo.o.x', 1));
    eq('X\'s best when O threatens two lines', ringed(), 2);
  });

  await section('Seeing every move', async () => {
    await load(saved('xx.oo....'));
    // Taking 2 wins; blocking at 5 holds a draw; anywhere else O wins.
    eq('each square says how it ends', labels(), ['', '', 'Win', '', '', 'Draw', 'Lose', 'Lose', 'Lose']);
    check('the app has no switch of its own for them', !$('#show-all'));
    await t.highlight(false);
    eq('unticking Highlight best move hides the labels and the ring, and the hint just says so', [labels().join(''), ringed(), hint()], ['', -1, 'Your move.']);
    eq('the choice is saved', localStorage.getItem(KEY + '-highlight'), 'false');
    await load(undefined);
    eq('and kept after a reload', [(await t.highlight()).on, labels().join(''), ringed()], [false, '', -1]);
    await t.highlight(true);
    await settle();
    eq('ticked again: the ring and the labels are back', [ringed(), labels()[2]], [2, 'Win']);
  });

  await section('Keyboard', async () => {
    await load(saved('.x..o.x..'));
    cells()[0].focus();
    await t.key(cells()[0], 'ArrowRight');
    eq('arrows jump over taken squares', cells().indexOf(doc.activeElement), 2);
    await t.key(doc.activeElement, 'ArrowDown');
    eq('down', cells().indexOf(doc.activeElement), 5);
    await t.key(doc.activeElement, 'ArrowLeft');
    eq('left over the middle O', cells().indexOf(doc.activeElement), 3);
    await t.key(doc.activeElement, 'ArrowLeft');
    eq('and nowhere past the edge', cells().indexOf(doc.activeElement), 3);
  });

  await section('Switching turns', async () => {
    await load(saved('xx.oo....'));
    await t.click($('#switch-turn'));
    await settle();
    eq('the other player moves instead', [status(), ringed()], ['O to move', 5]);
    eq('the button flips', $('#switch-turn').textContent, 'X\'s turn instead');
    eq('and it\'s saved', JSON.parse(localStorage.getItem(KEY)).slice(-1)[0].player, 2);
  });

  await section('Editing the board', async () => {
    await load(null);
    await t.click($('#edit'));
    await tick(20);
    check('Edit board turns into Done, and Clear shows', $('#edit').textContent === 'Done' && !$('#clear').hidden);
    eq('the hint says how', hint(), 'Tap a square to change it: blank, X, O. Tap Done when the board matches yours.');
    await t.click(cells()[0]);
    await t.click(cells()[1]);
    await t.click(cells()[1]);
    await t.click(cells()[2]);
    await t.click(cells()[2]);
    await t.click(cells()[2]);
    eq('taps go blank, X, O and back', board(), 'xo.......');
    check('nothing is suggested while editing', ringed() === -1);
    await t.click($('#clear'));
    eq('Clear empties it', board(), '.........');
    await t.click(cells()[0]); await t.click(cells()[3]); await t.click(cells()[3]); await t.click(cells()[4]); await t.click(cells()[4]); await t.click(cells()[1]);
    await t.click($('#edit'));
    await settle();
    eq('Done plays from the edited board', [board(), status()], ['xx.oo....', 'X to move']);
    eq('with advice for it', ringed(), 2);
    await t.click(shadow('.undo'));
    await settle();
    eq('Undo brings back the board before the edit', board(), '.........');
  });

  await section('Other boards and rules', async () => {
    await load(null);
    await t.click($('#misere'));
    $('#misere').dispatchEvent(new win.Event('change', { bubbles: true }));
    await settle();
    check('making three in a row can lose', $('#misere').checked && $('#misere').closest('label').textContent.startsWith('Making three in a row loses'));
    await load(saved('xx.oo.o..', 1, { misere: true }));
    check('in that game X steers clear of its own line', ringed() !== 2, ringed());
    await load(null);
    await t.click($('[data-size="4"]'));
    await settle();
    eq('4 × 4', [cells().length, board()], [16, '................']);
    check('with its own label', $('#misere').closest('label').textContent.startsWith('Making four in a row loses'));
    check('and still a suggestion', ringed() >= 0);
    t.fitsPhone('a 4 × 4 board fits a phone');
    await t.click(shadow('.undo'));
    await settle();
    eq('Undo goes back to 3 × 3', cells().length, 9);
    await t.click(shadow('.reset'));
    await settle();
    eq('and New Game starts a 3 × 3 game', cells().length, 9);
  });

  await section('Playing against MinnieMax', async () => {
    await load(null);
    eq('the control bar has a row for each player', [...shadow('.players').querySelectorAll('.player')].map((row) => [...row.querySelectorAll('button')].map((b) => b.textContent).join()), ['Manual,Low,Mid,High', 'Manual,Low,Mid,High']);
    await t.players('Manual', 'Mid');
    eq('Highlight best move is ticked, and not grayed out: it\'s for you, playing against MinnieMax', await t.highlight(), { on: true, grayed: false });
    check('so on your turn you still get the best move', await t.until(() => /ringed|highlighted|best move/i.test(t.$('#hint').textContent)));
    await t.highlight(false);
    eq('playing it, nothing is ringed, and the hint just says so', [ringed(), hint()], [-1, 'Your move.']);
    await t.click(cells()[0]);
    eq('after your move, MinnieMax says it\'s choosing', hint(), 'MinnieMax is choosing O\'s move…');
    check('the board, Edit board and the turn button wait for it', cells().every((c) => c.disabled) && $('#edit').disabled && $('#switch-turn').disabled);
    check('MinnieMax plays O by itself', await until(() => board().replace(/\./g, '') === 'xo' && yourTurn()), board());
    eq('then it\'s your move again, still with no advice', [status(), hint(), ringed(), $('#edit').disabled], ['X to move', 'Your move.', -1, false]);
    await t.click(shadow('.undo'));
    await settle();
    eq('Undo takes back your move and its reply', [board(), status()], ['.........', 'X to move']);
    await t.players('Mid', 'Manual');
    check('switching sides mid-game: MinnieMax plays X now, and moves', await until(() => board().replace(/\./g, '') === 'x' && yourTurn()), board());
    eq('and it\'s your move as O', [status(), hint()], ['O to move', 'Your move.']);
    await t.click(cells()[board().indexOf('.')]);
    check('it answers every move, so a whole game can be played', await until(() => board().replace(/\./g, '').length === 3 && yourTurn()), board());
    await load(undefined);
    eq('the choices are still there after a reload', await t.players(), ['Mid', 'Manual']);
    await t.highlight(true);
    await t.players('Manual', 'Manual');
    await settle();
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
    check('and the board waits for it', await until(() => $('#edit').disabled && /^MinnieMax is choosing (X|O)'s move…$/.test($('#hint').textContent), { max: 5000 }));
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
    await play(4, 0);
    await load(undefined);
    eq('the game is still there after a reload', board(), 'o...x....');
    await load('{not json');
    eq('a broken save starts fresh', [board(), status()], ['.........', 'X to move']);
    await load([{ state: { b: 'zz', size: 7 }, player: 9 }]);
    check('a nonsense save is cleaned up', cells().length === 9 && status() === 'X to move', board());
  });

  await section('A big screen', async () => {
    await load(null);
    await t.wide(1440, async () => {
      const b = $('#board').getBoundingClientRect();
      check('the board is square', Math.abs(b.width - b.height) < 2);
      check('and in the middle of its pane', b.left > 100);
    });
  });
});
