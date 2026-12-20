'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real controls.
   The saved game is put back afterwards. */
const KEY = 'gomokuhelper';
HLSmoke.run({ key: [KEY, KEY + '-p1', KEY + '-p2', KEY + '-highlight'], note: 'The rules have their own suite: node tests/gomoku.test.js.' }, async (t) => {
  const { check, eq, section, tick, until, $, $$ } = t;
  let win, doc;
  async function load(history) {
    await t.load(history);
    ({ win, doc } = t);
    await settle();
  }
  const settle = () => until(() => win.GomokuApp && (win.GomokuApp.scores || win.GomokuApp.editing || $('#board').classList.contains('over') || yourTurn()));
  const yourTurn = () => !win.GomokuApp.minnie.shouldShowBestMove() && !win.GomokuApp.minnie.isAiTurn() && !t.thinking();

  const points = () => $$('#board .point');
  const stoneAt = (i) => {
    const p = points()[i];
    if (p.classList.contains('empty')) return '.';
    return p.firstChild.classList.contains('hl-dot--light') ? 'o' : 'x';
  };
  const board = () => points().map((_, i) => stoneAt(i)).join('');
  const stones = () => board().replace(/\./g, '').length;
  const ringed = () => points().findIndex((p) => p.firstChild.classList.contains('is-suggested'));
  const status = () => $('#status').textContent;
  const hint = () => $('#hint').textContent;
  const shadow = (sel) => $('.minniemax').shadowRoot.querySelector(sel);
  const at = (r, c) => r * 15 + c;
  async function tap(...is) {
    for (const i of is) { await t.click(points()[i]); await settle(); }
  }
  /** A saved game: stones { x: [[r, c]...], o: [...] }. */
  const saved = ({ x = [], o = [] }, player = 1, exact = false) => {
    const b = '.'.repeat(225).split('');
    x.forEach(([r, c]) => (b[at(r, c)] = 'x'));
    o.forEach(([r, c]) => (b[at(r, c)] = 'o'));
    return [{ state: { b: b.join(''), exact, w: '', m: -1 }, player }];
  };

  /* ------------------------------------------------------------------ */

  await load(null);

  await section('A new game', async () => {
    eq('a 15 × 15 board, empty', [points().length, board()], [225, '.'.repeat(225)]);
    eq('black to move', status(), 'Black to move');
    eq('the middle point is ringed', ringed(), at(7, 7));
    check('the hint says how far it looked', /^Best move, looking \d+ moves ahead: the ringed point\.$/.test(hint()), hint());
    eq('five or more wins, to start', $('#exact').checked, false);
    eq('the star points are marked', $$('#board .star').length, 5);
    eq('both rows on Manual to start', await t.players(), ['Manual', 'Manual']);
    t.buttons('every point is a button', points());
    t.fitsPhone();
  });

  await section('Playing', async () => {
    await tap(at(7, 7));
    eq('a tap places a black stone', stoneAt(at(7, 7)), 'x');
    check('marked as the last move', points()[at(7, 7)].classList.contains('last'));
    eq('then white is to move', status(), 'White to move');
    check('the ringed point is next to it', Math.abs(Math.floor(ringed() / 15) - 7) <= 2 && Math.abs((ringed() % 15) - 7) <= 2, ringed());
    await tap(at(6, 6));
    eq('a white stone', stoneAt(at(6, 6)), 'o');
    check('and the last-move mark moves to it', points()[at(6, 6)].classList.contains('last') && !points()[at(7, 7)].classList.contains('last'));
    check('a taken point can\'t be tapped', points()[at(7, 7)].disabled);
    await t.click(shadow('.undo'));
    await settle();
    eq('Undo takes back the last move', [stones(), status()], [1, 'White to move']);
  });

  await section('Winning', async () => {
    const four = { x: [[7, 3], [7, 4], [7, 5], [7, 6]], o: [[6, 3], [6, 4], [6, 5], [0, 0]] };
    await load(saved(four));
    check('black can win now', [at(7, 2), at(7, 7)].includes(ringed()) && hint() === 'Black wins with the ringed point.', hint());
    await load(saved(four, 2));
    check('white must block', [at(7, 2), at(7, 7)].includes(ringed()), ringed());
    await load(saved(four));
    await tap(at(7, 7));
    eq('five in a row wins', status(), 'Black wins!');
    eq('the five are marked', points().filter((p) => p.firstChild.classList.contains('is-won')).length, 5);
    check('and nothing more can be played', points().every((p) => p.disabled));
    eq('the hint says what\'s next', hint(), 'Undo a move, edit the board or start a new game below.');
  });

  await section('Only exactly five', async () => {
    await load(saved({ x: [[7, 1], [7, 2], [7, 3], [7, 5], [7, 6]], o: [[0, 0], [0, 2], [0, 4], [0, 6]] }));
    await tap(at(7, 4));
    eq('normally, six in a row wins', status(), 'Black wins!');
    await load(null);
    await t.click($('#exact'));
    await settle();
    eq('the switch starts a new game with the rule', [$('#exact').checked, stones()], [true, 0]);
    await load(saved({ x: [[7, 1], [7, 2], [7, 3], [7, 5], [7, 6]], o: [[0, 0], [0, 2], [0, 4], [0, 6]] }, 1, true));
    await tap(at(7, 4));
    eq('with it on, six in a row doesn\'t', status(), 'White to move');
    await t.click(shadow('.reset'));
    await settle();
    eq('New Game keeps the rule', $('#exact').checked, true);
    await load(null);
    await t.click($('#exact'));
    await settle();
  });

  await section('Keyboard', async () => {
    await load(saved({ x: [[7, 8]] }, 2));
    const focused = () => points().indexOf(doc.activeElement);
    points()[at(7, 7)].focus();
    await t.key(points()[at(7, 7)], 'ArrowRight');
    eq('right skips the taken point', focused(), at(7, 9));
    await t.key(doc.activeElement, 'ArrowDown');
    eq('down goes to the next row', focused(), at(8, 9));
    await t.click(doc.activeElement);
    await settle();
    eq('and a press plays there', stoneAt(at(8, 9)), 'o');
  });

  await section('Switching turns', async () => {
    await load(null);
    await t.click($('#switch-turn'));
    await settle();
    eq('the other player moves instead', status(), 'White to move');
    eq('and it\'s saved', JSON.parse(localStorage.getItem(KEY)).slice(-1)[0].player, 2);
  });

  await section('Editing the board', async () => {
    await load(null);
    await t.click($('#edit'));
    await tick(20);
    check('Edit board turns into Done, and Clear shows', $('#edit').textContent === 'Done' && !$('#clear').hidden);
    const seen = [];
    for (let k = 0; k < 3; k++) { await t.click(points()[0]); seen.push(stoneAt(0)); }
    eq('a tap goes through black, white, empty', seen, ['x', 'o', '.']);
    for (const c of [0, 1, 2, 3]) await t.click(points()[at(5, c)]);
    await t.click($('#edit'));
    await settle();
    eq('Done plays from the edited board', [stones(), ringed()], [4, at(5, 4)]);
    await t.click(shadow('.undo'));
    await settle();
    eq('Undo brings back the board before the edit', stones(), 0);
  });

  await section('Playing against MinnieMax', async () => {
    await load(null);
    await t.players('Manual', 'Mid');
    await t.highlight(false);
    eq('playing it, nothing is ringed, and the hint says how to move', [ringed(), hint()], [-1, 'Your move: tap a point to place a stone.']);
    await t.click(points()[at(7, 7)]);
    eq('after your move, MinnieMax says it\'s choosing', hint(), 'MinnieMax is choosing White\'s move…');
    check('MinnieMax answers by itself', await until(() => stones() === 2 && yourTurn(), { max: 15000 }), stones());
    await load(saved({ x: [[0, 0], [0, 2], [2, 2], [3, 9]], o: [[7, 3], [7, 4], [7, 5], [7, 6]] }, 1));
    await t.click(points()[at(14, 14)]);
    check('MinnieMax takes a win when it has one', await until(() => status() === 'White wins!', { max: 15000 }), status());
    await t.players('Manual', 'Manual');
    await t.highlight(true);
  });

  await section('Watching MinnieMax play itself', async () => {
    await load(null);
    await t.players('Low', 'Low');
    eq('Highlight best move is grayed out', await t.highlight(), { on: true, grayed: true });
    check('it plays both sides', await until(() => stones() >= 3, { max: 20000 }), stones());
    await t.players('Manual', 'Manual');
  });

  await section('Saved games', async () => {
    await load(null);
    await tap(at(7, 7), at(6, 6));
    await load(undefined);
    eq('the game is still there after a reload', [stoneAt(at(7, 7)), stoneAt(at(6, 6)), status()], ['x', 'o', 'Black to move']);
    await load('{not json');
    eq('a broken save starts fresh', [stones(), status()], [0, 'Black to move']);
  });

  await section('A big screen', async () => {
    await load(null);
    await t.wide(1440, async () => {
      const b = $('#board').getBoundingClientRect();
      check('the board stays square', Math.abs(b.width - b.height) < 2, [b.width, b.height]);
      check('and sits in the middle of its pane', b.left > 100);
    });
  });
});
