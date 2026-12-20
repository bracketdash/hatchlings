'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real controls.
   The card saved in this browser is put back when the run ends. */
HLSmoke.run({ key: 'yhatzee', note: "The scoring and advice have their own suite: node tests/scoring.test.js." }, async (t) => {
  const { check, eq, section, tick, $, $$ } = t;
  let win, doc;
  /** Reload the page: with nothing saved when called bare, or as t.load takes it (undefined keeps the save). */
  async function load(...saved) {
    await t.load(saved.length ? saved[0] : null);
    ({ win, doc } = t);
  }

  const dice = () => $$('.dice > input');
  const values = () => dice().map((d) => d.value).join('');
  const advice = () => $('.suggestion').textContent.trim();
  const table = () => $$('.your-combos tbody tr').map((r) => [...r.cells].map((c) => c.textContent).join(' '));
  const showing = () => !$('.your-combos').classList.contains('hidden');
  const focused = () => dice().indexOf(doc.activeElement);
  /** Press a key on whichever die has focus, as a keyboard does. */
  async function press(key) {
    const el = doc.activeElement;
    const ev = new win.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    el.dispatchEvent(ev);
    // A key the page doesn't take goes into the box, as it would for real.
    if (!ev.defaultPrevented && key.length === 1) { el.value += key; el.dispatchEvent(new win.Event('input', { bubbles: true })); }
    await tick(5);
  }
  async function roll(faces) {
    dice()[0].focus();
    for (const f of String(faces)) await press(f);
  }
  /** A phone keyboard: no usable key, the text arrives as input. */
  async function tap(i, text) {
    dice()[i].focus();
    dice()[i].value += text;
    dice()[i].dispatchEvent(new win.InputEvent('input', { bubbles: true, data: text }));
    await tick(5);
  }
  async function use(...names) {
    for (const name of names) {
      const label = $$('.used label').find((l) => l.textContent.trim() === name);
      await t.click(label.querySelector('input'));
    }
    await tick(20);
  }
  const ticked = () => $$('.used input').filter((i) => i.checked).map((i) => i.parentNode.textContent.trim());

  /* ------------------------------------------------------------------ */

  await load();

  await section('First visit', async () => {
    eq('five empty dice', [dice().length, values()], [5, '']);
    check('the first die is ready to type in', focused() === 0);
    eq('all 13 combos to tick off', $$('.used label').map((l) => l.textContent.trim()),
      ['Aces', 'Twos', 'Threes', 'Fours', 'Fives', 'Sixes', '3 of a Kind', '4 of a Kind', 'Full House', 'Small Straight', 'Large Straight', 'YAHTZEE', 'Chance']);
    eq('it asks for the dice', advice(), 'Enter all five dice for a suggestion.');
    check('no combos table yet', !showing());
    t.fitsPhone();
  });

  await section('Typing the dice', async () => {
    await press('3');
    check('a face goes in and moves to the next die', values() === '3' && focused() === 1);
    await press('7');
    await press('0');
    await press('x');
    check('only 1 to 6 go in', values() === '3' && focused() === 1);
    eq('four dice aren\'t enough for advice', advice(), 'Enter all five dice for a suggestion.');
    for (const f of '3456') await press(f);
    eq('five dice: advice', advice(), 'Take the Small Straight for 30 points.');
    check('and the combos they score, best first', showing() && table()[0] === 'Small Straight 30 30' && table()[1] === 'Chance 21 30', table().slice(0, 2).join(' / '));
    check('the last die keeps focus', focused() === 4);
    await press('ArrowLeft');
    await press('ArrowLeft');
    check('arrow keys move between dice', focused() === 2);
    await press('6');
    eq('typing over a die replaces it', values(), '33656');
    await press('Backspace');
    check('Backspace clears a die', dice()[3].value === '' && values() === '3366' && focused() === 3, values());
    await press('Backspace');
    check('on an empty die it clears the one before', values() === '336' && focused() === 2, values() + ' ' + focused());
    eq('and the advice waits for five dice again', [advice(), showing()], ['Enter all five dice for a suggestion.', false]);
    dice()[0].focus();
    await press('Delete');
    check('Delete clears a die and moves on', dice()[0].value === '' && focused() === 1);
    await press('ArrowRight');
    check('right arrow moves on', focused() === 2);
  });

  await section('Typing on a phone', async () => {
    await load();
    await tap(0, '2');
    check('a face typed on a phone keyboard goes in and moves on', values() === '2' && focused() === 1, values());
    await tap(1, 'a');
    await tap(1, '9');
    check('anything but 1 to 6 is left out', dice()[1].value === '' && focused() === 1, dice()[1].value);
    await tap(1, '2');
    await tap(2, '3');
    await tap(3, '3');
    await tap(4, '3');
    eq('five dice from a phone keyboard: advice', advice(), 'Take the Full House for 25 points.');
    await tap(4, '6');
    eq('a second face replaces the first', dice()[4].value, '6');
  });

  await section('The advice', async () => {
    await load();
    await roll('66666');
    eq('five sixes: the YAHTZEE', advice(), 'Take the YAHTZEE for 50 points.');
    await use('YAHTZEE', 'Sixes');
    eq('with the YAHTZEE and Sixes filled: the joker rule scores the Large Straight', advice(), 'Take the Large Straight for 40 points.');
    check('ticked combos leave the table', !table().some((r) => r.startsWith('YAHTZEE') || r.startsWith('Sixes')));
    await use('YAHTZEE');
    eq('unticking puts it back', ticked(), ['Sixes']);
    await load();
    await roll('11126');
    eq('a poor roll: which dice to roll again, and the chance it helps', advice(), 'Reroll your first, second, third, and fourth dice for a 99.61% chance at a higher score.');
    await load();
    await roll('12446');
    await use('Twos', 'Threes', 'Fours', 'Fives', 'Sixes', '3 of a Kind', '4 of a Kind', 'Full House', 'Small Straight', 'Large Straight', 'YAHTZEE', 'Chance');
    eq('only Aces left', advice(), 'Reroll your second, third, fourth, and fifth dice for a 51.77% chance at a higher score.');
    eq('and the table shows just it', table(), ['Aces 1 5']);
    await use('Aces');
    eq('every combo used: the game is over', advice(), 'Every combo is used: the game is over.');
    t.fitsPhone();
  });

  await section('Ticking combos from the keyboard', async () => {
    await load();
    const box = $$('.used input')[2];
    check('each combo\'s checkbox is there for the keyboard, not hidden away', $$('.used input').every((i) => win.getComputedStyle(i).display !== 'none' && i.tabIndex === 0));
    box.focus();
    check('Tab can reach a combo', doc.activeElement === box);
    box.click(); // what Space does on a focused checkbox
    await tick(20);
    eq('Space ticks it', ticked(), ['Threes']);
    t.fitsPhone();
  });

  await section('Saving', async () => {
    await load();
    check('Start over waits until there\'s something to clear', $('#start-over').disabled);
    await roll('2345');
    await use('Fours', 'Chance');
    check('and is on once there is', !$('#start-over').disabled);
    await load(undefined);
    eq('the dice and the used combos come back after a reload', [values(), ticked()], ['2345', ['Fours', 'Chance']]);
    check('ready to type the last die', focused() === 4);
    await press('6');
    eq('with advice for the dice as they are', advice(), 'Take the Large Straight for 40 points.');
    check('and the used combos out of the table', !table().some((r) => r.startsWith('Fours') || r.startsWith('Chance')));
    await use('Chance');
    await load(undefined);
    eq('unticking a combo is saved too', [values(), ticked()], ['23456', ['Fours']]);
    await t.click($('#start-over'));
    eq('Start over clears the dice and the card', [values(), ticked(), focused()], ['', [], 0]);
    check('and turns itself off', $('#start-over').disabled);
    await load(undefined);
    eq('and stays cleared after a reload', [values(), ticked()], ['', []]);
    await load('{oops');
    eq('a broken save starts a fresh card', [values(), ticked(), advice()], ['', [], 'Enter all five dice for a suggestion.']);
    await load({ dice: [1, 9, 'x'], used: 'all' });
    eq('a strange save starts fresh too', [values(), ticked()], ['', []]);
    await load({ dice: [6, 6, 6, 6, 6], used: [false, false, false, false, false, true, false, false, false, false, false, true, false] });
    eq('a good save from elsewhere is used as it is', [values(), ticked(), advice()], ['66666', ['Sixes', 'YAHTZEE'], 'Take the Large Straight for 40 points.']);
    t.buttons('Start over is a real button', [$('#start-over')]);
    t.fitsPhone();
  });

  await section('A big screen', async () => {
    await load();
    await roll('23456');
    await t.wide(1440, async () => {
      const panes = $$('.hl-pane').map((p) => p.getBoundingClientRect());
      check('the dice and the advice sit side by side', panes[1].left >= panes[0].right - 1, `${panes[0].right} ${panes[1].left}`);
    });
  });
});
