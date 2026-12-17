'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real controls. */
HLSmoke.run({ key: 'wordladder', note: 'The search has its own suite: node tests/ladder.test.js.' }, async (t) => {
  const { check, eq, section, tick, until, load, $, $$ } = t;

  const app = () => t.win.WordLadderApp;
  const rungs = () => $$('#rungs .rung').map((r) => r.dataset.word);
  const status = () => ($('#status').hidden ? '' : $('#status').textContent);
  /** Type both words and wait for the search (it waits for a pause in typing). */
  async function words(from, to) {
    await t.type($('#from'), from);
    await t.type($('#to'), to);
    await until(() => app().result && app().state.from === from.toLowerCase().replace(/[^a-z]/g, '') && app().state.to === to.toLowerCase().replace(/[^a-z]/g, ''), { max: 3000 });
    await tick(250);
  }

  /* ------------------------------------------------------------------ */

  await load(null);

  await section('First visit', async () => {
    check('two empty boxes', $('#from').value === '' && $('#to').value === '');
    eq('it asks for two words', status(), 'Type two words of the same length.');
    check('no ladder yet', $('#found').hidden);
    t.fitsPhone();
  });

  await section('Finding a ladder', async () => {
    await words('cold', 'warm');
    eq('the shortest ladder, made of everyday words', rungs(), ['cold', 'cord', 'word', 'ward', 'warm']);
    eq('it says how many steps', $('#total').textContent, '4 steps');
    eq('the words show upper case', [$('#from').value, $('#to').value], ['COLD', 'WARM']);
    const changed = $$('#rungs .rung').map((r) => [...r.querySelectorAll('.hl-tile')].findIndex((tile) => tile.classList.contains('is-suggested')));
    eq('each rung marks the letter that changed', changed, [-1, 2, 0, 1, 3]);
    eq('and says it to a screen reader', $$('#rungs .rung')[1].querySelector('.hl-sr-only').textContent, 'cord, changing letter 3');
    check('no status line once there\'s a ladder', status() === '');
    t.fitsPhone();
  });

  await section('Other ladders', async () => {
    const all = app().result.ladders;
    eq('it counts the ladders of that length', $('#count').textContent, `1 of ${all.length}`);
    const first = rungs().join();
    await t.click($('#next'));
    check('Next shows another', $('#count').textContent === `2 of ${all.length}` && rungs().join() !== first && rungs().join() === all[1].join());
    await t.click($('#prev'));
    await t.click($('#prev'));
    eq('Previous from the first goes round to the last', $('#count').textContent, `${all.length} of ${all.length}`);
    await words('head', 'tail');
    check('with only one ladder, no arrows', $('#pager').hidden && rungs().length === 5);
  });

  await section('Odd words', async () => {
    await words('c0ld!', 'warm');
    eq('anything but a letter is dropped', $('#from').value, 'CLD');
    eq('different lengths: it says so', status(), 'Both words need the same number of letters.');
    check('and shows no ladder', $('#found').hidden);
    await words('zzz', 'cat');
    check('no ladder at all: an error', status() === 'No ladder joins these words.' && $('#status').classList.contains('is-error'));
    await words('cat', 'cat');
    eq('the same word', status(), 'Those are the same word.');
    await words('cqt', 'dog');
    check('a word that isn\'t in the list still gets a ladder, with a note', rungs()[0] === 'cqt' && !$('#missing').hidden && $('#missing').textContent.startsWith('CQT isn\'t in the word list'));
    await words('cat', 'dog');
    check('and the note goes once it\'s fixed', $('#missing').hidden);
    await words('abcdefghijklmnopqrst', 'x');
    eq('at most 15 letters', $('#from').value.length, 15);
  });

  await section('Swap, Random pair and Clear', async () => {
    await load({ from: 'cold', to: 'warm' });
    await until(() => rungs().length > 0);
    const down = rungs();
    await t.click($('#swap'));
    eq('Swap turns the words round', [$('#from').value, $('#to').value], ['WARM', 'COLD']);
    eq('and the ladder runs the other way', rungs()[0], 'warm');
    check('still the shortest', rungs().length === down.length);
    await t.click($('#random'));
    const pair = [app().state.from, app().state.to];
    check('Random pair: two words of the same length, 4 to 6 steps apart', pair[0].length === pair[1].length && app().result.steps >= 4 && app().result.steps <= 6, pair);
    check('and its ladder shows', rungs()[0] === pair[0] && rungs()[rungs().length - 1] === pair[1]);
    await t.click($('#random'));
    check('another pair starts somewhere else', app().state.from !== pair[0]);
    await t.click($('#clear'));
    check('Clear empties both boxes and starts over', $('#from').value === '' && $('#to').value === '' && $('#found').hidden && t.doc.activeElement === $('#from'));
  });

  await section('Saving', async () => {
    await load({ from: 'ape', to: 'man' });
    await until(() => rungs().length > 0);
    eq('the words come back, with their ladder', rungs(), ['ape', 'apt', 'opt', 'oat', 'mat', 'man']);
    await load('{ broken');
    check('a broken save starts fresh', $('#from').value === '' && !$('#status').hidden);
    await load({ from: 42, to: 'D0G' });
    eq('a bad save is cleaned up', [$('#from').value, $('#to').value], ['', 'DG']);
  });

  await section('Quick repeated taps', async () => {
    await load(null);
    for (let i = 0; i < 6; i++) $('#random').click();
    await tick(50);
    const { from, to } = app().state;
    check('the ladder matches the words showing', rungs()[0] === from && rungs()[rungs().length - 1] === to && $('#from').value === from.toUpperCase());
    await t.type($('#from'), 'cold');
    await t.type($('#to'), 'w');
    await t.type($('#to'), 'wa');
    await t.type($('#to'), 'warm');
    await until(() => rungs()[rungs().length - 1] === 'warm', { max: 3000 });
    eq('typing fast: the ladder is for the last words', rungs(), ['cold', 'cord', 'word', 'ward', 'warm']);
    for (let i = 0; i < 13; i++) $('#next').click();
    await tick(20);
    const n = app().result.ladders.length;
    eq('Next tapped fast goes round and lands right', $('#count').textContent, `${(13 % n) + 1} of ${n}`);
  });

  await section('Keyboard', async () => {
    await load({ from: 'cold', to: 'warm' });
    await until(() => rungs().length > 0);
    t.buttons('the controls are named buttons', [$('#swap'), $('#random'), $('#clear'), $('#prev'), $('#next')]);
    eq('the boxes are labeled', [$('#from').labels[0].textContent, $('#to').labels[0].textContent], ['From', 'To']);
    await t.key($('#from'), 'Enter');
    check('Enter in From moves to To', t.doc.activeElement === $('#to'));
  });

  await section('A big screen', async () => {
    await load({ from: 'cold', to: 'warm' });
    await until(() => rungs().length > 0);
    await t.wide(1440, async () => {
      const a = $('.ends').getBoundingClientRect(), b = $('#rungs').getBoundingClientRect();
      check('the ladder sits beside the words', b.left > a.right, `${b.left} ${a.right}`);
      t.fitsPhone('nothing spills past the screen');
    });
  });
});
