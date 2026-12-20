'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real controls.
   The saved game is put back afterwards. Lines are numbered as in dotsboxes.js: the 12
   across first (4 rows of 3, from the top), then the 12 down (3 rows of 4). */
const KEY = 'dotsandboxeshelper';
HLSmoke.run({ key: [KEY, KEY + '-p1', KEY + '-p2', KEY + '-highlight', KEY + '-ai', KEY + '-effort'], note: 'The rules have their own suite: node tests/dotsboxes.test.js.' }, async (t) => {
  const { check, eq, section, tick, until, $, $$ } = t;
  let win, doc;
  /** Load the page, optionally with a saved history ([{ state, player }] or raw text), and wait for its advice. */
  async function load(history) {
    await t.load(history);
    ({ win, doc } = t);
    await settle();
  }
  /** Wait until the scores for the position shown are in (or the game is over, or the board is being edited). */
  const settle = () => until(() => win.DotsBoxesApp && (win.DotsBoxesApp.scores || win.DotsBoxesApp.editing || $('#board').classList.contains('over') || yourTurn()));
  /** No best move to show (Highlight best move is off), and MinnieMax is done with its move? */
  const yourTurn = () => !win.DotsBoxesApp.minnie.shouldShowBestMove() && !win.DotsBoxesApp.minnie.isAiTurn() && !t.thinking();

  const line = (n) => $(`.line[data-n="${n}"]`);
  const box = (n) => $(`.box[data-n="${n}"]`);
  const lines = () => $$('.line').sort((a, b) => a.dataset.n - b.dataset.n);
  /** The lines as a string of 24, "1" drawn, like the saved state. */
  const drawn = () => lines().map((el) => (el.classList.contains('drawn') ? '1' : '0')).join('');
  /** The boxes' owners, row by row: r, b or ".". */
  const owners = () => [0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => (box(n).classList.contains('r') ? 'r' : box(n).classList.contains('b') ? 'b' : '.')).join('');
  const suggested = () => { const el = $('.line.is-suggested'); return el ? Number(el.dataset.n) : -1; };
  const status = () => $('#status').textContent;
  const tally = () => $('#tally').textContent;
  const hint = () => $('#hint').textContent;
  const shadow = (sel) => $('.minniemax').shadowRoot.querySelector(sel);
  async function draw(...ns) {
    for (const n of ns) { await t.click(line(n)); await settle(); }
  }
  /** Every line drawn but these. */
  const allBut = (...ns) => Array.from({ length: 24 }, (_, i) => (ns.includes(i) ? '0' : '1')).join('');
  const saved = (l, o, player = 1) => [{ state: { l, o }, player }];

  /* ------------------------------------------------------------------ */

  await load(null);

  await section('A new game', async () => {
    eq('16 dots, 24 lines and 9 boxes, nothing drawn', [$$('.dot').length, lines().length, $$('.box').length, drawn()], [16, 24, 9, '0'.repeat(24)]);
    eq('red to move, with a red dot', [status(), !!$('#status .hl-dot--red')], ['Red to move', true]);
    eq('no boxes yet', tally(), 'Red 0 · Blue 0');
    check('a line is highlighted', suggested() >= 0);
    check('and named as the best move', line(suggested()).getAttribute('aria-label').endsWith('best move'));
    check('the hint says how far it looked', /^Best move, looking \d+ moves ahead: the highlighted line\.$/.test(hint()), hint());
    eq('both rows on Manual to start', await t.players(), ['Manual', 'Manual']);
    eq('the turn button offers blue', $('#switch-turn').textContent, 'Blue\'s turn instead');
    check('Clear only shows while editing', $('#clear').hidden);
    t.buttons('every line is a button with a name', lines());
    t.fitsPhone();
  });

  await section('Playing', async () => {
    await draw(0);
    eq('a tap draws the line, and the turn passes', [drawn()[0], status()], ['1', 'Blue to move']);
    await t.click(line(0));
    eq('a drawn line can\'t be drawn again', [drawn().split('1').length - 1, status()], [1, 'Blue to move']);
    await draw(12, 3);
    eq('three sides of the top-left box: blue to move, and the fourth side suggested', [status(), suggested()], ['Blue to move', 13]);
    check('the hint says it earns another turn', /^Best move, looking \d+ moves ahead: the highlighted line\. It finishes a box, so Blue goes again\.$/.test(hint()), hint());
    await draw(13);
    eq('blue takes the box', [owners()[0], tally(), !!box(0).querySelector('.hl-dot--blue')], ['b', 'Red 0 · Blue 1', true]);
    eq('and goes again', status(), 'Blue to move');
  });

  await section('Winning and losing', async () => {
    await load(saved(allBut(13), '..rrrbbbb'));
    eq('two boxes left, red to move: red can win with the line between them', [suggested(), hint()], [13, 'Red can force a win: draw the highlighted line.']);
    await load(saved(allBut(13), '..rrrrrbb', 2));
    eq('the other way round, it says so', hint(), 'Red can force a win from here. The highlighted line holds out longest.');
    await draw(13);
    eq('the last line ends the game', [status(), $('#status').classList.contains('is-over'), tally()], ['Red wins, 5 to 4!', true, 'Red 5 · Blue 4']);
    eq('nothing more to suggest, and the hint says what to do', [suggested(), hint()], [-1, 'Undo a move, edit the board or start a new game.']);
    check('the loser\'s boxes step back', box(0).classList.contains('dim') && !box(2).classList.contains('dim'));
    check('and the lines wait', lines().every((el) => el.disabled));
  });

  await section('Switching turns', async () => {
    await load(null);
    await t.click($('#switch-turn'));
    await settle();
    eq('blue moves first instead', status(), 'Blue to move');
    eq('and it\'s saved', JSON.parse(localStorage.getItem(KEY)).slice(-1)[0].player, 2);
  });

  await section('Editing the board', async () => {
    await load(null);
    await t.click($('#edit'));
    await tick(20);
    check('Edit board turns into Done, the main button, and Clear shows', $('#edit').textContent === 'Done' && $('#edit').classList.contains('hl-btn--primary') && !$('#clear').hidden);
    eq('the hint says how', hint(), 'Tap a line to draw or erase it, and tap a finished box to change whose it is. Tap Done when the board matches yours.');
    for (const n of [0, 3, 12, 13]) await t.click(line(n));
    eq('lines are drawn, and a finished box is red\'s', [drawn().split('1').length - 1, owners()[0]], [4, 'r']);
    await t.click(box(0));
    eq('tapping it makes it blue\'s', owners()[0], 'b');
    await t.click(box(1));
    eq('an unfinished box can\'t be given to anyone', owners()[1], '.');
    await t.click(line(13));
    eq('erasing a side unfinishes the box', [drawn()[13], owners()[0]], ['0', '.']);
    check('nothing is suggested while editing', suggested() === -1);
    await t.click($('#clear'));
    eq('Clear empties it', drawn(), '0'.repeat(24));
    for (const n of [0, 3, 12, 13, 1]) await t.click(line(n));
    await t.click(box(0));
    await t.click($('#edit'));
    await settle();
    eq('Done plays from the edited board', [owners()[0], tally(), status()], ['b', 'Red 0 · Blue 1', 'Red to move']);
    await t.click(shadow('.undo'));
    await settle();
    eq('Undo brings back the board before the edit', drawn(), '0'.repeat(24));
  });

  await section('Keyboard', async () => {
    await load(null);
    line(0).focus();
    await t.key(line(0), 'ArrowRight');
    eq('right arrow: to the next line across, over the dot', doc.activeElement, line(1));
    await t.key(line(1), 'ArrowDown');
    eq('down arrow: to the line down below it, over the box', doc.activeElement, line(4));
  });

  await section('Playing against MinnieMax', async () => {
    await load(null);
    eq('the control bar has a row for each player', [...shadow('.players').querySelectorAll('.player')].map((row) => [...row.querySelectorAll('button')].map((b) => b.textContent).join()), ['Manual,Low,Mid,High', 'Manual,Low,Mid,High']);
    await t.players('Manual', 'Mid');
    eq('Highlight best move is ticked, and not grayed out: it\'s for you, playing against MinnieMax', await t.highlight(), { on: true, grayed: false });
    check('so on your turn you still get the best move', await t.until(() => /ringed|highlighted|best move/i.test(t.$('#hint').textContent)));
    await t.highlight(false);
    eq('playing it, nothing is highlighted, and the hint says how to move', [suggested(), hint()], [-1, 'Your move: tap the gap between two dots to draw a line. Finish a box to take it and go again.']);
    await t.click(line(0));
    eq('after your move, MinnieMax says it\'s choosing', hint(), 'MinnieMax is choosing Blue\'s move…');
    check('the lines, Edit board and the turn button wait for it', lines().every((el) => el.disabled) && $('#edit').disabled && $('#switch-turn').disabled);
    check('MinnieMax draws a line by itself', await until(() => drawn().split('1').length - 1 === 2 && yourTurn(), { max: 15000 }), drawn());
    eq('then it\'s your move again, with no advice', [status(), suggested()], ['Red to move', -1]);
    await t.click(shadow('.undo'));
    await settle();
    eq('Undo takes back your move and its reply', drawn(), '0'.repeat(24));
    await t.players('Mid', 'Manual');
    check('switching sides mid-game: MinnieMax plays red now, and moves', await until(() => drawn().split('1').length - 1 === 1 && yourTurn(), { max: 15000 }), drawn());
    await t.players('Manual', 'Mid');
    await load(saved(allBut(13), '..rrrrbbb', 2));
    check('MinnieMax takes two boxes to win when it can', await until(() => status() === 'Blue wins, 5 to 4!', { max: 15000 }), status());
    await load(undefined);
    eq('the choices are still there after a reload', await t.players(), ['Manual', 'Mid']);
  });

  await section('Watching MinnieMax play itself', async () => {
    await load(null);
    await t.highlight(true);
    const bar = (sel) => $('.minniemax').shadowRoot.querySelector(sel);
    const steps = () => JSON.parse(win.localStorage.getItem(KEY) || '[]');
    eq('both rows start on Manual', await t.players(), ['Manual', 'Manual']);
    await t.players('Low', 'Low');
    eq('Highlight best move is grayed out: there\'s no one on Manual to show it to', await t.highlight(), { on: true, grayed: true });
    check('Undo Move waits, and so do the lines', bar('.undo').disabled && await until(() => lines().every((el) => el.disabled), { max: 5000 }));
    check('MinnieMax plays both sides by itself', await until(() => new Set(steps().slice(0, -1).map((s) => s.player)).size === 2, { max: 20000 }), steps().map((s) => s.player));
    await t.highlight(true);
    await t.players('Manual', 'Manual');
    await load(null);
    check('Ticked again, with Manual for both: that brings the advice back', suggested() >= 0 && /highlighted line/.test(hint()), hint());
  });

  await section('Saved games', async () => {
    await load(null);
    await draw(0, 12);
    await load(undefined);
    eq('the game is still there after a reload', [drawn().slice(0, 1), drawn()[12], status()], ['1', '1', 'Red to move']);
    await load('{not json');
    eq('a broken save starts fresh', drawn(), '0'.repeat(24));
    await load([{ state: { l: 'nope', o: '' }, player: 1 }]);
    eq('a save from something else starts fresh too', [drawn(), status()], ['0'.repeat(24), 'Red to move']);
  });

  await section('A big screen', async () => {
    await t.wide(1440, async () => {
      const b = $('#board').getBoundingClientRect();
      check('the board is square', Math.abs(b.width - b.height) < 3, [b.width, b.height]);
      const m = $('.minniemax').getBoundingClientRect();
      check('with the controls beside it', m.left >= b.right - 1, [b.right, m.left]);
    });
  });
});
