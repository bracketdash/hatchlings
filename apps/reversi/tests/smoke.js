'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real controls.
   The saved game is put back afterwards. */
const KEY = 'reversihelper';
HLSmoke.run({ key: [KEY, KEY + '-p1', KEY + '-p2', KEY + '-highlight', KEY + '-ai', KEY + '-effort'], note: 'The rules have their own suite: node tests/reversi.test.js.' }, async (t) => {
  const { check, eq, section, tick, until, $, $$ } = t;
  let win, doc;
  async function load(history) {
    await t.load(history);
    ({ win, doc } = t);
    await settle();
  }
  /** Wait until the scores for the position shown are in (or the game is over, the board is being edited, or a pass is due). */
  const settle = () => until(() => win.ReversiApp && (win.ReversiApp.scores || win.ReversiApp.editing || $('#status').classList.contains('is-over') || !$('#pass').hidden || yourTurn()));
  /** No best move to show (Highlight best move is off), and MinnieMax is done with its move? */
  const yourTurn = () => !win.ReversiApp.minnie.shouldShowBestMove() && !win.ReversiApp.minnie.isAiTurn() && !t.thinking();
  const discs = () => board().replace(/\./g, '').length;

  const squares = () => $$('#board .square');
  const sq = (name) => 'abcdefgh'.indexOf(name[0]) + (Number(name[1]) - 1) * 8;
  const disc = (i) => {
    const dot = squares()[i].firstChild;
    if (dot.classList.contains('empty') || dot.classList.contains('hl-dot--ghost')) return '.';
    return dot.classList.contains('hl-dot--light') ? 'w' : 'b';
  };
  const board = () => squares().map((_, i) => disc(i)).join('');
  const ghostAt = () => squares().findIndex((s) => s.querySelector('.hl-dot--ghost.is-suggested'));
  const legal = () => squares().map((s, i) => (s.querySelector('.legal') || s.querySelector('.is-suggested') ? i : -1)).filter((i) => i >= 0);
  const status = () => $('#status').textContent;
  const tally = () => $('#tally').textContent;
  const hint = () => $('#hint').textContent;
  const shadow = (sel) => $('.minniemax').shadowRoot.querySelector(sel);
  async function move(name) {
    await t.click(squares()[sq(name)]);
    await settle();
  }
  const E = '........';
  /** A saved game: one position from eight rows. */
  const saved = (rows, player = 1) => [{ state: { b: rows.join(''), w: '' }, player }];
  const START = '.'.repeat(27) + 'wb......bw' + '.'.repeat(27);

  /* ------------------------------------------------------------------ */

  await load(null);

  await section('A new game', async () => {
    eq('the four discs in the middle', board(), START);
    eq('black to move, two discs each', [status(), tally()], ['Black to move', '22']);
    eq('black\'s four moves are marked', legal().sort((a, b) => a - b), [sq('d3'), sq('c4'), sq('f5'), sq('e6')].sort((a, b) => a - b));
    check('one of them is suggested', legal().includes(ghostAt()) && squares()[ghostAt()].getAttribute('aria-label').endsWith('best move'));
    check('the hint says how far it looked', /^Best move, looking \d+ moves ahead: the ringed square\. The small dots show where else black can play\.$/.test(hint()), hint());
    eq('both rows on Manual to start', await t.players(), ['Manual', 'Manual']);
    check('only those squares can be tapped', squares().filter((s) => !s.disabled).length === 4);
    eq('the turn button offers white', $('#switch-turn').textContent, 'White\'s turn instead');
    check('no Pass button while there\'s a move', $('#pass').hidden);
    t.buttons('every square is a button', squares());
    t.fitsPhone();
  });

  await section('Playing', async () => {
    await move('d3');
    eq('a move flips the discs it closes in', [disc(sq('d3')), disc(sq('d4')), tally()], ['b', 'b', '41']);
    eq('then it\'s white\'s turn', status(), 'White to move');
    await t.click(squares()[sq('a1')]);
    await tick(20);
    eq('a square that flips nothing does nothing', [disc(sq('a1')), status()], ['.', 'White to move']);
    await move('c3');
    eq('white flips back', [disc(sq('c3')), disc(sq('d4')), tally()], ['w', 'w', '33']);
    await t.click(shadow('.undo'));
    await settle();
    eq('Undo takes back the move', [disc(sq('c3')), disc(sq('d4')), status()], ['.', 'b', 'White to move']);
    await t.click(shadow('.reset'));
    await settle();
    eq('New Game sets up the start again', board(), START);
  });

  await section('Passing, winning and draws', async () => {
    // Every line from white's discs runs through black to the edge: white must pass.
    await load(saved(['wbbbbbbb', '.......b', '.......b', '.......b', '.......b', '.......b', '.......w', E], 2));
    check('a player with no move is told to pass', !$('#pass').hidden && hint().startsWith('White has nowhere to play, so passes'), hint());
    check('the Pass button is the suggestion', $('#pass').classList.contains('is-suggested'));
    await t.click($('#pass'));
    await settle();
    eq('passing hands the turn back', [status(), $('#pass').hidden], ['Black to move', true]);
    eq('black takes the last white disc it can', [ghostAt(), hint()], [sq('h8'), 'Black wins by playing the ringed square.']);
    await move('h8');
    eq('when neither can move, most discs wins', status(), 'Black wins, 14 to 1!');
    check('and nothing more can be played', squares().every((s) => s.disabled) && $('#pass').hidden);
    eq('the hint says what\'s next', hint(), 'Undo a move, edit the board or start a new game.');
    await load(saved(['bbbbbbbb', 'bbbbbbbb', 'bbbbbbbb', 'bbbbbbbb', 'wwwwwwww', 'wwwwwwww', 'wwwwwwww', 'wwwwwwww']));
    eq('a tie is a draw', status(), 'It\'s a draw, 32 to 32.');
    // Two squares left: either black move wins once white fills the last one.
    await load(saved(['bwbwbwbb', 'wbwbbbww', 'bbbbbwbb', 'wb.bbbww', 'bwbbb.bb', 'bbbbbbbb', 'bbbwbbbb', 'bbbbwbbb']));
    eq('a win after the other player\'s reply is one move away, not "1 moves"', hint(), 'Best move: the ringed square. Black can force a win in 1 move.');
  });

  await section('Keyboard', async () => {
    await load(null);
    await move('d3');
    squares()[sq('c3')].focus();
    await t.key(squares()[sq('c3')], 'ArrowRight');
    eq('arrows jump to the next square that can be played, over the ones that can\'t', squares().indexOf(doc.activeElement), sq('e3'));
    await t.key(doc.activeElement, 'ArrowDown');
    eq('and stay put when there\'s none that way', squares().indexOf(doc.activeElement), sq('e3'));
    squares()[sq('c3')].focus();
    await t.key(doc.activeElement, 'ArrowDown');
    eq('down too', squares().indexOf(doc.activeElement), sq('c5'));
  });

  await section('Switching turns', async () => {
    await load(null);
    await t.click($('#switch-turn'));
    await settle();
    eq('the other player moves instead', [status(), legal().sort((a, b) => a - b)], ['White to move', [sq('e3'), sq('f4'), sq('c5'), sq('d6')].sort((a, b) => a - b)]);
    eq('and it\'s saved', JSON.parse(localStorage.getItem(KEY)).slice(-1)[0].player, 2);
  });

  await section('Editing the board', async () => {
    await load(null);
    await t.click($('#edit'));
    await tick(20);
    check('Edit board turns into Done, and Clear shows', $('#edit').textContent === 'Done' && !$('#clear').hidden);
    check('every square can be tapped', squares().every((s) => !s.disabled));
    await t.click(squares()[0]);
    await t.click(squares()[1]); await t.click(squares()[1]);
    await t.click(squares()[sq('d4')]);
    eq('a tap goes empty, black, white, empty', [disc(0), disc(1), disc(sq('d4'))], ['b', 'w', '.']);
    check('nothing is suggested while editing', ghostAt() === -1 && !legal().length);
    eq('the count keeps up', tally(), '32');
    await t.click($('#clear'));
    eq('Clear empties it', [board(), tally()], ['.'.repeat(64), '00']);
    // White in the a1 corner, black beside it: white can play c1, but nothing can close in a corner.
    for (const [name, taps] of [['a1', 2], ['b1', 1]]) for (let k = 0; k < taps; k++) await t.click(squares()[sq(name)]);
    await t.click($('#edit'));
    await settle();
    eq('Done plays from the edited board', [status(), legal()], ['Black to move', []]);
    check('where black can\'t move but white can, black passes', !$('#pass').hidden);
    await t.click(shadow('.undo'));
    await settle();
    eq('Undo brings back the board before the edit', board(), START);
  });

  await section('Quick taps', async () => {
    await load(null);
    const d3 = squares()[sq('d3')];
    d3.click(); d3.click(); squares()[sq('c4')].click();
    await settle();
    eq('a burst of taps plays one move', [tally(), status()], ['41', 'White to move']);
  });

  await section('Playing against MinnieMax', async () => {
    await load(null);
    eq('the control bar has a row for each player', [...shadow('.players').querySelectorAll('.player')].map((row) => [...row.querySelectorAll('button')].map((b) => b.textContent).join()), ['Manual,Low,Mid,High', 'Manual,Low,Mid,High']);
    await t.players('Manual', 'Mid');
    eq('Highlight best move is ticked, and not grayed out: it\'s for you, playing against MinnieMax', await t.highlight(), { on: true, grayed: false });
    check('so on your turn you still get the best move', await t.until(() => /ringed|highlighted|best move/i.test(t.$('#hint').textContent)));
    await t.highlight(false);
    eq('playing it, nothing is ringed, but the dots still show where you can play', [ghostAt(), legal().length, hint()], [-1, 4, 'Your move: the small dots show where you can play.']);
    await t.click(squares()[sq('d3')]);
    eq('after your move, MinnieMax says it\'s choosing', hint(), 'MinnieMax is choosing White\'s move…');
    check('the board, Edit board and the turn button wait for it, with no dots', squares().every((s) => s.disabled) && !legal().length && $('#edit').disabled && $('#switch-turn').disabled);
    check('MinnieMax plays white by itself', await until(() => discs() === 6 && yourTurn(), { max: 15000 }), board());
    eq('then it\'s your move again', [status(), ghostAt()], ['Black to move', -1]);
    await t.click(shadow('.undo'));
    await settle();
    eq('Undo takes back your move and its reply', board(), START);
    await t.players('Mid', 'Manual');
    check('the orb lights in the P1 row, not the P2 row', await until(() => t.thinking(1), { max: 2000 }) && !t.thinking(2));
    check('switching sides mid-game: MinnieMax plays black now, and moves', await until(() => discs() === 5 && yourTurn(), { max: 15000 }), board());
    eq('and it\'s your move as white', status(), 'White to move');
    // White in the corner, black beside it: black (MinnieMax) has nowhere to play, so it passes by itself.
    await load(saved(['wb......', E, E, E, E, E, E, E], 1));
    check('MinnieMax passes when it has nowhere to play', await until(() => status() === 'White to move' && yourTurn(), { max: 15000 }), [status(), hint()]);
    eq('and leaves you the move', [legal(), $('#pass').hidden], [[sq('c1')], true]);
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
    await move('f5');
    await load(undefined);
    eq('the game is still there after a reload', [disc(sq('f5')), status()], ['b', 'White to move']);
    await load('{not json');
    eq('a broken save starts fresh', [board(), status()], [START, 'Black to move']);
    await load([{ state: { b: 'x'.repeat(64) }, player: 9 }]);
    eq('an impossible save is cleaned up', [board(), status()], [START, 'Black to move']);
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
