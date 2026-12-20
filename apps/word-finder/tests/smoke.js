'use strict';

/* End-to-end feature tests: drive the app in an iframe through its real controls. */
HLSmoke.run({ key: 'wordfinder', note: "The search has its own suite: node tests/finder.test.js." }, async (t) => {
  const { check, eq, section, tick, until, $, $$ } = t;
  let win, doc;
  /** A fresh page, with nothing saved, once the word list is read. */
  async function load() {
    await t.load(null);
    ({ win, doc } = t);
    // The word list is read just after the page loads.
    await until(() => { type('clues', 'xylophon'); return results().length > 0; });
    type('clues', '');
  }

  /** Reload with `saved` (undefined keeps what's saved), once the words for it show. */
  async function reload(saved) {
    await t.load(saved);
    ({ win, doc } = t);
    await until(() => results().length > 0 || note() !== '');
  }

  const field = (name) => $(`input[name="${name === 'clues' ? 'template' : name}"]`);
  const results = () => $$('.results > div').map((d) => d.textContent);
  const note = () => ($('.results .note') || {}).textContent || '';
  /** Type into a box as any keyboard, paste or autofill does. */
  function type(name, text) {
    const el = field(name);
    el.value = text;
    el.dispatchEvent(new win.InputEvent('input', { bubbles: true, data: text }));
    el.dispatchEvent(new win.Event('change', { bubbles: true }));
  }
  async function pick(group, value) {
    await t.click($(`input[name="${group}"][value="${value}"]`));
    $(`input[name="${group}"][value="${value}"]`).dispatchEvent(new win.Event('change', { bubbles: true }));
    await tick(20);
  }
  const open = (id) => $('#' + id).className === 'open' && $('#' + id).getBoundingClientRect().height > 40;

  /* ------------------------------------------------------------------ */

  await load();

  await section('First visit', async () => {
    check('three boxes: clues, length, letters', field('clues') && field('length') && field('tray'));
    check('the length and letter options are tucked away', !open('lengthfieldset') && !open('trayfieldset'));
    eq('exact length and "some or all, repeats" are picked to start', [$('input[name="lengthtype"]:checked').value, $('input[name="traytype"]:checked').value], ['exact', 'somere']);
    check('with everything blank, it asks for a clue rather than listing the dictionary', results().length === 0 && /Type a clue/.test(note()), note());
    check('each box has a name a screen reader can say', ['clues', 'length', 'tray'].every((n) => field(n).labels.length || field(n).getAttribute('aria-labelledby')));
    t.fitsPhone();
  });

  await section('Clues', async () => {
    type('clues', 'xylophon');
    eq('words with the clues anywhere in them, A to Z', results(), ['xylophone', 'xylophones', 'xylophonic', 'xylophonist', 'xylophonists']);
    check('a short list has no "Show more"', note() === '' && $('#more').hidden);
    type('clues', 'W?RD');
    eq('capitals are made small', field('clues').value, 'w?rd');
    type('clues', 'w rd');
    eq('anything but a letter turns into ?', field('clues').value, 'w?rd');
    eq('a long list shows the first 100', results().length, 100);
    check('with a button for more', !$('#more').hidden && $('#more').textContent === 'Show 100 more');
    const first = results();
    await t.click($('#more'));
    eq('which shows the next 100 after them', [results().length, results().slice(0, 100)], [200, first]);
    type('clues', 'w?rd');
    eq('a change starts the list again', results().length, 100);
    type('clues', '');
    check('clearing every box asks again, with no button', results().length === 0 && /Type a clue/.test(note()) && $('#more').hidden);
    type('clues', 'w?rd');
    type('clues', 'qqq');
    eq('no match says so', note(), 'No words match.');
    check('with no words listed', results().length === 0);
  });

  await section('Length', async () => {
    type('clues', 'w?rd');
    type('length', '4');
    check('typing a length opens its options', open('lengthfieldset'));
    eq('exact length', results(), ['ward', 'wird', 'word', 'wyrd']);
    await pick('lengthtype', 'min');
    eq('at least that long', results().slice(0, 4), ['afterward', 'afterwards', 'afterword', 'afterwords']);
    check('every word at least 4 letters', results().every((w) => w.length >= 4));
    type('clues', 'zz');
    await pick('lengthtype', 'max');
    eq('at most that long', results().slice(0, 4), ['bizz', 'buzz', 'fizz', 'fuzz']);
    check('every word 4 letters or fewer', results().length === 13 && results().every((w) => w.length <= 4), results().length);
    type('length', '');
    check('clearing it tucks the options away', !open('lengthfieldset'));
    check('and any length goes', results().some((w) => w.length > 4));
    await pick('lengthtype', 'exact');
  });

  await section('Letters', async () => {
    type('clues', '');
    type('length', '3');
    type('tray', 'TCA');
    eq('letters are made small', field('tray').value, 'tca');
    check('typing letters opens their options', open('trayfieldset'));
    check('some or all of them, repeats allowed', results().includes('cat') && results().includes('tat') && results().includes('aa') === false && results().every((w) => [...w].every((c) => 'tca'.includes(c))), results().join());
    await pick('traytype', 'someno');
    check('no repeats: CAT but not TAT', results().includes('cat') && !results().includes('tat'));
    await pick('traytype', 'allno');
    eq('all of them, once each', results(), ['act', 'cat']);
    type('clues', 'q');
    type('length', '');
    type('tray', 'uit');
    eq('the clues don\'t count against the letters: Q + UIT is QUIT', results(), ['quit']);
    await pick('traytype', 'none');
    check('none of them', results().length > 0 && results().every((w) => !/[uit]/.test(w.replace('q', ''))), results().slice(0, 3).join());
    type('tray', '1 2');
    eq('only letters stay in the box', field('tray').value, '');
    check('and an empty box tucks the options away', !open('trayfieldset'));
    t.fitsPhone();
  });

  await section('Saving', async () => {
    await load();
    type('clues', 'w?rd');
    type('length', '5');
    await pick('lengthtype', 'max');
    type('tray', 'aeiou');
    await pick('traytype', 'none');
    const before = results();
    await reload(undefined);
    eq('the boxes come back after a reload', [field('clues').value, field('length').value, field('tray').value], ['w?rd', '5', 'aeiou']);
    eq('with their options', [$('input[name="lengthtype"]:checked').value, $('input[name="traytype"]:checked').value], ['max', 'none']);
    check('open, as they were', open('lengthfieldset') && open('trayfieldset'));
    eq('and the same words', results(), before);
    await reload('{ broken');
    check('a broken save starts fresh', field('clues').value === '' && field('tray').value === '' && $('input[name="traytype"]:checked').value === 'somere' && /Type a clue/.test(note()));
    await reload({ clues: 'XYL P', length: 'a9b', lengthType: 'sideways', letters: 7, lettersType: 'allno' });
    eq('a bad save is cleaned up', [field('clues').value, field('length').value, field('tray').value, $('input[name="lengthtype"]:checked').value, $('input[name="traytype"]:checked').value], ['xyl?p', '9', '', 'exact', 'allno']);
    check('and lists its words', results().length > 0 && results().every((w) => w.length === 9 && /xyl.p/.test(w)), results().join());
    check('with only the length options open', open('lengthfieldset') && !open('trayfieldset'));
  });

  await section('A big screen', async () => {
    type('clues', 'w?rd');
    await t.wide(1440, async () => {
      const panes = $$('.hl-pane').map((p) => p.getBoundingClientRect());
      check('the boxes and the results sit side by side', panes[1].left > panes[0].right - 1, `${panes[0].right} ${panes[1].left}`);
      check('the results start at the top', Math.abs(panes[1].top - panes[0].top) < 2);
    });
  });
});
