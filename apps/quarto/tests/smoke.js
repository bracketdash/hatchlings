'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real controls.
   The saved game is put back afterwards. Each turn has two steps: one player
   gives a piece from the pool, the other places it on the board. */
const KEY = 'quartohelper';
HLSmoke.run({ key: [KEY, KEY + '-p1', KEY + '-p2', KEY + '-highlight', KEY + '-ai', KEY + '-effort'], note: 'The rules have their own suite: node tests/rules.test.js.' }, async (t) => {
  const { check, eq, section, tick, until, $, $$ } = t;
  let win, doc;
  async function load(history) {
    await t.load(history);
    ({ win, doc } = t);
    await settle();
  }
  const settle = () => until(() => $$('.suggested').length > 0 || (playing() && !t.thinking()), { max: 15000 });
  /** No suggestion to wait for: playing against MinnieMax, or Highlight best move unticked? */
  const playing = () => $('.minniemax').shadowRoot.querySelector('.player [aria-pressed="true"]:not([data-side="manual"])') !== null || !$('.minniemax').shadowRoot.querySelector('.highlight input').checked;
  const aiTurn = () => $('.container').classList.contains('ai-turn');
  const placed = () => board().join(' ').split(' ').filter((c) => c !== 'e').length;

  // Pieces as the app names them: size (l/b), color (l lime / o orange), fill (s/h), shape (s/c).
  const ALL = [['llhs', 'llsc', 'lohs', 'losc'], ['llss', 'llhc', 'loss', 'lohc'], ['blhs', 'blsc', 'bohs', 'bosc'], ['blss', 'blhc', 'boss', 'bohc']];
  const square = (r, c) => $$('.board .row')[r].children[c];
  const poolPiece = (r, c) => $$('.pool .row')[r].children[c];
  /** What a cell shows, as a piece code, or e. */
  function code(el) {
    const k = el.classList;
    if (k.contains('empty')) return 'e';
    return (k.contains('little') ? 'l' : 'b') + (k.contains('lime') ? 'l' : 'o') + (k.contains('solid') ? 's' : 'h') + (k.contains('square') ? 's' : 'c');
  }
  const board = () => $$('.board .row').map((row) => [...row.children].map(code).join(' '));
  const poolLeft = () => $$('.pool .row > *').filter((el) => !el.classList.contains('empty')).length;
  const step = () => ($('.container').classList.contains('mode-placing') ? 'placing' : 'selecting');
  const shown = () => $('#hint').textContent;
  const status = () => $('#status').textContent;
  const won = () => $$('.board .row > *').filter((el) => el.classList.contains('is-won')).map((el) => $$('.board .row').indexOf(el.parentNode) + ',' + [...el.parentNode.children].indexOf(el));
  const suggested = () => $$('.suggested').map((el) => (el.closest('.board') ? 'board' : 'pool'));
  const shadow = (sel) => $('.minniemax').shadowRoot.querySelector(sel);
  const saved = (rows, selectedPiece = null) => [{ state: { board: rows.map((r) => r.split(' ')), selectedPiece }, player: 1 }];
  const E = 'e e e e';
  async function give(r, c) { await t.click(poolPiece(r, c)); await settle(); }
  async function put(r, c) { await t.click(square(r, c)); await settle(); }

  /* ------------------------------------------------------------------ */

  await load(null);

  await section('A new game', async () => {
    eq('an empty board', board(), [E, E, E, E]);
    eq('all 16 pieces in the pool', poolLeft(), 16);
    check('and each is different', new Set($$('.pool .row > *').map(code)).size === 16);
    eq('first, a piece is given', step(), 'selecting');
    eq('the line over the board says whose step it is', status(), 'Player 1 to give a piece');
    eq('and the hint under it says what to do', shown(), 'Tap the piece you\'ve been given (or are giving). The ringed piece is the best one to hand over.');
    eq('a piece is ringed to give', suggested(), ['pool']);
    eq('both rows on Manual to start', await t.players(), ['Manual', 'Manual']);
    t.fitsPhone();
  });

  await section('Giving and placing', async () => {
    await put(0, 0);
    eq('the board waits until a piece is given', board(), [E, E, E, E]);
    await give(0, 0);
    check('a tapped piece is picked', poolPiece(0, 0).classList.contains('selected'));
    eq('then it\'s placing, by the other player', [step(), status(), shown()], ['placing', 'Player 2 to place the piece', 'Now tap a square to place it. The ringed square is the best spot.']);
    eq('and a square is ringed', suggested(), ['board']);
    await give(3, 3);
    check('tapping another piece changes which one', poolPiece(3, 3).classList.contains('selected') && !poolPiece(0, 0).classList.contains('selected'));
    eq('still placing', step(), 'placing');
    await put(1, 2);
    eq('the piece goes on the board', board(), [E, 'e e bohc e', E, E]);
    check('and leaves the pool', poolPiece(3, 3).classList.contains('empty') && poolLeft() === 15);
    eq('then the next piece is given', [step(), suggested()], ['selecting', ['pool']]);
    await t.click(poolPiece(3, 3));
    eq('a piece on the board can\'t be given again', step(), 'selecting');
    await give(0, 1);
    await put(1, 2);
    eq('a taken square can\'t be used', board()[1], 'e e bohc e');
  });

  await section('Quarto', async () => {
    // Three little pieces in the top row, and a fourth little one to place.
    await load(saved(['llhs llsc lohs e', E, E, E], [0, 3]));
    eq('placing: the winning square is ringed', [step(), $$('.board .suggested').map((el) => [...el.parentNode.children].indexOf(el) + ',' + $$('.board .row').indexOf(el.parentNode))], ['placing', ['3,0']]);
    await t.click(square(0, 3));
    await tick(300);
    eq('four in a row sharing a trait', board()[0], 'llhs llsc lohs losc');
    check('ends the game: nothing is ringed', $$('.suggested').length === 0);
    eq('the line over the board says who won', [status(), $('#status').classList.contains('is-over'), shown()], ['Player 1 wins!', true, 'Undo a move, edit the board or start a new game.']);
    eq('and the winning four are ringed', won(), ['0,0', '0,1', '0,2', '0,3']);
    await t.click(poolPiece(2, 2));
    eq('and no more pieces can be given', step(), 'selecting');
    check('the pool is off for the keyboard too', $$('.pool .row > *').every((el) => el.disabled));
    await t.click(shadow('.undo'));
    await settle();
    eq('Undo takes the winning piece back, and the rings go', [step(), won(), shown()], ['placing', [], 'Now tap a square to place it. The ringed square is the best spot.']);
    await load([{ state: { board: ['blss losc lohc blhc', 'llsc blhs blsc boss', 'bosc loss llhc lohs', 'bohs llhs llss bohc'].map((r) => r.split(' ')), selectedPiece: null }, player: 1 }]);
    eq('a full board with no Quarto is a draw', [status(), won()], ['It\'s a draw.', []]);
  });

  await section('Undo, New Game and thinking', async () => {
    await load(null);
    await give(0, 0);
    await put(0, 0);
    await t.click(shadow('.undo'));
    await settle();
    eq('Undo takes back the placing', [board()[0], step()], [E, 'placing']);
    await t.click(shadow('.undo'));
    await settle();
    eq('and then the giving', [step(), poolLeft()], ['selecting', 16]);
    await give(0, 0);
    await t.click(shadow('.reset'));
    await settle();
    eq('New Game starts over', [board(), step()], [[E, E, E, E], 'selecting']);
    await t.click(poolPiece(1, 1));
    await t.click(square(2, 2));
    await settle();
    await tick(600);
    eq('quick moves never leave an old suggestion ringed', suggested(), ['pool']);
  });

  await section('Switching turns', async () => {
    await load(null);
    eq('the button names the other player', $('#switch-turn').textContent, 'Player 2\'s turn instead');
    await t.click($('#switch-turn'));
    await settle();
    eq('the other player gives the first piece instead', [status(), step(), suggested()], ['Player 2 to give a piece', 'selecting', ['pool']]);
    eq('and it\'s saved, as the same step', JSON.parse(localStorage.getItem(KEY)).map((s) => [s.player, s.state.flip]), [[2, true]]);
    await give(1, 1);
    eq('then the other player places it', status(), 'Player 1 to place the piece');
    await t.click($('#switch-turn'));
    await settle();
    eq('while placing, the giver can place it instead', [status(), step(), suggested()], ['Player 2 to place the piece', 'placing', ['board']]);
    await put(0, 0);
    eq('and gives the next', status(), 'Player 2 to give a piece');
    await load(undefined);
    eq('a handed-over turn is still there after a reload', status(), 'Player 2 to give a piece');
  });

  await section('Editing the board', async () => {
    await load(null);
    await t.click($('#edit'));
    await tick(20);
    check('Edit board turns into Done, and Clear board shows', $('#edit').textContent === 'Done' && $('#edit').classList.contains('hl-btn--primary') && !$('#clear').hidden);
    eq('the hint says how', shown(), 'Tap a piece, then a square to place it, or a placed piece to take it off. Leave the given piece picked, then tap Done.');
    eq('nothing is ringed while editing', suggested(), []);
    await t.click(poolPiece(0, 0));
    check('a tap picks a piece', poolPiece(0, 0).classList.contains('selected'));
    await t.click(square(1, 1));
    eq('a tap on a square places it', [board()[1], poolLeft()], ['e llhs e e', 15]);
    check('and nothing is picked now', !$$('.pool .selected').length);
    await t.click(square(2, 2));
    eq('a tap on an empty square with nothing picked does nothing', board()[2], E);
    await t.click(poolPiece(3, 3)); await t.click(square(0, 3));
    await t.click(poolPiece(2, 1)); await t.click(square(3, 0));
    eq('three pieces placed: player 2 gives next', status(), 'Player 2 to give a piece');
    await t.click(square(3, 0));
    eq('a tap on a placed piece takes it off', [board()[3], poolLeft()], [E, 14]);
    await t.click(poolPiece(1, 2));
    eq('the piece left picked is the one given: player 2 places it', [status(), step()], ['Player 2 to place the piece', 'placing']);
    await t.click(poolPiece(1, 2));
    eq('a tap on it again puts it back', [status(), step()], ['Player 1 to give a piece', 'selecting']);
    await t.click(poolPiece(1, 2));
    await t.click($('#switch-turn'));
    eq('the turn can change while editing', status(), 'Player 1 to place the piece');
    await t.click($('#edit'));
    await settle();
    eq('Done plays from the edited board', [board(), status(), poolPiece(1, 2).classList.contains('selected')], [['e e e bohc', 'e llhs e e', E, E], 'Player 1 to place the piece', true]);
    eq('with a square ringed for the piece in hand', suggested(), ['board']);
    eq('as one new step', JSON.parse(localStorage.getItem(KEY)).length, 2);
    await put(0, 0);
    eq('and play goes on from there', [board()[0], status()], ['loss e e bohc', 'Player 1 to give a piece']);
    await t.click(shadow('.undo'));
    await settle();
    await t.click(shadow('.undo'));
    await settle();
    eq('Undo brings back the board before the edit', [board(), status()], [[E, E, E, E], 'Player 1 to give a piece']);
    await t.click($('#edit'));
    await t.click(poolPiece(0, 0)); await t.click(square(0, 0));
    await t.click($('#clear'));
    eq('Clear board empties it', [board(), poolLeft()], [[E, E, E, E], 16]);
    await t.click(poolPiece(0, 0)); await t.click(square(0, 0));
    await t.click(shadow('.reset'));
    await settle();
    eq('New Game drops an unfinished edit', [board(), $('#edit').textContent, $('#clear').hidden], [[E, E, E, E], 'Edit board', true]);
  });

  await section('Editing a finished game', async () => {
    await load(null);
    await t.click($('#edit'));
    for (const [r, c] of [[0, 0], [0, 1], [0, 2], [0, 3]]) { await t.click(poolPiece(r, c)); await t.click(square(1, c)); }
    eq('four little pieces in a row make a Quarto: ringed while editing too', won(), ['1,0', '1,1', '1,2', '1,3']);
    await t.click(poolPiece(3, 3));
    eq('it names who made it, whatever piece is picked', status(), 'Player 1 wins!');
    await t.click($('#edit'));
    await tick(300);
    eq('Done keeps the finished game, with no piece in hand', [status(), step(), $$('.pool .selected').length], ['Player 1 wins!', 'selecting', 0]);
  });

  await section('Playing against MinnieMax', async () => {
    await load(null);
    eq('the control bar has a row for each player', [...shadow('.players').querySelectorAll('.player')].map((row) => [...row.querySelectorAll('button')].map((b) => b.textContent).join()), ['Manual,Low,Mid,High', 'Manual,Low,Mid,High']);
    await t.players('Manual', 'Mid');
    eq('Highlight best move is ticked, and not grayed out: it\'s for you, playing against MinnieMax', await t.highlight(), { on: true, grayed: false });
    check('so on your turn you still get the best move', await t.until(() => t.$$('.suggested').length > 0));
    await t.highlight(false);
    eq('playing it, nothing is ringed, and the help leaves out the advice', [suggested(), shown()], [[], 'Tap the piece you\'ve been given (or are giving).']);
    await t.click(poolPiece(0, 0));
    eq('you give MinnieMax a piece, and it says what it\'s doing', [aiTurn(), shown()], [true, 'MinnieMax is placing the piece you gave it…']);
    check('switching turns and editing wait for it', $('#switch-turn').disabled && $('#edit').disabled);
    await t.click(poolPiece(1, 1));
    check('the pool is its to use on its turn', poolPiece(0, 0).classList.contains('selected') && !poolPiece(1, 1).classList.contains('selected'));
    check('MinnieMax places it, then gives you one, both steps by itself', await until(() => placed() === 1 && step() === 'placing' && !aiTurn() && !t.thinking(), { max: 20000 }), board());
    eq('then it\'s your turn to place, with no advice', [shown(), suggested()], ['Now tap a square to place it.', []]);
    const given = $$('.pool .row > *').find((el) => el.classList.contains('selected'));
    await t.click($$('.pool .row > *').find((el) => !el.classList.contains('empty') && !el.classList.contains('selected')));
    check('and the piece it gave you can\'t be swapped for another', given.classList.contains('selected'));
    const free = $$('.board .row > *').find((el) => el.classList.contains('empty'));
    await t.click(free);
    eq('you place it', [placed(), step(), aiTurn()], [2, 'selecting', false]);
    await t.click(shadow('.undo'));
    await tick(50);
    eq('Undo takes back your last step only, since MinnieMax had no reply yet', [placed(), step()], [1, 'placing']);
    await t.click(shadow('.undo'));
    await tick(50);
    eq('and again, back past both of MinnieMax\'s steps to your give', [placed(), step()], [0, 'selecting']);
    await t.players('Mid', 'Manual');
    check('switching sides mid-game: MinnieMax gives a piece as player 1', await until(() => step() === 'placing' && !aiTurn() && !t.thinking(), { max: 20000 }));
    await load(undefined);
    eq('the choices are still there after a reload', await t.players(), ['Mid', 'Manual']);
    await t.highlight(true);
    await t.players('Manual', 'Manual');
    await settle();
    eq('Ticked again, with Manual for both: that brings the advice back', [suggested(), shown()], [['board'], 'Now tap a square to place it. The ringed square is the best spot.']);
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
    check('and the board waits for it', await until(() => $('.container').classList.contains('ai-turn') && /^MinnieMax is (choosing a piece to give|placing the piece it was given)…$/.test($('#hint').textContent), { max: 5000 }));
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
    await give(2, 1);
    await put(3, 3);
    await load(undefined);
    eq('the game is still there after a reload', board()[3], 'e e e blsc');
    await load('{not json');
    eq('a broken save starts fresh', board(), [E, E, E, E]);
    await load([{ state: { board: [['zz']], selectedPiece: 'x' }, player: 1 }]);
    eq('a save from something else starts fresh too', [board(), step(), suggested()], [[E, E, E, E], 'selecting', ['pool']]);
    await load([{ state: { board: [['llhs', 'llhs', 'e', 'e'], ['e', 'e', 'e', 'e'], ['e', 'e', 'e', 'e'], ['e', 'e', 'e', 'e']], selectedPiece: null }, player: 1 }]);
    eq('or one with a piece twice', board()[0], E);
  });

  await section('Keyboard', async () => {
    await load(null);
    t.buttons('every square is a button with a name', $$('.board .row > *'));
    t.buttons('and every piece in the pool', $$('.pool .row > *'));
    t.buttons('and the tools', [$('#switch-turn'), $('#edit')]);
    eq('a piece says what it is', poolPiece(3, 3).getAttribute('aria-label'), 'Big orange hollow circle');
    await give(3, 3);
    eq('the piece in hand is pressed', poolPiece(3, 3).getAttribute('aria-pressed'), 'true');
    await put(0, 1);
    eq('placed, it\'s named on its square', square(0, 1).getAttribute('aria-label'), 'Big orange hollow circle, row 1, column 2');
    check('and its empty spot in the pool is skipped', poolPiece(3, 3).disabled && !poolPiece(0, 0).disabled);
  });

  await section('A big screen', async () => {
    await t.wide(1440, async () => {
      const b = $('.board').getBoundingClientRect(), p = $('.pool').getBoundingClientRect();
      check('the board and the pool sit side by side', p.left >= b.right - 1, `${b.right} ${p.left}`);
    });
  });
});
