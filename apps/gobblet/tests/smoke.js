'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real controls.
   The saved game is put back afterwards. */
const KEY = 'gobbletgobblershelper';
HLSmoke.run({ key: [KEY, KEY + '-p1', KEY + '-p2', KEY + '-highlight', KEY + '-ai', KEY + '-effort'], note: 'The rules have their own suite: node tests/gobblet.test.js.' }, async (t) => {
  const { check, eq, section, tick, until, $, $$ } = t;
  let win, doc;
  async function load(history) {
    await t.load(history);
    ({ win, doc } = t);
    await settle();
  }
  /** Wait until the scores for the position shown are in (or the game is over, or the board is being edited). */
  const settle = () => until(() => win.GobbletApp && (win.GobbletApp.scores || win.GobbletApp.editing || $('#board').classList.contains('over') || yourTurn()));
  /** No best move to show (Highlight best move is off), and MinnieMax is done with its move? */
  const yourTurn = () => !win.GobbletApp.minnie.shouldShowBestMove() && !win.GobbletApp.minnie.isAiTurn() && !t.thinking();

  const squares = () => $$('#board .square');
  /** A square as "" or its pieces bottom first, like "o1b2", read from its label. */
  const sq = (i) => {
    const label = squares()[i].getAttribute('aria-label').split(': ')[1].split(',')[0];
    if (label === 'empty') return '';
    const parts = [label].concat((squares()[i].getAttribute('aria-label').match(/over (.*?)(,|$)/) || [, ''])[1].split(' and ').filter(Boolean)).reverse();
    return parts.map((p) => { const [size, color] = p.split(' '); return color[0] + { small: 1, medium: 2, large: 3 }[size]; }).join('');
  };
  const slots = (owner) => $$(`.hand[data-owner="${owner}"] .slot`);
  const inHand = (owner) => slots(owner).filter((s) => !s.classList.contains('used')).map((s) => Number(s.dataset.size));
  const slotOf = (owner, size) => slots(owner).find((s) => Number(s.dataset.size) === size && !s.classList.contains('used'));
  const status = () => $('#status').textContent;
  const hint = () => $('#hint').textContent;
  const shadow = (sel) => $('.minniemax').shadowRoot.querySelector(sel);
  const ghostAt = () => squares().findIndex((s) => s.querySelector('.ghost.is-suggested'));
  const ringedSlot = (owner) => slots(owner).find((s) => s.firstChild.classList.contains('is-suggested'));
  /** Pick up from hand (owner, size) or a square (number), then tap a square. */
  async function move(from, to) {
    await t.click(typeof from === 'number' ? squares()[from] : slotOf(from[0], from[1]));
    await t.click(squares()[to]);
    await settle();
  }
  /** A saved game: one position, given square by square ("o1b2", bottom first). */
  function saved(squareList, player = 1) {
    const b = Array(27).fill('.');
    squareList.forEach((s, i) => { for (let k = 0; k < s.length; k += 2) b[i * 3 + Number(s[k + 1]) - 1] = s[k]; });
    return [{ state: { b: b.join(''), w: '' }, player }];
  }

  /* ------------------------------------------------------------------ */

  await load(null);

  await section('A new game', async () => {
    eq('an empty 3 × 3 board', squares().map((_, i) => sq(i)).join(''), '');
    eq('orange to move', status(), 'Orange to move');
    eq('both hands full: two of each size', [inHand('o'), inHand('b')], [[3, 3, 2, 2, 1, 1], [3, 3, 2, 2, 1, 1]]);
    check('a piece in orange\'s hand is ringed', !!ringedSlot('o') && !ringedSlot('b'));
    check('and the square it goes to', ghostAt() >= 0 && squares()[ghostAt()].getAttribute('aria-label').includes('best move'));
    check('the hint says how far it looked', /^Best move, looking \d+ moves ahead: the ringed piece to the ringed square\.$/.test(hint()), hint());
    eq('both rows on Manual to start', await t.players(), ['Manual', 'Manual']);
    check('only orange\'s pieces can be picked up', slots('o').every((s) => !s.disabled) && slots('b').every((s) => s.disabled));
    eq('the turn button offers blue', $('#switch-turn').textContent, 'Blue\'s turn instead');
    t.buttons('every square and piece is a button', [...squares(), ...slots('o'), ...slots('b')]);
    t.fitsPhone();
  });

  await section('Picking up and putting down', async () => {
    await t.click(slotOf('o', 1));
    check('a tap picks a piece up', slotOf('o', 1).classList.contains('picked'));
    eq('the hint says what\'s next', hint(), 'Now tap a square for it. Tap it again to put it back.');
    eq('every empty square can take it', squares().filter((s) => s.classList.contains('target')).length, 9);
    await t.click(slotOf('o', 1));
    check('a second tap puts it back', !$$('.slot.picked').length && !$$('.square.target').length);
    await move(['o', 1], 0);
    eq('a piece from hand goes on the square', [sq(0), inHand('o')], ['o1', [3, 3, 2, 2, 1]]);
    eq('then it\'s blue\'s turn', status(), 'Blue to move');
    await move(['b', 2], 0);
    eq('a bigger piece covers a smaller one', sq(0), 'o1b2');
    check('and what it hides shows in the corner', squares()[0].querySelectorAll('.under .hl-dot').length === 1);
    await t.click(slotOf('o', 1));
    await t.click(squares()[0]);
    await tick(20);
    eq('a small piece can\'t go over a medium', sq(0), 'o1b2');
    await t.click(squares()[0]);
    await tick(20);
    eq('and orange can\'t pick up blue\'s piece', $$('.square.picked').length, 0);
    await move(['o', 3], 4);
    await move(0, 8);
    eq('blue moves its piece, showing the one it hid', [sq(0), sq(8)], ['o1', 'b2']);
    await t.click(shadow('.undo'));
    await settle();
    eq('Undo takes back the move', [sq(0), sq(8)], ['o1b2', '']);
    await t.click(shadow('.reset'));
    await settle();
    eq('New Game clears the board and fills the hands', [squares().map((_, i) => sq(i)).join(''), inHand('o').length, inHand('b').length], ['', 6, 6]);
  });

  await section('Winning and losing', async () => {
    await load(saved(['o2', 'o2', '', 'b2', 'b2', '', '', '', '']));
    eq('orange can win now', [ghostAt(), hint()], [2, 'Orange wins with the ringed move.']);
    await load(saved(['o2', 'o2', '', 'b1', '', '', '', '', ''], 2));
    check('blue blocks', [2, 0, 1].includes(ghostAt()), ghostAt());
    await load(saved(['b2', 'b3', 'o1', '', 'o3', '', '', '', ''], 2));
    eq('blue wins by covering a smaller piece', ghostAt(), 2);
    await move(['b', 2], 2);
    eq('three in a row wins', status(), 'Blue wins!');
    check('the line is marked', squares().filter((s) => s.querySelector('.piece.is-won')).length === 3);
    check('and nothing more can be played', squares().every((s) => s.disabled) && slots('o').every((s) => s.disabled));
    eq('the hint says what\'s next', hint(), 'Undo a move, edit the board or start a new game below.');
    // Blue's medium at 2 hides orange's third piece: lifting it off the line shows orange's line.
    await load(saved(['o1', 'o2', 'o1b2', '', 'b3', '', '', '', ''], 2));
    check('blue isn\'t told to lift the piece that hides orange\'s line', !squares()[2].querySelector('.piece.is-suggested'));
    await move(2, 6);
    eq('lifting it anyway hands orange the win', status(), 'Orange wins!');
  });

  await section('Keyboard', async () => {
    await load(null);
    squares()[0].focus();
    await t.key(squares()[0], 'ArrowRight');
    eq('arrows move across the board', squares().indexOf(doc.activeElement), 1);
    await t.key(doc.activeElement, 'ArrowDown');
    eq('and down', squares().indexOf(doc.activeElement), 4);
  });

  await section('Switching turns', async () => {
    await load(saved(['o2', 'o2', '', 'b2', 'b2', '', '', '', '']));
    await t.click($('#switch-turn'));
    await settle();
    eq('the other player moves instead', [status(), ghostAt()], ['Blue to move', 5]);
    check('and only their pieces can be picked up', slots('b').some((s) => !s.disabled) && slots('o').every((s) => s.disabled));
    eq('and it\'s saved', JSON.parse(localStorage.getItem(KEY)).slice(-1)[0].player, 2);
  });

  await section('Editing the board', async () => {
    await load(null);
    await t.click($('#edit'));
    await tick(20);
    check('Edit board turns into Done, and Clear shows', $('#edit').textContent === 'Done' && !$('#clear').hidden);
    check('both hands can be used', slots('o').every((s) => !s.disabled) && slots('b').every((s) => !s.disabled));
    await t.click(slotOf('b', 1)); await t.click(squares()[0]);
    await t.click(slotOf('o', 3)); await t.click(squares()[0]);
    eq('pieces go where they\'re put, covering smaller ones', sq(0), 'b1o3');
    await t.click(squares()[0]);
    eq('a tap with nothing picked up takes the top piece off', [sq(0), inHand('o')], ['b1', [3, 3, 2, 2, 1, 1]]);
    check('nothing is suggested while editing', ghostAt() === -1);
    await t.click($('#clear'));
    eq('Clear empties it', squares().map((_, i) => sq(i)).join(''), '');
    for (const [owner, size, to] of [['o', 2, 0], ['o', 2, 1], ['b', 2, 3], ['b', 2, 4]]) { await t.click(slotOf(owner, size)); await t.click(squares()[to]); }
    await t.click($('#edit'));
    await settle();
    eq('Done plays from the edited board', [sq(0), sq(1), status(), ghostAt()], ['o2', 'o2', 'Orange to move', 2]);
    await t.click(shadow('.undo'));
    await settle();
    eq('Undo brings back the board before the edit', squares().map((_, i) => sq(i)).join(''), '');
  });

  await section('Playing against MinnieMax', async () => {
    await load(null);
    eq('the control bar has a row for each player', [...shadow('.players').querySelectorAll('.player')].map((row) => [...row.querySelectorAll('button')].map((b) => b.textContent).join()), ['Manual,Low,Mid,High', 'Manual,Low,Mid,High']);
    await t.players('Manual', 'Mid');
    eq('Highlight best move is ticked, and not grayed out: it\'s for you, playing against MinnieMax', await t.highlight(), { on: true, grayed: false });
    check('so on your turn you still get the best move', await t.until(() => /ringed|highlighted|best move/i.test(t.$('#hint').textContent)));
    await t.highlight(false);
    eq('playing it, nothing is ringed, and the hint says how to move', [ghostAt(), !!ringedSlot('o'), hint()], [-1, false, 'Your move: tap a piece in your hand or on the board, then where it goes.']);
    await t.click(slotOf('o', 3)); await t.click(squares()[4]);
    eq('after your move, MinnieMax says it\'s choosing', hint(), 'MinnieMax is choosing Blue\'s move…');
    check('the board, both hands and Edit board wait for it', squares().every((s) => s.disabled) && slots('b').every((s) => s.disabled) && $('#edit').disabled);
    check('MinnieMax plays blue by itself', await until(() => inHand('b').length === 5 && yourTurn(), { max: 15000 }), inHand('b'));
    eq('then it\'s your move again, with no advice', [status(), ghostAt()], ['Orange to move', -1]);
    await t.click(shadow('.undo'));
    await settle();
    eq('Undo takes back your move and its reply', [inHand('o').length, inHand('b').length], [6, 6]);
    await t.players('Mid', 'Manual');
    check('the orb lights in the P1 row, not the P2 row', await until(() => t.thinking(1), { max: 2000 }) && !t.thinking(2));
    check('switching sides mid-game: MinnieMax plays orange now, and moves', await until(() => inHand('o').length === 5 && yourTurn(), { max: 15000 }), inHand('o'));
    eq('and it\'s your move as blue', status(), 'Blue to move');
    // Orange can win by covering blue's small piece at 2.
    await load(saved(['o2', 'o3', 'b1', '', 'b3', '', '', '', ''], 2));
    await move(['b', 1], 8);
    check('MinnieMax takes a win when it has one', await until(() => status() === 'Orange wins!', { max: 15000 }), status());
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
    check('and the board waits for it', await until(() => $$('#board button').every((s) => s.disabled) && $('#edit').disabled, { max: 5000 }));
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
    /* Two players moving the same pieces back and forth, until a position comes up a third time. */
    const loop = [{"state":{"b":"...........................","w":""},"player":1},{"state":{"b":"..............o............","w":""},"player":2},{"state":{"b":"........b.....o............","w":""},"player":1},{"state":{"b":"..o.....b..................","w":""},"player":2},{"state":{"b":"..o.................b......","w":""},"player":1},{"state":{"b":"..............o.....b......","w":""},"player":2},{"state":{"b":"........b.....o............","w":""},"player":1},{"state":{"b":"..o.....b..................","w":""},"player":2},{"state":{"b":"..o.................b......","w":""},"player":1},{"state":{"b":"..............o.....b......","w":""},"player":2},{"state":{"b":"........b.....o............","w":""},"player":1}];
    const steps = () => JSON.parse(win.localStorage.getItem(KEY) || '[]').length;
    await load(loop.slice(0, -1));
    check('one move before, nothing is over and a move is suggested', status() !== 'A draw: the same position came up three times.' && !$('#board').classList.contains('over') && win.GobbletApp.scores.length > 0, status());
    await t.players('Mid', 'Mid');
    check('watching from there, MinnieMax plays on instead of making it a draw', await until(() => steps() >= loop.length, { max: 15000 }) && status() !== 'A draw: the same position came up three times.', status());
    await t.players('Manual', 'Manual');
    await load(loop);
    eq('the same position a third time is a draw', status(), 'A draw: the same position came up three times.');
    eq('with no suggestion', [ghostAt(), !!ringedSlot('o'), !!ringedSlot('b')], [-1, false, false]);
    check('and no square or piece in hand can be picked', squares().every((s) => s.disabled) && slots('o').concat(slots('b')).every((s) => s.disabled));
    await t.players('Mid', 'Mid');
    await tick(2500);
    eq('MinnieMax on both sides doesn\'t play on', steps(), loop.length);
    await t.players('Manual', 'Manual');
  });

  await section('Saved games', async () => {
    await load(null);
    await move(['o', 3], 4);
    await load(undefined);
    eq('the game is still there after a reload', [sq(4), status()], ['o3', 'Blue to move']);
    await load('{not json');
    eq('a broken save starts fresh', [squares().map((_, i) => sq(i)).join(''), status()], ['', 'Orange to move']);
    await load([{ state: { b: 'o'.repeat(27) }, player: 9 }]);
    eq('an impossible save is cleaned up', [squares().map((_, i) => sq(i)).join(''), status()], ['', 'Orange to move']);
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
