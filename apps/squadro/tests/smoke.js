'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real controls.
   The saved game is put back afterwards. Player one has the lime pieces, which
   cross the board left and right; player two the orange ones, up and down. */
const KEY = 'squadrohelper';
HLSmoke.run({ key: [KEY, KEY + '-ai', KEY + '-speed'], note: 'The rules have their own suite: node tests/rules.test.js.' }, async (t) => {
  const { check, eq, section, tick, until, $, $$ } = t;
  let win, doc;
  async function load(history) {
    await t.load(history);
    ({ win, doc } = t);
    await settle();
  }
  const settle = () => until(() => $$('.board .suggested').length > 0 || (playing() && !t.thinking()), { max: 15000 });
  /** Playing against MinnieMax, which suggests nothing? */
  const playing = () => $('.minniemax').shadowRoot.querySelector('.play-as [aria-pressed="true"]').dataset.ai !== '0';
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
    eq('it says who won', [status(), $('#status').classList.contains('is-over'), hint()], ['Lime wins!', true, 'Undo a move or start a new game below.']);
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
    const ahead = shadow('.value').textContent;
    await t.click(shadow('.down'));
    eq('− thinks fewer moves ahead', Number(shadow('.value').textContent), Number(ahead) - 1);
    await t.click(shadow('.up'));
    await t.click(square(3, 0));
    await t.click(square(0, 3));
    await settle();
    await tick(800);
    check('quick moves never leave an old suggestion ringed', ringed().length === 1 && /^[1-5],/.test(ringed()[0]), ringed().join());
  });

  await section('Playing against MinnieMax', async () => {
    await load(null);
    eq('the control bar asks who you play', [...shadow('.play-as').querySelectorAll('button')].map((b) => b.textContent), ['Both', 'Lime', 'Orange', 'Neither']);
    await t.playAs('Lime');
    check('playing it, nothing is ringed', !ringed().length);
    eq('the hint says how to move instead', hint(), 'Your move: tap one of your pieces to move it.');
    await t.click(square(1, 0));
    check('your piece moves, and it\'s MinnieMax\'s turn', board()[1] !== START[1] && aiTurn(), board());
    eq('and the hint says it\'s choosing', hint(), 'MinnieMax is choosing Orange\'s move…');
    const before = board().join();
    await t.click(square(0, 1));
    eq('so its pieces don\'t move for you', board().join(), before);
    check('MinnieMax moves an orange piece by itself', await until(() => !aiTurn() && !t.thinking() && board()[0] !== START[0], { max: 20000 }), board());
    check('then it\'s your turn, with nothing ringed', !ringed().length);
    await t.click(shadow('.undo'));
    await tick(50);
    eq('Undo takes back your move and its reply', board(), START);
    await t.playAs('Orange');
    check('switching sides mid-game: MinnieMax moves a lime piece', await until(() => !aiTurn() && !t.thinking() && board().join() !== START.join(), { max: 20000 }), board());
    await load(undefined);
    eq('the choice is still there after a reload', [...shadow('.play-as').querySelectorAll('button')].map((b) => b.getAttribute('aria-pressed')), ['false', 'false', 'true', 'false']);
    await t.playAs('Both');
    await settle();
    eq('Both brings the suggestion back', ringed().length, 1);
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
