'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real controls.
   The saved game is put back afterwards. */
const KEY = 'pentagohelper';
HLSmoke.run({ key: [KEY, KEY + '-p1', KEY + '-p2', KEY + '-highlight', KEY + '-ai', KEY + '-effort'], note: 'The rules have their own suite: node tests/pentago.test.js.' }, async (t) => {
  const { check, eq, section, tick, until, $, $$ } = t;
  let win, doc;
  async function load(history) {
    await t.load(history);
    ({ win, doc } = t);
    await settle();
  }
  /** Wait until the scores for the position shown are in (or the game is over, or the board is being edited). */
  const settle = () => until(() => win.PentagoApp && (win.PentagoApp.scores || win.PentagoApp.editing || $('#board').classList.contains('over') || yourTurn()));
  /** No best move to show (Highlight best move is off), and MinnieMax is done with its move? */
  const yourTurn = () => !win.PentagoApp.minnie.shouldShowBestMove() && !win.PentagoApp.minnie.isAiTurn() && !t.thinking();
  const count = (c) => board().split(c).length - 1;

  /** The squares in board order, row by row. */
  const squares = () => $$('#board .square').sort((a, b) => a.dataset.i - b.dataset.i);
  const marble = (i) => {
    const dot = squares()[i].firstChild;
    return dot.classList.contains('empty') || dot.classList.contains('hl-dot--ghost') ? '.' : dot.classList.contains('hl-dot--light') ? 'w' : 'b';
  };
  const board = () => squares().map((_, i) => marble(i)).join('');
  const twist = (q, d) => $(`.twist[data-q="${q}"][data-d="${d}"]`);
  const twists = () => $$('.twist');
  const ghostAt = () => squares().findIndex((s) => s.querySelector('.hl-dot--ghost.is-suggested'));
  const ringedTwist = () => twists().find((el) => el.classList.contains('is-suggested'));
  const status = () => $('#status').textContent;
  const hint = () => $('#hint').textContent;
  const shadow = (sel) => $('.minniemax').shadowRoot.querySelector(sel);
  async function move(i, q, d) {
    await t.click(squares()[i]);
    if (q >= 0) await t.click(twist(q, d));
    await settle();
  }
  /** A saved game: one position from six rows. */
  const saved = (rows, player = 1) => [{ state: { b: rows.join(''), w: '' }, player }];
  const EMPTY = '......';

  /* ------------------------------------------------------------------ */

  await load(null);

  await section('A new game', async () => {
    eq('an empty 6 × 6 board in four blocks', [board(), $$('#board .block').length], ['.'.repeat(36), 4]);
    eq('black to move', status(), 'Black to move');
    check('a square is suggested', ghostAt() >= 0 && squares()[ghostAt()].getAttribute('aria-label').endsWith('best move'));
    check('and a twist', !!ringedTwist() && $$('.block.suggested').length === 1);
    check('the hint says how far it looked, and which twist', /^Best move, looking \d+ moves ahead: the ringed square, then twist the (top|bottom) (left|right) block (counter)?clockwise\.$/.test(hint()), hint());
    eq('both rows on Manual to start', await t.players(), ['Manual', 'Manual']);
    check('the twists wait for a marble', twists().every((el) => el.disabled));
    eq('the turn button offers white', $('#switch-turn').textContent, 'White\'s turn instead');
    t.buttons('every square and twist is a button', [...squares(), ...twists()]);
    t.fitsPhone();
  });

  await section('A move: a marble, then a twist', async () => {
    await t.click(squares()[0]);
    eq('a tap puts a marble down', [marble(0), win.PentagoApp.pending], ['b', 0]);
    check('the twists wake up', twists().every((el) => !el.disabled));
    check('and the hint asks for one', hint().startsWith('Now twist a block.') || hint().startsWith('Now twist the'), hint());
    check('the best twist for that marble is ringed', !!ringedTwist());
    await t.click(squares()[0]);
    await t.click(squares()[7]);
    check('and for a marble in the middle of a block, where every twist makes the same board', !!ringedTwist() && /\(ringed\)/.test(hint()), hint());
    await t.click(squares()[7]);
    await t.click(squares()[0]);
    await t.highlight(false);
    eq('unticking Highlight best move keeps the marble waiting for its twist', [marble(0), win.PentagoApp.pending, ringedTwist()], ['b', 0, undefined]);
    await t.highlight(true);
    await settle();
    check('and ticking it again rings the best twist for it', marble(0) === 'b' && !!ringedTwist());
    await t.click(squares()[0]);
    eq('tapping it again takes it back', [marble(0), win.PentagoApp.pending], ['.', -1]);
    await move(0, 0, 1);
    eq('the twist turns the block, marble and all', [marble(0), marble(2)], ['.', 'b']);
    eq('then it\'s white\'s turn', status(), 'White to move');
    await move(35, 3, -1);
    eq('white\'s marble turns counterclockwise', [marble(35), marble(23)], ['.', 'w']);
    await t.click(shadow('.undo'));
    await settle();
    eq('Undo takes back the whole move', [board().replace(/\./g, ''), status()], ['b', 'White to move']);
    await t.click(squares()[10]);
    await t.click(shadow('.undo'));
    await settle();
    eq('and a marble waiting for its twist comes back off', [win.PentagoApp.pending, board().replace(/\./g, '')], [-1, '']);
    await t.click(shadow('.reset'));
    await settle();
    eq('New Game clears the board', board(), '.'.repeat(36));
  });

  await section('Winning, losing and draws', async () => {
    await load(saved(['bbbb..', 'www...', EMPTY, EMPTY, EMPTY, 'ww....']));
    eq('a marble that makes five wins at once', [ghostAt(), hint()], [4, 'Black wins by putting a marble on the ringed square.']);
    check('with no twist to make', !ringedTwist());
    await move(4, -1);
    eq('five in a row wins', status(), 'Black wins!');
    check('the five are marked, the rest fade', squares().filter((s) => s.querySelector('.is-won')).length === 5 && squares().filter((s) => s.classList.contains('dim')).length === 31);
    check('and nothing more can be played', squares().every((s) => s.disabled) && twists().every((el) => el.disabled));
    eq('the hint says what\'s next', hint(), 'Undo a move, edit the board or start a new game.');
    // White has three across the top; turning the top right block counterclockwise brings two more alongside.
    await load(saved(['www..w', '.....w', 'b.....', 'b.....', 'b.....', EMPTY]));
    check('black is not told to make that twist', !(ringedTwist() === twist(1, -1)));
    await t.click(squares()[30]);
    await t.click(twist(1, -1));
    await settle();
    eq('a twist that makes five for the other player hands them the win', status(), 'White wins!');
    await load(saved(['bbwwb.', 'wwbbww', 'bbwwbb', 'wwbbww', 'bbwwbb', 'wwbbww'], 2));
    await move(5, 0, 1);
    eq('a full board with no five is a draw', status(), 'It\'s a draw.');
  });

  await section('Keyboard', async () => {
    await load(null);
    squares()[0].focus();
    await t.key(squares()[0], 'ArrowRight');
    eq('arrows move across the board, from block to block', squares().indexOf(doc.activeElement), 1);
    for (let k = 0; k < 2; k++) await t.key(doc.activeElement, 'ArrowRight');
    eq('into the next block', squares().indexOf(doc.activeElement), 3);
    await t.key(doc.activeElement, 'ArrowDown');
    eq('and down', squares().indexOf(doc.activeElement), 9);
  });

  await section('Switching turns', async () => {
    await load(saved(['bbbb..', 'www...', EMPTY, EMPTY, EMPTY, 'ww....']));
    await t.click($('#switch-turn'));
    await settle();
    eq('the other player moves instead', status(), 'White to move');
    check('and is told to block', ghostAt() === 4 || /block/.test(hint()), [ghostAt(), hint()]);
    eq('and it\'s saved', JSON.parse(localStorage.getItem(KEY)).slice(-1)[0].player, 2);
  });

  await section('Editing the board', async () => {
    await load(null);
    await t.click($('#edit'));
    await tick(20);
    check('Edit board turns into Done, and Clear shows', $('#edit').textContent === 'Done' && !$('#clear').hidden);
    check('the twists rest', twists().every((el) => el.disabled));
    for (const i of [0, 1, 2, 3]) await t.click(squares()[i]);
    await t.click(squares()[6]); await t.click(squares()[6]);
    eq('a tap goes empty, black, white', [marble(0), marble(6)], ['b', 'w']);
    check('nothing is suggested while editing', ghostAt() === -1 && !ringedTwist());
    await t.click($('#clear'));
    eq('Clear empties it', board(), '.'.repeat(36));
    for (const i of [0, 1, 2, 3]) await t.click(squares()[i]);
    await t.click($('#edit'));
    await settle();
    eq('Done plays from the edited board', [board().slice(0, 6), status(), ghostAt()], ['bbbb..', 'Black to move', 4]);
    await t.click(shadow('.undo'));
    await settle();
    eq('Undo brings back the board before the edit', board(), '.'.repeat(36));
  });

  await section('Quick taps', async () => {
    await load(null);
    for (const i of [7, 7, 7, 8]) squares()[i].click();
    await tick(20);
    eq('taps on squares only move the waiting marble', [board().replace(/\./g, ''), win.PentagoApp.pending], ['b', 8]);
    twist(0, 1).click(); twist(0, 1).click(); twist(2, 1).click();
    await settle();
    eq('a burst of twists plays one move', [board().replace(/\./g, ''), status()], ['b', 'White to move']);
  });

  await section('Playing against MinnieMax', async () => {
    await load(null);
    eq('the control bar has a row for each player', [...shadow('.players').querySelectorAll('.player')].map((row) => [...row.querySelectorAll('button')].map((b) => b.textContent).join()), ['Manual,Low,Mid,High', 'Manual,Low,Mid,High']);
    await t.players('Manual', 'Mid');
    eq('Highlight best move is ticked, and not grayed out: it\'s for you, playing against MinnieMax', await t.highlight(), { on: true, grayed: false });
    check('so on your turn you still get the best move', await t.until(() => /ringed|highlighted|best move/i.test(t.$('#hint').textContent)));
    await t.highlight(false);
    eq('playing it, nothing is ringed, and the hint says how to move', [ghostAt(), !!ringedTwist(), hint()], [-1, false, 'Your move: tap a square for your marble.']);
    await t.click(squares()[7]);
    eq('a marble down: the hint asks for a twist, with none ringed', [hint(), !!ringedTwist()], ['Now twist a block with one of the arrows. Tap the marble again to take it back.', false]);
    await t.click(twist(0, 1));
    eq('after your move, MinnieMax says it\'s choosing', hint(), 'MinnieMax is choosing White\'s move…');
    check('the board, the twists, Edit board and the turn button wait for it', squares().every((s) => s.disabled) && twists().every((el) => el.disabled) && $('#edit').disabled && $('#switch-turn').disabled);
    check('MinnieMax places a white marble and twists, by itself', await until(() => count('w') === 1 && yourTurn(), { max: 15000 }), board());
    eq('then it\'s your move again, with no advice', [status(), ghostAt()], ['Black to move', -1]);
    await t.click(shadow('.undo'));
    await settle();
    eq('Undo takes back your move and its reply', board(), '.'.repeat(36));
    await t.players('Mid', 'Manual');
    check('the orb lights in the P1 row, not the P2 row', await until(() => t.thinking(1), { max: 2000 }) && !t.thinking(2));
    check('switching sides mid-game: MinnieMax plays black now, and moves', await until(() => count('b') === 1 && yourTurn(), { max: 15000 }), board());
    eq('and it\'s your move as white', status(), 'White to move');
    // Black (MinnieMax) has four in a row and wins with one marble, whatever white does here.
    await load(saved(['bbbb..', 'www...', EMPTY, EMPTY, EMPTY, 'w.....'], 2));
    await move(35, 3, 1);
    check('MinnieMax takes a win when it has one', await until(() => status() === 'Black wins!', { max: 15000 }), [status(), board()]);
    await load(undefined);
    eq('the choices are still there after a reload', await t.players(), ['Mid', 'Manual']);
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
    check('and the board waits for it', await until(() => $('#edit').disabled && /^MinnieMax is choosing (Black|White)'s move…$/.test($('#hint').textContent), { max: 5000 }));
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
    await move(7, 0, 1);
    await load(undefined);
    eq('the game is still there after a reload', [marble(7), status()], ['b', 'White to move']);
    await load('{not json');
    eq('a broken save starts fresh', [board(), status()], ['.'.repeat(36), 'Black to move']);
    await load([{ state: { b: 'x'.repeat(36) }, player: 9 }]);
    eq('an impossible save is cleaned up', [board(), status()], ['.'.repeat(36), 'Black to move']);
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
