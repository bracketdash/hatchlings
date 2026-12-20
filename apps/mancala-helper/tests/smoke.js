'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real controls.
   The saved game is put back afterwards. Row 0 (top) is player two's, row 1
   (bottom) is player one's; the left store is player two's, the right player one's. */
const KEY = 'mancalahelper';
HLSmoke.run({ key: [KEY, KEY + '-p1', KEY + '-p2', KEY + '-highlight', KEY + '-ai', KEY + '-effort'], note: 'The rules have their own suite: node tests/rules.test.js.' }, async (t) => {
  const { check, eq, section, tick, until, $, $$ } = t;
  let win, doc;
  async function load(history) {
    await t.load(history);
    ({ win, doc } = t);
    await settle();
  }
  /** Wait until a pit is ringed (or the game is over). */
  const settle = () => until(() => $$('.suggested').length > 0 || (win.MancalaApp && win.MancalaApp.editing) || $$('.row .cell').every((c) => c.textContent === '0') || (playing() && !t.thinking()), { max: 15000 });
  /** No suggestion to wait for: playing against MinnieMax, or Highlight best move unticked? */
  const playing = () => $('.minniemax').shadowRoot.querySelector('.player [aria-pressed="true"]:not([data-side="manual"])') !== null || !$('.minniemax').shadowRoot.querySelector('.highlight input').checked;

  const pits = (row) => [...$$('.row')[row].children];
  const counts = (row) => pits(row).map((p) => Number(p.textContent));
  const stores = () => $$('.big-pocket').map((p) => Number(p.textContent));
  const turn = () => ($('.container').classList.contains('one') ? 1 : $('.container').classList.contains('two') ? 2 : 0);
  const ringed = () => $$('.row .cell').map((c, i) => (c.classList.contains('suggested') ? i : -1)).filter((i) => i >= 0);
  const shadow = (sel) => $('.minniemax').shadowRoot.querySelector(sel);
  const result = () => $('#status');
  const over = () => result().classList.contains('is-over');
  const hint = () => $('#hint').textContent;
  const total = () => counts(0).concat(counts(1), stores()).reduce((a, b) => a + b, 0);
  async function sow(row, col) {
    await t.click(pits(row)[col]);
    await settle();
  }
  const saved = (top, bottom, bigPockets, player = 1) => [{ state: { bigPockets, smolPockets: [top, bottom] }, player }];

  /* ------------------------------------------------------------------ */

  await load(null);

  await section('A new game', async () => {
    eq('four stones in each of the twelve pits', [counts(0), counts(1)], [[4, 4, 4, 4, 4, 4], [4, 4, 4, 4, 4, 4]]);
    eq('empty stores', stores(), [0, 0]);
    eq('player one (bottom) moves first', turn(), 1);
    check('one pit is ringed, on player one\'s side', ringed().length === 1 && ringed()[0] >= 6, ringed().join());
    eq('both rows on Manual to start', await t.players(), ['Manual', 'Manual']);
    eq('it says whose turn it is', [result().textContent, over()], ['Bottom player to move', false]);
    check('and what the highlighted pit is', /^Best move, looking \d+ moves ahead: the highlighted pit\./.test(hint()), hint());
    const pit = $('.row .cell.suggested');
    const textOn = () => win.getComputedStyle(pit).color === 'rgb(15, 24, 32)'; // --hl-accent-text in dark mode, not white
    const theme = doc.documentElement.dataset.hlTheme;
    doc.documentElement.dataset.hlTheme = 'dark';
    check('the highlighted pit\'s count reads on the accent in dark mode too', textOn(), win.getComputedStyle(pit).color);
    doc.documentElement.dataset.hlTheme = theme;
    t.fitsPhone();
  });

  await section('Sowing', async () => {
    await sow(0, 3);
    eq('the other player\'s pits can\'t be played', [counts(0), turn()], [[4, 4, 4, 4, 4, 4], 1]);
    await sow(1, 2);
    eq('a tap sows one stone into each pit ahead', counts(1), [4, 4, 0, 5, 5, 5]);
    eq('the last stone lands in the store', stores(), [0, 1]);
    eq('so player one goes again', turn(), 1);
    await sow(1, 5);
    eq('stones carry on round to the other side', [counts(0), counts(1), stores()], [[4, 4, 5, 5, 5, 5], [4, 4, 0, 5, 5, 0], [0, 2]]);
    eq('then it\'s player two\'s turn', [turn(), result().textContent], [2, 'Top player to move']);
    check('with a pit ringed on their side', ringed().length === 1 && ringed()[0] < 6, ringed().join());
    eq('no stones are lost', total(), 48);
    await sow(1, 0);
    eq('player one\'s pits wait their turn', counts(1)[0], 4);
    check('an empty pit is marked and does nothing', pits(1)[2].classList.contains('empty') && (await t.click(pits(1)[2]), counts(1)[2] === 0));
  });

  await section('What the best move does', async () => {
    await load(saved([1, 1, 1, 1, 1, 1], [0, 0, 0, 0, 2, 0], [20, 20]));
    // So near the end, MinnieMax sees every game through in fewer moves than asked.
    check('a move that ends in the store: the hint says you go again', /^Best move, looking \d+ moves ahead: the highlighted pit\. It ends in your store, so you go again\.$/.test(hint()), hint());
    await load(saved([1, 6, 1, 6, 1, 1], [1, 0, 1, 0, 0, 0], [10, 20])); // either move captures six
    check('a capture: the hint says so', [6, 8].includes(ringed()[0]) && /^Best move, looking \d+ moves ahead: the highlighted pit\. It lands in an empty pit of yours and takes the stones across\.$/.test(hint()), hint());
  });

  await section('Capturing and the end', async () => {
    // Player one's last stone lands in their own empty pit, across from 6 stones.
    await load(saved([1, 1, 1, 6, 1, 1], [0, 0, 1, 0, 1, 0], [10, 20]));
    await sow(1, 2);
    eq('landing in your own empty pit takes the stones across', [counts(0)[3], counts(1)[3], stores()[1]], [0, 0, 27]);
    await load(saved([0, 0, 0, 0, 0, 1], [0, 0, 0, 0, 0, 3], [20, 24]));
    await sow(1, 5);
    check('when a side runs out, the rest go to their stores', counts(0).every((n) => n === 0) && counts(1).every((n) => n === 0) && total() === 48, `${stores()}`);
    check('and nothing more can be played or ringed', ringed().length === 0);
    const [top, bottom] = stores();
    check('the game says who won, and by how much', over() && result().textContent === `Bottom player wins, ${bottom} to ${top}!`, result().textContent);
    eq('and the hint what to do next', hint(), 'Undo a move, edit the board or start a new game.');
    await t.click(shadow('.undo'));
    await settle();
    check('Undo takes the game back, and the result away', !over() && result().textContent === 'Bottom player to move' && ringed().length === 1);
    await load(saved([0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0], [30, 18], 2));
    eq('the top player can win too', result().textContent, 'Top player wins, 30 to 18!');
    await load(saved([0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0], [24, 24]));
    eq('and a game can end level', result().textContent, 'It\'s a draw, 24 each.');
  });

  await section('Switching turns', async () => {
    await load(null);
    eq('the button names the other player', $('#switch-turn').textContent, 'Top\'s turn instead');
    await t.click($('#switch-turn'));
    await settle();
    eq('the other player moves instead', [turn(), result().textContent], [2, 'Top player to move']);
    check('with a pit ringed on their side', ringed().length === 1 && ringed()[0] < 6, ringed().join());
    eq('the button flips', $('#switch-turn').textContent, 'Bottom\'s turn instead');
    const steps = JSON.parse(localStorage.getItem(KEY));
    eq('and it\'s saved, without a new step to undo', [steps.length, steps[0].player], [1, 2]);
  });

  await section('Editing the board', async () => {
    await load(null);
    await t.click($('#edit'));
    await tick(20);
    check('Edit board turns into Done, and Clear shows', $('#edit').textContent === 'Done' && !$('#clear').hidden);
    check('Done is the main button while editing', $('#edit').classList.contains('hl-btn--primary'));
    eq('the hint says how', hint(), 'Tap a pit or store, then set its stones with − and +. Tap Done when the board matches yours.');
    check('nothing is suggested while editing', ringed().length === 0);
    const picked = () => $$('.board .picked');
    check('the first pit of the player to move is picked, with its stones under the board', picked().length === 1 && picked()[0] === pits(1)[0] && !$('#stones').hidden && $('#stones-label').textContent === 'Bottom pit 1' && $('#stones-count').textContent === '4');
    await t.click($('#more'));
    await t.click($('#more'));
    eq('+ adds a stone to it', counts(1)[0], 6);
    await t.click(pits(0)[3]);
    eq('tapping another pit picks it', [picked()[0] === pits(0)[3], $('#stones-label').textContent], [true, 'Top pit 4']);
    for (let k = 0; k < 5; k++) await t.click($('#fewer'));
    eq('− takes stones away, down to none', [counts(0)[3], $('#fewer').disabled], [0, true]);
    await t.click($$('.big-pocket')[1]);
    eq('a store can be set too', $('#stones-label').textContent, 'Bottom store');
    for (let k = 0; k < 30; k++) await t.click($('#more'));
    eq('up to 72 stones on the board in all', [total(), stores()[1], $('#more').disabled], [72, 26, true]);
    await t.click($('#clear'));
    eq('Clear empties every pit and store', [counts(0), counts(1), stores()], [[0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0], [0, 0]]);
    const set = async (el, n) => { await t.click(el); for (let k = 0; k < n; k++) await t.click($('#more')); };
    await set(pits(1)[4], 2);
    await set(pits(0)[0], 1);
    await set(pits(0)[2], 5);
    await set($$('.big-pocket')[0], 20);
    await set($$('.big-pocket')[1], 20);
    await t.click($('#switch-turn'));
    eq('the turn can be switched while editing', result().textContent, 'Top player to move');
    await t.click($('#switch-turn'));
    await t.click($('#edit'));
    await settle();
    eq('Done plays from the edited board', [counts(0), counts(1), stores(), turn()], [[1, 0, 5, 0, 0, 0], [0, 0, 0, 0, 2, 0], [20, 20], 1]);
    check('and suggests a move for it: the only one, which goes again', ringed().join() === '10' && /you go again/.test(hint()), hint());
    check('the stores can\'t be tapped now, and the stones row is gone', $$('.big-pocket').every((b) => b.disabled) && $('#stones').hidden);
    await t.click(shadow('.undo'));
    await settle();
    eq('Undo brings back the board before the edit', [counts(0), counts(1), stores()], [[4, 4, 4, 4, 4, 4], [4, 4, 4, 4, 4, 4], [0, 0]]);
    const steps = () => JSON.parse(localStorage.getItem(KEY)).length;
    const before = steps();
    await t.click($('#edit'));
    await t.click($('#more')); await t.click($('#fewer'));
    await t.click($('#edit'));
    await settle();
    eq('Done with nothing changed adds no step', steps(), before);
    await t.click($('#edit'));
    for (const p of pits(1)) { await t.click(p); for (let k = 0; k < 4; k++) await t.click($('#fewer')); }
    await t.click($('#edit'));
    await tick(200);
    eq('a side set empty is a finished game: the rest go to the top store', [counts(0), stores(), result().textContent, over()], [[0, 0, 0, 0, 0, 0], [24, 0], 'Top player wins, 24 to 0!', true]);
    await t.click($('#edit'));
    await t.click($('#more'));
    await t.click(shadow('.undo'));
    await settle();
    check('Undo while editing drops the unfinished edit', !win.MancalaApp.editing && $('#edit').textContent === 'Edit board' && $('#stones').hidden);
  });

  await section('Undo, New Game and thinking', async () => {
    await load(null);
    await sow(1, 2);
    await sow(1, 5);
    await t.click(shadow('.undo'));
    await settle();
    eq('Undo takes back the last move', [counts(1), turn()], [[4, 4, 0, 5, 5, 5], 1]);
    await t.click(shadow('.reset'));
    await settle();
    eq('New Game sets the board up again', [counts(0), counts(1), stores()], [[4, 4, 4, 4, 4, 4], [4, 4, 4, 4, 4, 4], [0, 0]]);
    // Two quick moves: only the newest board's suggestion may show.
    await t.click(pits(1)[2]);
    await t.click(pits(1)[5]);
    await settle();
    await tick(600);
    check('quick taps never leave an old suggestion ringed', ringed().length === 1 && ringed()[0] < 6, ringed().join());
  });

  await section('Playing against MinnieMax', async () => {
    await load(null);
    eq('the control bar has a row for each player', [...shadow('.players').querySelectorAll('.player')].map((row) => [...row.querySelectorAll('button')].map((b) => b.textContent).join()), ['Manual,Low,Mid,High', 'Manual,Low,Mid,High']);
    await t.players('Manual', 'Mid');
    eq('Highlight best move is ticked, and not grayed out: it\'s for you, playing against MinnieMax', await t.highlight(), { on: true, grayed: false });
    check('so on your turn you still get the best move', await t.until(() => /ringed|highlighted|best move/i.test(t.$('#hint').textContent)));
    await t.highlight(false);
    check('playing it, no pit is ringed', !ringed().length);
    eq('the hint says how to move instead', hint(), 'Your move: tap one of your pits to sow its stones.');
    await t.click(pits(1)[0]);
    eq('your move sows as usual, and it\'s the top\'s turn', [counts(1), turn()], [[0, 5, 5, 5, 5, 4], 2]);
    check('on its turn the pits are MinnieMax\'s', $('.container').classList.contains('ai-turn'));
    eq('and the hint says it\'s choosing', hint(), 'MinnieMax is choosing the top player\'s move…');
    await t.click(pits(0)[0]);
    eq('so tapping one of its pits does nothing', counts(0), [4, 4, 4, 4, 4, 4]);
    check('Edit board and the turn button wait for it', $('#edit').disabled && $('#switch-turn').disabled);
    check('MinnieMax sows for the top by itself, extra turns and all', await until(() => turn() === 1 && !t.thinking() && counts(0).join() !== '4,4,4,4,4,4', { max: 20000 }), counts(0));
    check('then it\'s your turn, with no pit ringed', !$('.container').classList.contains('ai-turn') && !ringed().length);
    eq('every stone is still on the board', total(), 48);
    await t.click(shadow('.undo'));
    await tick(50);
    eq('Undo takes back your move and its reply', [counts(0), counts(1), turn()], [[4, 4, 4, 4, 4, 4], [4, 4, 4, 4, 4, 4], 1]);
    await t.players('Mid', 'Manual');
    check('switching sides mid-game: MinnieMax plays the bottom now, and moves', await until(() => turn() === 2 && !t.thinking(), { max: 20000 }), counts(1));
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
    check('and the board waits for it', await until(() => $('.container').classList.contains('ai-turn') && /^MinnieMax is choosing the (bottom|top) player's move…$/.test($('#hint').textContent), { max: 5000 }));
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
    await sow(1, 2);
    await load(undefined);
    eq('the game is still there after a reload', [counts(1), stores()], [[4, 4, 0, 5, 5, 5], [0, 1]]);
    await load('{not json');
    eq('a broken save starts fresh', [counts(1), stores()], [[4, 4, 4, 4, 4, 4], [0, 0]]);
    await load([{ state: { bigPockets: 'x' }, player: 1 }]);
    eq('a save from something else starts fresh too', [counts(0), turn(), ringed().length], [[4, 4, 4, 4, 4, 4], 1, 1]);
  });

  await section('Keyboard', async () => {
    await load(null);
    t.buttons('every pit is a button with a name', $$('.row > *'));
    t.buttons('and every store', $$('.big-pocket'));
    eq('a store says whose it is and how many stones', $$('.big-pocket')[1].getAttribute('aria-label'), 'Bottom store: 0 stones');
    eq('a pit says its side and how many stones', pits(1)[2].getAttribute('aria-label'), 'Bottom pit 3: 4 stones');
    await sow(1, 2);
    eq('and keeps count', [pits(1)[2].getAttribute('aria-label'), pits(1)[3].getAttribute('aria-label')], ['Bottom pit 3: 0 stones', 'Bottom pit 4: 5 stones']);
  });

  await section('A big screen', async () => {
    await t.wide(1440, async () => {
      const b = $('.board').getBoundingClientRect();
      check('the board sits in the middle', Math.abs((b.left + b.right) / 2 - 720) < 40, `${b.left} ${b.right}`);
      check('stores either side of the pits', $$('.big-pocket')[0].getBoundingClientRect().right <= pits(0)[0].getBoundingClientRect().left + 1);
    });
  });
});
