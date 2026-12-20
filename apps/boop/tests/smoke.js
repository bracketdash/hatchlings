'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real controls.
   The saved game is put back afterwards. Player one plays o (kittens) and O (cats),
   player two t and T; the first hand of pieces is player one's. */
const KEY = 'boophelper';
HLSmoke.run({ key: [KEY, KEY + '-p1', KEY + '-p2', KEY + '-highlight', KEY + '-ai', KEY + '-effort'], note: 'The rules have their own suite: node tests/rules.test.js.' }, async (t) => {
  const { check, eq, section, tick, until, $, $$ } = t;
  let win, doc;
  async function load(history) {
    await t.load(history);
    ({ win, doc } = t);
    await settle();
  }
  /** Wait for the suggestion, or when playing against MinnieMax (which suggests nothing), for it to finish thinking. */
  const settle = () => until(() => $$('.board .suggested').length > 0 || (win.BoopApp && win.BoopApp.editing) || $('#status').classList.contains('is-over') || (playing() && !t.thinking()), { max: 15000 });
  const playing = () => $('.minniemax').shadowRoot.querySelector('.player [aria-pressed="true"]:not([data-side="manual"])') !== null || !$('.minniemax').shadowRoot.querySelector('.highlight input').checked;

  const cell = (r, c) => $$('.board .row')[r].children[c];
  /** The board as six strings: e empty, o/O player one, t/T player two. */
  const board = () => $$('.board .row').map((row) => [...row.children].map((el) =>
    el.classList.contains('empty') ? 'e' : (el.classList.contains('one') ? 'o' : 't')[el.classList.contains('big') ? 'toUpperCase' : 'toLowerCase']()).join(''));
  const hand = (p) => [...$$('.pieces > div')[p].children];
  /** A hand as [kittens, cats]. */
  const pieces = (p) => [hand(p).filter((e) => e.classList.contains('little')).length, hand(p).filter((e) => e.classList.contains('big')).length];
  const suggestedHand = () => [0, 1].filter((p) => hand(p).some((e) => e.classList.contains('suggested')));
  const shadow = (sel) => $('.minniemax').shadowRoot.querySelector(sel);
  const status = () => $('#status').textContent;
  const hint = () => $('#hint').textContent;
  const E = '......'.replace(/\./g, 'e');
  const rows = (...set) => { const b = Array(6).fill(E); for (const [r, s] of set) b[r] = s; return b; };
  async function place(p, kind, r, c, wait = true) {
    await t.click(hand(p).find((e) => e.classList.contains(kind)));
    await t.click(cell(r, c));
    if (wait) await settle();
  }
  const saved = (b, pieces, player = 1) => [{ state: { board: b.map((r) => [...r]), pieces }, player }];

  /* ------------------------------------------------------------------ */

  await load(null);

  await section('A new game', async () => {
    eq('an empty 6 × 6 bed', board(), rows());
    eq('each player has 8 kittens and no cats', [pieces(0), pieces(1)], [[8, 0], [8, 0]]);
    check('a square and a piece are suggested for player one', $$('.board .suggested').length === 1 && suggestedHand().join() === '0');
    eq('both rows on Manual to start', await t.players(), ['Manual', 'Manual']);
    eq('it says whose turn it is, with their color', [status(), !!$('#status .hl-dot--lime')], ['Lime to move', true]);
    check('and the hint says what the rings mean', /^Best move, looking \d+ moves ahead: the ringed piece on the ringed square\.$/.test(hint()), hint());
    t.fitsPhone();
  });

  await section('Placing pieces', async () => {
    await t.click(cell(2, 2));
    eq('tapping the bed with no piece picked does nothing', board(), rows());
    await t.click(hand(1)[0]);
    check('player two\'s pieces can\'t be picked on player one\'s turn', !hand(1)[0].classList.contains('selected') && !$('.container').classList.contains('piece-selected'));
    await t.click(hand(0)[0]);
    check('picking a kitten marks it', hand(0)[0].classList.contains('selected') && $('.container').classList.contains('piece-selected'));
    eq('and the hint says where it goes', hint(), 'Now tap an empty square to put it there.');
    await t.click(cell(2, 2));
    await settle();
    eq('then a tap on the bed puts it there', board(), rows([2, 'eeoeee']));
    eq('one fewer in the hand', pieces(0), [7, 0]);
    check('now player two\'s move is suggested', suggestedHand().join() === '1');
    eq('and it\'s orange\'s turn', [status(), !!$('#status .hl-dot--orange')], ['Orange to move', true]);
    await t.click(hand(0)[0]);
    check('and player one\'s pieces wait', !$('.container').classList.contains('piece-selected'));
    await place(1, 'little', 2, 3);
    eq('a piece boops its neighbors one square away', board(), rows([2, 'eoetee']));
    await t.click(hand(0)[0]);
    await t.click(cell(2, 1));
    eq('a taken square can\'t be played', board(), rows([2, 'eoetee']));
  });

  await section('Booping', async () => {
    await load(saved(rows([0, 'oeeeee']), [7, 0, 8, 0], 2));
    await place(1, 'little', 1, 1);
    eq('booped off the bed: back to its owner\'s hand', [board(), pieces(0)], [rows([1, 'eteeee']), [8, 0]]);
    await load(saved(rows([2, 'eeOeee']), [7, 0, 8, 0], 2));
    await place(1, 'little', 2, 3);
    eq('a kitten can\'t boop a cat', board(), rows([2, 'eeOtee']));
    await load(saved(rows([3, 'ooeeee']), [6, 0, 8, 0]));
    await place(0, 'little', 3, 2);
    eq('three kittens in a row leave the bed', board(), rows());
    eq('and come back as cats', pieces(0), [5, 3]);
    await t.click(hand(1)[0]);
    await t.click(cell(0, 0));
    eq('then it\'s player two\'s turn', board()[0], 'teeeee');
  });

  await section('Winning', async () => {
    await load(saved(rows([3, 'OOeeee']), [5, 1, 8, 0]));
    eq('a win in one: the hint says so', hint(), 'Lime can force a win: the ringed piece on the ringed square.');
    await load(saved(rows([1, 'OOeeee'], [4, 'OOeeee']), [3, 1, 8, 0], 2)); // two lines to finish: orange can only block one
    eq('and when the other player has one, which move holds out longest', hint(), 'Lime can force a win from here. The ringed move holds out longest.');
    await load(saved(rows([3, 'OOeeee']), [5, 1, 8, 0]));
    await place(0, 'big', 3, 2, false); // a won game has no suggestion to wait for
    await tick(300);
    eq('three cats in a row', board(), rows([3, 'OOOeee']));
    check('ends the game: nothing is suggested', $$('.board .suggested').length === 0);
    eq('it says who won', [status(), $('#status').classList.contains('is-over'), hint()], ['Lime wins!', true, 'Undo a move, edit the board or start a new game.']);
    await t.click(hand(1)[0]);
    await t.click(cell(0, 0));
    eq('and nothing more can be played', board()[0], E);
  });

  await section('Switching turns', async () => {
    await load(null);
    eq('the button names the other player', $('#switch-turn').textContent, 'Orange\'s turn instead');
    await t.click($('#switch-turn'));
    await settle();
    eq('the other player moves instead', [status(), suggestedHand().join()], ['Orange to move', '1']);
    eq('the button flips', $('#switch-turn').textContent, 'Lime\'s turn instead');
    eq('and it\'s saved', JSON.parse(localStorage.getItem(KEY)).slice(-1)[0].player, 2);
    eq('without a new step to undo', JSON.parse(localStorage.getItem(KEY)).length, 1);
    await load(saved(rows([0, 'oeoeoe'], [2, 'oeoeoe'], [4, 'oeoeee']), [0, 0, 8, 0], 2));
    await t.click($('#switch-turn'));
    await settle();
    eq('handing the turn to a player with nothing in hand: a kitten graduates first, as at the start of any turn', [status(), pieces(0), board().join('').split('o').length - 1], ['Lime to move', [0, 1], 7]);
  });

  await section('Editing the board', async () => {
    await load(null);
    await t.click($('#edit'));
    await tick(20);
    check('Edit board turns into Done, and Clear shows', $('#edit').textContent === 'Done' && !$('#clear').hidden);
    check('Done is the main button while editing', $('#edit').classList.contains('hl-btn--primary'));
    eq('the hint says how', hint(), 'Tap a square to change it: lime kitten, lime cat, orange kitten, orange cat, empty. Tap a piece in hand to swap kitten and cat. Tap Done when the bed matches yours.');
    check('nothing is suggested while editing', !$$('.suggested').length);
    const seen = [];
    for (let k = 0; k < 5; k++) { await t.click(cell(0, 0)); seen.push(board()[0][0]); }
    eq('a tap goes through lime kitten, lime cat, orange kitten, orange cat, empty', seen, ['o', 'O', 't', 'T', 'e']);
    await t.click(cell(0, 0)); await t.click(cell(0, 0)); await t.click(cell(5, 5));
    eq('the hands hold what isn\'t on the bed', [pieces(0), pieces(1)], [[6, 0], [8, 0]]);
    await t.click(hand(0).find((e) => e.classList.contains('little')));
    eq('a tap on a kitten in hand makes it a cat', pieces(0), [5, 1]);
    await t.click(hand(0).find((e) => e.classList.contains('big')));
    eq('and a tap on a cat makes it a kitten', pieces(0), [6, 0]);
    await t.click($('#clear'));
    eq('Clear empties the bed and fills the hands', [board(), pieces(0), pieces(1)], [rows(), [8, 0], [8, 0]]);
    for (const c of [0, 1]) { await t.click(cell(3, c)); await t.click(cell(3, c)); }
    await t.click(hand(0).find((e) => e.classList.contains('little')));
    eq('set up a position', [board()[3], pieces(0)], ['OOeeee', [5, 1]]);
    await t.click($('#switch-turn'));
    eq('the turn can be switched while editing', status(), 'Orange to move');
    await t.click($('#switch-turn'));
    await t.click($('#edit'));
    await settle();
    eq('Done plays from the edited board', [board()[3], pieces(0), status()], ['OOeeee', [5, 1], 'Lime to move']);
    eq('and sees the win', hint(), 'Lime can force a win: the ringed piece on the ringed square.');
    await t.click(shadow('.undo'));
    await settle();
    eq('Undo brings back the board before the edit', [board(), pieces(0)], [rows(), [8, 0]]);
    const steps = () => JSON.parse(localStorage.getItem(KEY)).length;
    const before = steps();
    await t.click($('#edit'));
    await t.click(cell(1, 1));
    await t.click(cell(1, 1)); await t.click(cell(1, 1)); await t.click(cell(1, 1)); await t.click(cell(1, 1));
    await t.click($('#edit'));
    await settle();
    eq('Done with nothing changed adds no step', steps(), before);
    await t.click($('#edit'));
    for (const c of [0, 1, 2]) { await t.click(cell(0, c)); await t.click(cell(0, c)); }
    await t.click($('#edit'));
    await tick(200);
    eq('three cats in a row set by hand is a finished game', [status(), $('#status').classList.contains('is-over'), $$('.board .suggested').length], ['Lime wins!', true, 0]);
    await t.click($('#edit'));
    await t.click(cell(4, 4));
    await t.click(shadow('.undo'));
    await settle();
    check('Undo while editing drops the unfinished edit', !win.BoopApp.editing && $('#edit').textContent === 'Edit board' && board()[4][4] === 'e');
  });

  await section('Undo, New Game and thinking', async () => {
    await load(null);
    await place(0, 'little', 2, 2);
    await place(1, 'little', 2, 3);
    await t.click(shadow('.undo'));
    await settle();
    eq('Undo takes back the last move', [board(), pieces(1)], [rows([2, 'eeoeee']), [8, 0]]);
    await t.click(shadow('.reset'));
    await settle();
    eq('New Game clears the bed', [board(), pieces(0)], [rows(), [8, 0]]);
    await settle();
    // A piece picked up, then the board redrawn: the piece goes back, so tapping a square does nothing.
    await t.click(hand(0).find((e) => e.classList.contains('little')));
    await t.players(undefined, 'High');
    await t.click(cell(3, 3));
    await t.players(undefined, 'Manual');
    await settle();
    eq('a picked-up piece is put back when the board is redrawn', [board(), pieces(0)], [rows(), [8, 0]]);
    await t.click(hand(0)[0]); await t.click(cell(0, 0));
    await t.click(hand(1)[0]); await t.click(cell(5, 5));
    await settle();
    await tick(600);
    check('quick moves never leave an old suggestion showing', $$('.board .suggested').length === 1 && suggestedHand().join() === '0', suggestedHand().join());
  });

  await section('Playing against MinnieMax', async () => {
    await load(null);
    eq('the control bar has a row for each player', [...shadow('.players').querySelectorAll('.player')].map((row) => [...row.querySelectorAll('button')].map((b) => b.textContent).join()), ['Manual,Low,Mid,High', 'Manual,Low,Mid,High']);
    eq('Manual for both at first: MinnieMax only suggests', await t.players(), ['Manual', 'Manual']);
    await t.players('Manual', 'Mid');
    eq('Highlight best move is ticked, and not grayed out: it\'s for you, playing against MinnieMax', await t.highlight(), { on: true, grayed: false });
    check('so on your turn you still get the best move', await t.until(() => /ringed|highlighted|best move/i.test(t.$('#hint').textContent)));
    await t.highlight(false);
    check('playing it, no suggestions show', !$$('.suggested').length);
    eq('the hint says how to move instead', hint(), 'Your move: tap a kitten or cat in your hand, then a square.');
    await place(0, 'little', 2, 2, false);
    await t.click(hand(1).find((e) => e.classList.contains('little')));
    check('on its turn, its pieces can\'t be picked up', !$$('.selected').length && $('.container').classList.contains('ai-turn'));
    eq('and the hint says it\'s choosing', hint(), 'MinnieMax is choosing Orange\'s move…');
    check('Edit board and the turn button wait for it', $('#edit').disabled && $('#switch-turn').disabled);
    check('MinnieMax moves for orange by itself', await until(() => pieces(1)[0] === 7 && !t.thinking(), { max: 15000 }), pieces(1));
    check('then it\'s your turn again, still with no suggestions', !$('.container').classList.contains('ai-turn') && !$$('.suggested').length);
    await t.click(shadow('.undo'));
    await tick(50);
    eq('Undo takes back your move and its reply', [board(), pieces(0), pieces(1)], [rows(), [8, 0], [8, 0]]);
    await t.players('Mid', 'Manual');
    check('the orb lights in the P1 row, not the P2 row', await until(() => t.thinking(1), { max: 2000 }) && !t.thinking(2));
    check('switching sides mid-game: MinnieMax plays lime now, and moves', await until(() => pieces(0)[0] === 7 && !t.thinking(), { max: 15000 }), pieces(0));
    await load(undefined);
    eq('the choices are still there after a reload', await t.players(), ['Mid', 'Manual']);
    await t.highlight(true);
    await t.players('Manual', 'Manual');
    check('Ticked again, with Manual for both: that brings the suggestions back', await settle());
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

  await section('A draw by repetition', async () => {
    /* Two players placing and booping the same kittens back and forth, until a position comes up a third time. */
    const loop = [{"state":{"board":[["e","e","e","e","e","e"],["e","e","e","e","e","e"],["e","e","e","e","e","e"],["e","e","e","e","e","e"],["e","e","e","e","e","e"],["e","e","e","e","e","e"]],"pieces":[8,0,8,0]},"player":1},{"state":{"board":[["o","e","e","e","e","e"],["e","e","e","e","e","e"],["e","e","e","e","e","e"],["e","e","e","e","e","e"],["e","e","e","e","e","e"],["e","e","e","e","e","e"]],"pieces":[7,0,8,0]},"player":2},{"state":{"board":[["e","t","e","e","e","e"],["e","e","e","e","e","e"],["e","e","e","e","e","e"],["e","e","e","e","e","e"],["e","e","e","e","e","e"],["e","e","e","e","e","e"]],"pieces":[8,0,7,0]},"player":1},{"state":{"board":[["e","e","e","e","e","e"],["o","e","e","e","e","e"],["e","e","e","e","e","e"],["e","e","e","e","e","e"],["e","e","e","e","e","e"],["e","e","e","e","e","e"]],"pieces":[7,0,8,0]},"player":2},{"state":{"board":[["e","t","e","e","e","e"],["e","e","e","e","e","e"],["e","e","e","e","e","e"],["e","e","e","e","e","e"],["e","e","e","e","e","e"],["e","e","e","e","e","e"]],"pieces":[8,0,7,0]},"player":1},{"state":{"board":[["e","e","e","e","e","e"],["o","e","e","e","e","e"],["e","e","e","e","e","e"],["e","e","e","e","e","e"],["e","e","e","e","e","e"],["e","e","e","e","e","e"]],"pieces":[7,0,8,0]},"player":2},{"state":{"board":[["e","t","e","e","e","e"],["e","e","e","e","e","e"],["e","e","e","e","e","e"],["e","e","e","e","e","e"],["e","e","e","e","e","e"],["e","e","e","e","e","e"]],"pieces":[8,0,7,0]},"player":1}];
    const steps = () => JSON.parse(win.localStorage.getItem(KEY) || '[]').length;
    await load(loop.slice(0, -1));
    check('one move before, nothing is over and a move is suggested', status() !== 'A draw: the same position came up three times.' && $$('.board .suggested').length === 1, status());
    await t.players('Mid', 'Mid');
    check('watching from there, MinnieMax plays on instead of making it a draw', await until(() => steps() >= loop.length, { max: 15000 }) && status() !== 'A draw: the same position came up three times.', status());
    await t.players('Manual', 'Manual');
    await t.load(loop);
    ({ win, doc } = t);
    await tick(200);
    eq('the same position a third time is a draw', status(), 'A draw: the same position came up three times.');
    eq('with no suggestion', $$('.board .suggested').length, 0);
    const before = board();
    const empty = before.join('').indexOf('e');
    for (const p of [0, 1]) {
      await t.click(hand(p)[0]);
      await t.click(cell(Math.floor(empty / 6), empty % 6));
    }
    eq('and no more pieces go down', board(), before);
    await t.players('Mid', 'Mid');
    await tick(2500);
    eq('MinnieMax on both sides doesn\'t play on', steps(), loop.length);
    await t.players('Manual', 'Manual');
  });

  await section('Saved games', async () => {
    await load(null);
    await place(0, 'little', 2, 2);
    await load(undefined);
    eq('the game is still there after a reload', [board(), pieces(0)], [rows([2, 'eeoeee']), [7, 0]]);
    await load('{not json');
    eq('a broken save starts fresh', board(), rows());
    await load([{ state: { board: 'nope' }, player: 1 }]);
    eq('a save from something else starts fresh too', [board(), pieces(0), $$('.board .suggested').length], [rows(), [8, 0], 1]);
    await load(saved(rows([0, 'Oeeeee']), [8, 1, 8, 0]));
    eq('and so does one whose hands don\'t add up to eight pieces each', [board(), pieces(0)], [rows(), [8, 0]]);
  });

  await section('Keyboard', async () => {
    await load(null);
    t.buttons('every square is a button with a name', $$('.board .row > *'));
    t.buttons('and every piece in the piles', $$('.pieces > div > *'));
    eq('squares say what\'s on them and where', cell(0, 0).getAttribute('aria-label'), 'Empty, row 1, column 1');
    eq('pieces say what they are', [hand(0)[0].getAttribute('aria-label'), hand(1)[0].getAttribute('aria-label')], ['Lime kitten', 'Orange kitten']);
    await place(0, 'little', 2, 2);
    eq('a placed piece is named on its square', cell(2, 2).getAttribute('aria-label'), 'Lime kitten, row 3, column 3');
    eq('an empty place in a pile is skipped', hand(0).filter((p) => p.disabled).length, 1);
  });

  await section('A big screen', async () => {
    await t.wide(1440, async () => {
      const b = $('.board').getBoundingClientRect(), h = $('.pieces').getBoundingClientRect();
      check('the bed and the hands sit side by side', h.left >= b.right - 1 || h.top >= b.bottom - 1, `${b.right} ${h.left}`);
      check('the bed is square', Math.abs(b.width - b.height) < 3);
    });
  });
});
