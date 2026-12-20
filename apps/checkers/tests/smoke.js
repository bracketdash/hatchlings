'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real controls.
   The saved game is put back afterwards. */
const KEY = 'checkershelper';
HLSmoke.run({ key: [KEY, KEY + '-p1', KEY + '-p2', KEY + '-highlight'], note: 'The rules have their own suite: node tests/checkers.test.js.' }, async (t) => {
  const { check, eq, section, tick, until, $, $$ } = t;
  let win, doc;
  async function load(history) {
    await t.load(history);
    ({ win, doc } = t);
    await settle();
  }
  const settle = () => until(() => win.CheckersApp && (win.CheckersApp.scores || win.CheckersApp.editing || $('#board').classList.contains('over') || yourTurn()));
  const yourTurn = () => !win.CheckersApp.minnie.shouldShowBestMove() && !win.CheckersApp.minnie.isAiTurn() && !t.thinking();

  const squares = () => $$('#board .square');
  const pieceAt = (i) => {
    const s = squares()[i];
    const d = s.firstChild;
    if (s.classList.contains('empty')) return '.';
    const side = d.classList.contains('hl-dot--red') ? 'r' : 'b';
    return d.querySelector('svg') ? side.toUpperCase() : side;
  };
  const board = () => squares().map((_, i) => pieceAt(i)).join('');
  const count = (s) => board().split('').filter((p) => p.toLowerCase() === s).length;
  const ringed = () => squares().findIndex((s) => !s.classList.contains('empty') && s.firstChild.classList.contains('is-suggested'));
  const ghost = () => squares().findIndex((s) => s.classList.contains('empty') && s.firstChild.classList.contains('is-suggested'));
  const status = () => $('#status').textContent;
  const hint = () => $('#hint').textContent;
  const shadow = (sel) => $('.minniemax').shadowRoot.querySelector(sel);
  const sq = (r, c) => r * 8 + c;
  async function move(...path) {
    for (const i of path) { await t.click(squares()[i]); await tick(10); }
    await settle();
  }
  /** A saved game: one position from pieces { "r,c": piece }. */
  const saved = (pieces, player = 1) => {
    const b = '.'.repeat(64).split('');
    for (const [rc, p] of Object.entries(pieces)) { const [r, c] = rc.split(',').map(Number); b[r * 8 + c] = p; }
    return [{ state: { b: b.join(''), q: 0, w: '', d: false }, player }];
  };

  /* ------------------------------------------------------------------ */

  await load(null);

  await section('A new game', async () => {
    eq('an 8 × 8 board with 12 pieces each', [squares().length, count('b'), count('r')], [64, 12, 12]);
    eq('black to move', status(), 'Black to move');
    check('a black piece is ringed, with a faint one where it goes', ringed() >= 40 && ghost() >= 0 && ghost() < ringed());
    check('the hint says how far it looked', /^Best move, looking \d+ moves ahead: the ringed piece to the faint one\.$/.test(hint()), hint());
    check('only pieces that can move can be tapped', squares().filter((s) => !s.disabled).length === 4);
    eq('both rows on Manual to start', await t.players(), ['Manual', 'Manual']);
    t.buttons('every square is a button', squares());
    t.fitsPhone();
  });

  await section('Moving', async () => {
    await t.click(squares()[sq(5, 2)]);
    await tick(20);
    check('a tap picks a piece and marks where it can go', squares()[sq(5, 2)].classList.contains('is-picked') && $$('#board .target').length === 2);
    eq('the hint says what next', hint(), 'Tap where to move it, or another piece.');
    await t.click(squares()[sq(5, 4)]);
    await tick(20);
    check('a tap on another piece picks that one instead', squares()[sq(5, 4)].classList.contains('is-picked') && !squares()[sq(5, 2)].classList.contains('is-picked'));
    await move(sq(4, 3));
    eq('a tap on a marked square moves it there', [pieceAt(sq(4, 3)), pieceAt(sq(5, 4))], ['b', '.']);
    eq('red to move', status(), 'Red to move');
    await t.click(shadow('.undo'));
    await settle();
    eq('Undo takes it back', [pieceAt(sq(5, 4)), status()], ['b', 'Black to move']);
  });

  await section('Jumping', async () => {
    await load(saved({ '5,2': 'b', '4,3': 'r', '6,7': 'b', '0,1': 'r' }));
    eq('a jump is compulsory: only the jumping piece can be tapped', squares().filter((s) => !s.disabled).map((s) => Number(s.dataset.i)), [sq(5, 2)]);
    await move(sq(5, 2), sq(3, 4));
    eq('the jump takes the piece', [pieceAt(sq(3, 4)), pieceAt(sq(4, 3))], ['b', '.']);
    await load(saved({ '7,0': 'b', '6,1': 'r', '4,3': 'r', '0,7': 'r' }));
    await move(sq(7, 0), sq(5, 2));
    eq('partway through a chain, the piece waits on its landing', [pieceAt(sq(5, 2)), pieceAt(sq(7, 0))], ['b', '.']);
    check('with what it jumped faded', squares()[sq(6, 1)].classList.contains('jumped'));
    eq('and the hint says to keep going', hint(), 'Keep jumping: tap where to land next.');
    await t.click(squares()[sq(6, 7)]);
    await tick(20);
    check('it can\'t stop or switch pieces partway', pieceAt(sq(5, 2)) === 'b' && win.CheckersApp.picked.length === 2);
    await move(sq(3, 4));
    eq('the second jump finishes the move', [pieceAt(sq(3, 4)), count('r')], ['b', 1]);
  });

  await section('Kings', async () => {
    await load(saved({ '1,2': 'b', '7,0': 'R' }));
    await move(sq(1, 2), sq(0, 1));
    eq('a man reaching the far row is crowned', pieceAt(sq(0, 1)), 'B');
    check('and shows a crown', !!squares()[sq(0, 1)].querySelector('svg'));
  });

  await section('Winning and drawing', async () => {
    await load(saved({ '5,2': 'b', '4,3': 'r' }));
    eq('a win is pointed out', hint(), 'Black wins by moving the ringed piece to the faint one.');
    await move(sq(5, 2), sq(3, 4));
    eq('taking the last piece wins', status(), 'Black wins!');
    check('and nothing more can be played', squares().every((s) => s.disabled));
    eq('the hint says what\'s next', hint(), 'Undo a move, edit the board or start a new game below.');
    await load([{ state: { b: '.'.repeat(64).replace(/^(.{35})./, '$1B').replace(/^(.{1})./, '$1R'), q: 80, w: '', d: true }, player: 1 }]);
    eq('a drawn game says why', status(), 'A draw: 40 moves each with no jump and no man moving.');
  });

  await section('Switching turns', async () => {
    await load(null);
    await t.click($('#switch-turn'));
    await settle();
    eq('the other player moves instead', status(), 'Red to move');
    eq('and it\'s saved', JSON.parse(localStorage.getItem(KEY)).slice(-1)[0].player, 2);
  });

  await section('Editing the board', async () => {
    await load(null);
    await t.click($('#edit'));
    await tick(20);
    check('Edit board turns into Done, and Clear shows', $('#edit').textContent === 'Done' && !$('#clear').hidden);
    await t.click($('#clear'));
    eq('Clear empties it', board(), '.'.repeat(64));
    const i = sq(4, 3);
    const seen = [];
    for (let k = 0; k < 5; k++) { await t.click(squares()[i]); seen.push(pieceAt(i)); }
    eq('a tap goes through black, black king, red, red king, empty', seen, ['b', 'B', 'r', 'R', '.']);
    check('light squares can\'t be changed', squares()[0].disabled);
    await t.click(squares()[sq(5, 2)]);
    await t.click(squares()[sq(4, 3)]); await t.click(squares()[sq(4, 3)]); await t.click(squares()[sq(4, 3)]);
    await t.click($('#edit'));
    await settle();
    eq('Done plays from the edited board', [count('b'), count('r'), ringed()], [1, 1, sq(5, 2)]);
    await t.click(shadow('.undo'));
    await settle();
    eq('Undo brings back the board before the edit', [count('b'), count('r')], [12, 12]);
  });

  await section('Keyboard', async () => {
    await load(null);
    const focused = () => squares().indexOf(doc.activeElement);
    squares()[sq(5, 0)].focus();
    await t.key(squares()[sq(5, 0)], 'ArrowRight');
    eq('right goes to the next piece that can move', focused(), sq(5, 2));
    await t.click(doc.activeElement);
    await tick(20);
    check('once picked, the squares it can move to take Tab', [sq(4, 1), sq(4, 3)].every((i) => squares()[i].tabIndex === 0 && !squares()[i].disabled));
    squares()[sq(4, 3)].focus();
    await t.click(doc.activeElement);
    await settle();
    eq('and a press there moves it', pieceAt(sq(4, 3)), 'b');
  });

  await section('Playing against MinnieMax', async () => {
    await load(null);
    await t.players('Manual', 'Mid');
    await t.highlight(false);
    eq('playing it, nothing is ringed, and the hint says how to move', [ringed(), hint()], [-1, 'Your move: tap a piece, then where to move it.']);
    await move(sq(5, 2), sq(4, 3));
    check('MinnieMax answers by itself', await until(() => status() === 'Black to move' && yourTurn(), { max: 15000 }), status());
    eq('a red piece has moved', board().slice(0, 24).replace(/\./g, '').length + board().slice(24, 40).replace(/\./g, '').length, 13);
    await t.click(shadow('.undo'));
    await settle();
    eq('Undo takes back your move and its reply', [count('b'), pieceAt(sq(5, 2))], [12, 'b']);
    await t.players('Manual', 'Manual');
    await t.highlight(true);
  });

  await section('Watching MinnieMax play itself', async () => {
    await load(saved({ '5,0': 'b', '6,1': 'b', '2,5': 'r', '1,6': 'r' }));
    await t.players('Low', 'Low');
    eq('Highlight best move is grayed out', await t.highlight(), { on: true, grayed: true });
    const steps = () => JSON.parse(win.localStorage.getItem(KEY) || '[]').length;
    check('it plays both sides', await until(() => steps() >= 3, { max: 20000 }), steps());
    await t.players('Manual', 'Manual');
  });

  await section('Saved games', async () => {
    await load(null);
    await move(sq(5, 2), sq(4, 3));
    await load(undefined);
    eq('the game is still there after a reload', [pieceAt(sq(4, 3)), status()], ['b', 'Red to move']);
    await load('{not json');
    eq('a broken save starts fresh', [count('b'), status()], [12, 'Black to move']);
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
