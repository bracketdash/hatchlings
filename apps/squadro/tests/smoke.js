'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real controls.
   The saved game is put back afterwards. Player one has the lime pieces, which
   cross the board left and right; player two the orange ones, up and down. */
const KEY = 'squadrohelper';
HLSmoke.run({ key: [KEY, KEY + '-p1', KEY + '-p2', KEY + '-highlight', KEY + '-ai', KEY + '-effort'], note: 'The rules have their own suite: node tests/rules.test.js.' }, async (t) => {
  const { check, eq, section, tick, until, $, $$ } = t;
  let win, doc;
  async function load(history) {
    await t.load(history);
    ({ win, doc } = t);
    await settle();
  }
  const settle = () => until(() => $$('.board .suggested').length > 0 || (playing() && !t.thinking()), { max: 15000 });
  /** No suggestion to wait for: playing against MinnieMax, or Highlight best move unticked? */
  const playing = () => $('.minniemax').shadowRoot.querySelector('.player [aria-pressed="true"]:not([data-side="manual"])') !== null || !$('.minniemax').shadowRoot.querySelector('.highlight input').checked;
  const aiTurn = () => $('.container').classList.contains('ai-turn');

  const square = (r, c) => $$('.board .row')[r].children[c];
  /** The board as seven strings: > < lime going out and back, v ^ orange, . anything else. */
  const board = () => $$('.board .row').map((row) => [...row.children].map((el) => {
    const k = el.classList;
    return k.contains('rightward') ? '>' : k.contains('leftward') ? '<' : k.contains('down') ? 'v' : k.contains('up') ? '^' : '.';
  }).join(''));
  const ringed = () => $$('.board .row').flatMap((row, r) => [...row.children].map((el, c) => (el.classList.contains('suggested') ? `${r},${c}` : null))).filter(Boolean);
  const shadow = (sel) => $('.minniemax').shadowRoot.querySelector(sel);
  const status = () => $('#status').textContent;
  const hint = () => $('#hint').textContent;
  async function move(r, c) { await t.click(square(r, c)); await settle(); }
  const START = ['.vvvvv.', '>......', '>......', '>......', '>......', '>......', '.......'];
  const saved = (rows, player = 1) => [{ state: rows.map((r) => [...r]), player }];

  /* ------------------------------------------------------------------ */

  await load(null);

  await section('A new game', async () => {
    eq('five lime pieces on the left, five orange along the top', board(), START);
    check('one of player one\'s pieces is ringed', ringed().length === 1 && /^[1-5],0$/.test(ringed()[0]), ringed().join());
    eq('it says whose turn it is, with their color', [status(), !!$('#status .hl-dot--lime')], ['Lime to move', true]);
    check('and the hint says what the highlight means', /^Best move, looking \d+ moves ahead: the highlighted piece\.$/.test(hint()), hint());
    t.fitsPhone();
  });

  await section('Moving', async () => {
    await move(0, 1);
    eq('player two\'s pieces wait their turn', board(), START);
    await move(2, 0);
    eq('a piece moves as far as its dots say', board()[2], '.>.....');
    check('then an orange piece is ringed', ringed().length === 1 && /^0,[1-5]$/.test(ringed()[0]), ringed().join());
    eq('and it\'s orange\'s turn', [status(), !!$('#status .hl-dot--orange')], ['Orange to move', true]);
    await move(0, 1);
    eq('orange moves down', board().slice(0, 2), ['..vvvv.', '>v.....']);
    await move(1, 0);
    eq('jumping a piece sends it back to its start', board().slice(0, 2), ['.vvvvv.', '..>....']);
    await move(3, 3);
    eq('tapping an empty square does nothing', board()[3], '>......');
  });

  await section('Winning', async () => {
    await load(saved([' vvvvv ', '<+++++-', '<+++++-', '<+++++-', '-<++++-', '>+++++-', ' ||||| ']));
    eq('three pieces home, the fourth one step away: it\'s ringed', ringed(), ['4,1']);
    eq('and the hint says it wins', hint(), 'Lime can force a win: move the highlighted piece.');
    await t.click(square(4, 1));
    await tick(300);
    eq('four pieces home', board().slice(1, 5), ['<......', '<......', '<......', '<......']);
    check('wins: nothing is ringed', ringed().length === 0);
    eq('it says who won', [status(), $('#status').classList.contains('is-over'), hint()], ['Lime wins!', true, 'Undo a move, edit the board or start a new game.']);
    await t.click(square(0, 1));
    eq('and nothing more can be played', board()[0], '.vvvvv.');
  });

  await section('Undo, New Game and thinking', async () => {
    await load(null);
    await move(2, 0);
    await move(0, 1);
    await t.click(shadow('.undo'));
    await settle();
    eq('Undo takes back the last move', board().slice(0, 3), ['.vvvvv.', '>......', '.>.....']);
    await t.click(shadow('.reset'));
    await settle();
    eq('New Game sets the pieces out again', board(), START);
    await t.click(square(3, 0));
    await t.click(square(0, 3));
    await settle();
    await tick(800);
    check('quick moves never leave an old suggestion ringed', ringed().length === 1 && /^[1-5],/.test(ringed()[0]), ringed().join());
  });

  await section('Switching turns', async () => {
    await load(null);
    eq('the button names the other player', $('#switch-turn').textContent, 'Orange\'s turn instead');
    await t.click($('#switch-turn'));
    await settle();
    eq('the other player moves instead', [status(), !!$('#status .hl-dot--orange')], ['Orange to move', true]);
    check('with one of their pieces ringed', ringed().length === 1 && /^0,[1-5]$/.test(ringed()[0]), ringed().join());
    eq('and it\'s saved, as the same step', JSON.parse(localStorage.getItem(KEY)).map((s) => s.player), [2]);
    await t.click($('#switch-turn'));
    await settle();
    eq('and back again', status(), 'Lime to move');
  });

  await section('Editing the board', async () => {
    await load(null);
    await t.click($('#edit'));
    await tick(20);
    check('Edit board turns into Done, and Clear board shows', $('#edit').textContent === 'Done' && $('#edit').classList.contains('hl-btn--primary') && !$('#clear').hidden);
    eq('the hint says how', hint(), 'Tap a piece, then a square on its lane to move it there. Tap Done when the board matches yours.');
    check('nothing is ringed while editing', ringed().length === 0);
    await t.click(square(2, 0));
    check('a tap picks a piece and marks its lane', square(2, 0).classList.contains('is-picked') && $$('.board .target').length === 6);
    await t.click(square(2, 4));
    eq('a tap on its lane moves it there, still going out', board()[2], '....>..');
    await t.click(square(2, 4));
    eq('a tap on the piece again turns it around', board()[2], '....<..');
    await t.click(square(2, 0));
    eq('coming back onto its own edge, it\'s home', board()[2], '<......');
    await t.click(square(3, 3));
    eq('a square off its lane does nothing', board()[3], '>......');
    await t.click(square(0, 3));
    await t.click(square(2, 3));
    eq('an orange piece moves down its column the same way', [board()[0], board()[2]], ['.vv.vv.', '<..v...']);
    await t.click(square(2, 0));
    await t.click(square(2, 3));
    eq('two pieces can\'t share a square: the tap picks the other piece', [board()[2], square(2, 3).classList.contains('is-picked')], ['<..v...', true]);
    await t.click($('#clear'));
    eq('Clear board puts every piece back on its edge', board(), START);
    await t.click(square(1, 0)); await t.click(square(1, 3));
    await t.click(square(0, 5)); await t.click(square(3, 5));
    await t.click($('#switch-turn'));
    eq('the turn can change while editing', status(), 'Orange to move');
    await t.click($('#edit'));
    await settle();
    eq('Done plays from the edited board', [board()[1], board()[3], status()], ['...>...', '>....v.', 'Orange to move']);
    check('with the best move ringed again', ringed().length === 1 && /^[0-6],[1-5]$/.test(ringed()[0]), ringed().join());
    eq('as one new step', JSON.parse(localStorage.getItem(KEY)).length, 2);
    await t.click(shadow('.undo'));
    await settle();
    eq('Undo brings back the board before the edit', [board(), status()], [START, 'Lime to move']);
    await t.click($('#edit'));
    await t.click(square(1, 0)); await t.click(square(1, 2));
    await t.click(shadow('.reset'));
    await settle();
    eq('New Game drops an unfinished edit', [board(), $('#edit').textContent, $('#clear').hidden], [START, 'Edit board', true]);
  });

  await section('Editing a finished game', async () => {
    await load(null);
    await t.click($('#edit'));
    for (const r of [1, 2, 3, 4]) { await t.click(square(r, 0)); await t.click(square(r, 6)); await t.click(square(r, 0)); }
    eq('four lime pieces brought home', board().slice(1, 5), ['<......', '<......', '<......', '<......']);
    await t.click($('#edit'));
    await tick(300);
    eq('make a finished game', [status(), hint()], ['Lime wins!', 'Undo a move, edit the board or start a new game.']);
  });

  await section('Playing against MinnieMax', async () => {
    await load(null);
    eq('the control bar has a row for each player', [...shadow('.players').querySelectorAll('.player')].map((row) => [...row.querySelectorAll('button')].map((b) => b.textContent).join()), ['Manual,Low,Mid,High', 'Manual,Low,Mid,High']);
    await t.players('Manual', 'Mid');
    eq('Highlight best move is ticked, and not grayed out: it\'s for you, playing against MinnieMax', await t.highlight(), { on: true, grayed: false });
    check('so on your turn you still get the best move', await t.until(() => /ringed|highlighted|best move/i.test(t.$('#hint').textContent)));
    await t.highlight(false);
    check('playing it, nothing is ringed', !ringed().length);
    eq('the hint says how to move instead', hint(), 'Your move: tap one of your pieces to move it.');
    await t.click(square(1, 0));
    check('your piece moves, and it\'s MinnieMax\'s turn', board()[1] !== START[1] && aiTurn(), board());
    eq('and the hint says it\'s choosing', hint(), 'MinnieMax is choosing Orange\'s move…');
    check('switching turns and editing wait for it', $('#switch-turn').disabled && $('#edit').disabled);
    const before = board().join();
    await t.click(square(0, 1));
    eq('so its pieces don\'t move for you', board().join(), before);
    check('MinnieMax moves an orange piece by itself', await until(() => !aiTurn() && !t.thinking() && board()[0] !== START[0], { max: 20000 }), board());
    check('then it\'s your turn, with nothing ringed', !ringed().length);
    await t.click(shadow('.undo'));
    await tick(50);
    eq('Undo takes back your move and its reply', board(), START);
    await t.players('Mid', 'Manual');
    check('switching sides mid-game: MinnieMax moves a lime piece', await until(() => !aiTurn() && !t.thinking() && board().join() !== START.join(), { max: 20000 }), board());
    await load(undefined);
    eq('the choices are still there after a reload', await t.players(), ['Mid', 'Manual']);
    await t.highlight(true);
    await t.players('Manual', 'Manual');
    await settle();
    eq('Ticked again, with Manual for both: that brings the suggestion back', ringed().length, 1);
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
    check('and the board waits for it', await until(() => $('.container').classList.contains('ai-turn') && /^MinnieMax is choosing (Lime|Orange)'s move…$/.test($('#hint').textContent), { max: 5000 }));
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
    await move(2, 0);
    await load(undefined);
    eq('the game is still there after a reload', board()[2], '.>.....');
    await load('{not json');
    eq('a broken save starts fresh', board(), START);
    await load([{ state: [['v']], player: 1 }]);
    eq('a save from something else starts fresh too', [board(), ringed().length], [START, 1]);
  });

  await section('Keyboard', async () => {
    await load(null);
    const squares = $$('.board .row > *').filter((el) => !el.classList.contains('empty'));
    eq('45 squares a piece can stand on', squares.length, 45);
    t.buttons('each is a button with a name', squares);
    t.buttons('and the tools too', [$('#switch-turn'), $('#edit')]);
    eq('pieces say which way they\'re going', [square(0, 1).getAttribute('aria-label'), square(1, 0).getAttribute('aria-label')], ['Orange piece going down, row 1, column 2', 'Lime piece going right, row 2, column 1']);
  });

  await section('A big screen', async () => {
    await t.wide(1440, async () => {
      const b = $('.board').getBoundingClientRect();
      check('the board is square', Math.abs(b.width - b.height) < 3, `${b.width} × ${b.height}`);
      const m = $('.minniemax').getBoundingClientRect();
      check('with the thinking controls beside it', m.left >= b.right - 1, `${b.right} ${m.left}`);
    });
  });
});
