'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real controls.
   The saved game is put back afterwards. Player one plays o (kittens) and O (cats),
   player two t and T; the first hand of pieces is player one's. */
const KEY = 'boophelper';
HLSmoke.run({ key: [KEY, KEY + '-ai', KEY + '-speed'], note: 'The rules have their own suite: node tests/rules.test.js.' }, async (t) => {
  const { check, eq, section, tick, until, $, $$ } = t;
  let win, doc;
  async function load(history) {
    await t.load(history);
    ({ win, doc } = t);
    await settle();
  }
  /** Wait for the suggestion, or when playing against MinnieMax (which suggests nothing), for it to finish thinking. */
  const settle = () => until(() => $$('.board .suggested').length > 0 || (playing() && !t.thinking()), { max: 15000 });
  const playing = () => $('.minniemax').shadowRoot.querySelector('.play-as [aria-pressed="true"]').dataset.ai !== '0';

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
    eq('looking 4 moves ahead', shadow('.value').textContent, '4');
    eq('it says whose turn it is, with their color', [status(), !!$('#status .hl-dot--lime')], ['Lime to move', true]);
    eq('and the hint says what the rings mean', hint(), 'Best move, looking 4 moves ahead: the ringed piece on the ringed square.');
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
    await load(saved(rows([2, 'eeOeee']), [7, 1, 8, 0], 2));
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
    await load(saved(rows([3, 'OOeeee']), [0, 1, 8, 0]));
    eq('a win in one: the hint says so', hint(), 'Lime can force a win: the ringed piece on the ringed square.');
    await load(saved(rows([1, 'OOeeee'], [4, 'OOeeee']), [0, 1, 8, 0], 2)); // two lines to finish: orange can only block one
    eq('and when the other player has one, which move holds out longest', hint(), 'Lime can force a win from here. The ringed move holds out longest.');
    await load(saved(rows([3, 'OOeeee']), [0, 1, 8, 0]));
    await place(0, 'big', 3, 2, false); // a won game has no suggestion to wait for
    await tick(300);
    eq('three cats in a row', board(), rows([3, 'OOOeee']));
    check('ends the game: nothing is suggested', $$('.board .suggested').length === 0);
    eq('it says who won', [status(), $('#status').classList.contains('is-over'), hint()], ['Lime wins!', true, 'Undo a move or start a new game below.']);
    await t.click(hand(1)[0]);
    await t.click(cell(0, 0));
    eq('and nothing more can be played', board()[0], E);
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
    await t.click(shadow('.up'));
    eq('+ thinks further ahead', shadow('.value').textContent, '5');
    await t.click(shadow('.down'));
    await settle();
    // A piece picked up, then the board redrawn: the piece goes back, so tapping a square does nothing.
    await t.click(hand(0).find((e) => e.classList.contains('little')));
    await t.click(shadow('.up'));
    await t.click(cell(3, 3));
    await t.click(shadow('.down'));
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
    const choices = [...shadow('.play-as').querySelectorAll('button')];
    eq('the control bar asks who you play', choices.map((b) => b.textContent), ['Both', 'Lime', 'Orange', 'Neither']);
    eq('Both at first: MinnieMax only suggests', choices.map((b) => b.getAttribute('aria-pressed')), ['true', 'false', 'false', 'false']);
    await t.playAs('Lime');
    check('playing it, no suggestions show', !$$('.suggested').length);
    eq('the hint says how to move instead', hint(), 'Your move: tap a kitten or cat from your pile, then a square.');
    await place(0, 'little', 2, 2, false);
    await t.click(hand(1).find((e) => e.classList.contains('little')));
    check('on its turn, its pieces can\'t be picked up', !$$('.selected').length && $('.container').classList.contains('ai-turn'));
    eq('and the hint says it\'s choosing', hint(), 'MinnieMax is choosing Orange\'s move…');
    check('MinnieMax moves for orange by itself', await until(() => pieces(1)[0] === 7 && !t.thinking(), { max: 15000 }), pieces(1));
    check('then it\'s your turn again, still with no suggestions', !$('.container').classList.contains('ai-turn') && !$$('.suggested').length);
    await t.click(shadow('.undo'));
    await tick(50);
    eq('Undo takes back your move and its reply', [board(), pieces(0), pieces(1)], [rows(), [8, 0], [8, 0]]);
    await t.playAs('Orange');
    check('switching sides mid-game: MinnieMax plays lime now, and moves', await until(() => pieces(0)[0] === 7 && !t.thinking(), { max: 15000 }), pieces(0));
    await load(undefined);
    eq('the choice is still there after a reload', [...shadow('.play-as').querySelectorAll('button')].map((b) => b.getAttribute('aria-pressed')), ['false', 'false', 'true', 'false']);
    await t.playAs('Both');
    check('Both brings the suggestions back', await settle());
  });

  await section('Watching MinnieMax play itself', async () => {
    await load(null);
    const bar = (sel) => $('.minniemax').shadowRoot.querySelector(sel);
    /** The saved game: every step so far. */
    const steps = () => JSON.parse(win.localStorage.getItem(KEY) || '[]');
    check('the Speed row waits until MinnieMax plays', bar('.speed').hidden);
    await t.playAs('Neither');
    eq('Neither: MinnieMax plays both sides, and the Speed row shows, at Normal', [bar('.speed').hidden, await t.speed()], [false, 'Normal']);
    await t.speed('Fast');
    check('Undo Move waits: it would only play the same move again', bar('.undo').disabled);
    check('and the board waits for it', await until(() => $('.container').classList.contains('ai-turn') && /^MinnieMax is choosing (Lime|Orange)'s move…$/.test($('#hint').textContent), { max: 5000 }));
    const moved = () => steps().length - 1;
    check('MinnieMax makes the first move by itself', await until(() => moved() >= 1, { max: 15000 }), moved());
    const first = performance.now();
    check('and keeps playing, for both sides', await until(() => moved() >= 2 && new Set(steps().slice(0, -1).map((s) => s.player)).size === 2, { max: 20000 }), steps().map((s) => s.player));
    check('taking at least about half a second over a move at Fast', performance.now() - first >= 400, Math.round(performance.now() - first));
    await load(undefined);
    eq('Neither and Fast are still chosen after a reload', [bar('.play-as [aria-pressed="true"]').textContent, await t.speed()], ['Neither', 'Fast']);
    await t.playAs('Both');
    check('Both: MinnieMax stops playing, and the Speed row goes', bar('.speed').hidden && !bar('.undo').disabled === steps().length > 1);
    await t.speed('Normal').catch(() => {}); // hidden, but still there: put the speed back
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
