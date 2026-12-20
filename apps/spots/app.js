/* Spots helper: the page. Reads what's in front of you, asks the engine, shows the best move. */
(function () {
  'use strict';
  const { DOGS, TRICKS, TRICK, FIRST_GAME, MAX_DOGS, analyze } = window.Spots;
  const $ = s => document.querySelector(s);
  const el = {
    dogs: $('#dogs'), addDog: $('#add-dog'), tricks: $('#tricks'),
    buried: $('#buried'), yard: $('#yard'), treats: $('#treats'), scored: $('#scored'), top: $('#top'), pawCount: $('#paw-count'),
    message: $('#message'), best: $('#best'),
  };
  const STORE = 'spots-helper/v2', OLD_STORE = 'spots-helper/v1';
  const CUSTOM_SPACES = 4;               // space dropdowns for a custom dog
  const FACES = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];
  // The remove button's × is drawn, so it sits dead center (a typed × sits on the baseline).
  const CROSS = '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" /></svg>';
  const COLORS = ['red', 'green', 'blue', 'yellow', 'purple'];
  const COLOR_NAME = { red: 'Always in play', green: 'Green: treats', blue: 'Blue: choose dice', yellow: 'Yellow: few dice', purple: 'Purple: repeat' };
  const BY_NAME = [...DOGS].sort((a, b) => a.name.localeCompare(b.name));
  const card = id => DOGS.find(d => d.name === id);

  // A dog in your pack: { id: card name, 'custom' or '' (not chosen yet),
  //   spaces: ['o3', 'f5', ...] (o = open, f = has a die), paws: custom dogs only }
  const blankDog = () => ({ id: '', spaces: [], paws: 0 });
  const fromCard = id => ({ id, spaces: card(id).spaces.map(v => 'o' + v), paws: 0 });
  const fresh = () => ({
    dogs: [blankDog(), blankDog()],
    tricks: FIRST_GAME.slice(),
    down: Array(6).fill(false),           // tricks flipped face down
    buried: 0, yard: 0, treats: 1, scored: 0,
    top: '',                              // the dog on top of the deck, if you've said
  });

  let state = load();

  function load() {
    const num = (v, lo, hi, d) => (Number.isInteger(v) && v >= lo && v <= hi ? v : d);
    const space = v => (/^[of][1-6]$/.test(v) ? v : '');
    try {
      let s = HLStore.read(STORE);
      if (!s) { // the first draft kept each dog as a list of spaces: those become custom dogs
        const old = HLStore.read(OLD_STORE);
        if (old && Array.isArray(old.dogs)) s = { ...old, dogs: old.dogs.map(d => ({ id: 'custom', spaces: d, paws: 0 })) };
      }
      if (!s || !Array.isArray(s.dogs) || !Array.isArray(s.tricks)) return fresh();
      const seen = new Set();
      const dogs = s.dogs.slice(0, MAX_DOGS).map(d => {
        if (d && card(d.id) && !seen.has(d.id)) {
          seen.add(d.id);
          const c = card(d.id);
          return { id: d.id, spaces: c.spaces.map((v, i) => ((d.spaces || [])[i] === 'f' + v ? 'f' : 'o') + v), paws: 0 };
        }
        if (d && d.id === 'custom') {
          return { id: 'custom', spaces: Array.from({ length: CUSTOM_SPACES }, (_, i) => space((d.spaces || [])[i])), paws: num(d.paws, 0, 2, 0) };
        }
        return blankDog();
      });
      return {
        dogs,
        tricks: Array.from({ length: 6 }, (_, i) => (TRICK[s.tricks[i]] ? s.tricks[i] : '')),
        down: Array.from({ length: 6 }, (_, i) => Array.isArray(s.down) && s.down[i] === true && !!TRICK[s.tricks[i]]),
        buried: num(s.buried, 0, 7, 0), yard: num(s.yard, 0, 7, 0), treats: num(s.treats, 0, 20, 1),
        scored: num(s.scored, 0, 5, 0),
        top: card(s.top) && !seen.has(s.top) ? s.top : '',
      };
    } catch (e) { return fresh(); }
  }
  function save() { HLStore.write(STORE, state); } // private mode: carry on

  const pawsOf = d => (card(d.id) ? card(d.id).paws : d.id === 'custom' ? d.paws : 0);
  const pawWords = n => `${n} paw${n === 1 ? '' : 's'}`;
  const totalPaws = () => state.dogs.reduce((a, d) => a + pawsOf(d), 0);

  // ---------- building the controls ----------
  const esc = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const option = (value, text, selected, disabled) =>
    `<option value="${esc(value)}"${selected ? ' selected' : ''}${disabled ? ' disabled' : ''}>${esc(text)}</option>`;
  function numberSelect(sel, lo, hi, value) {
    let h = '';
    for (let i = lo; i <= hi; i++) h += option(i, i, i === value);
    sel.innerHTML = h;
  }
  function dogSelect(d, i) {
    const taken = new Set(state.dogs.filter((x, j) => j !== i).map(x => x.id));
    let h = option('', 'Choose a dog…', !d.id);
    for (const c of BY_NAME) {
      h += option(c.name, c.name, d.id === c.name, taken.has(c.name));
    }
    h += option('custom', 'Custom dog…', d.id === 'custom');
    return `<select class="dog-name" data-dog="${i}" aria-label="Dog ${i + 1}">${h}</select>`;
  }
  /** A card's space: tap it to put a die on it or take it off. */
  function spaceButton(v, i, j) {
    const f = +v[1], filled = v[0] === 'f';
    return `<button type="button" class="space${filled ? ' filled' : ''}" data-action="toggle-space" data-dog="${i}" data-space="${j}"`
      + ` aria-pressed="${filled}" aria-label="Space ${f}${filled ? ', has a die' : ', open'}" title="Tap to ${filled ? 'take the die off' : 'put a die on it'}">${FACES[f]}</button>`;
  }
  function customSpace(v, i, j) {
    let h = option('', '—', !v) + '<optgroup label="Open space">';
    for (let f = 1; f <= 6; f++) h += option('o' + f, `${FACES[f]} ${f}`, v === 'o' + f);
    h += '</optgroup><optgroup label="Has a die on it">';
    for (let f = 1; f <= 6; f++) h += option('f' + f, `${FACES[f]} ${f} ✓`, v === 'f' + f);
    h += '</optgroup>';
    const cls = v[0] === 'f' ? 'filled' : v ? '' : 'blank';
    return `<select class="${cls}" data-dog="${i}" data-space="${j}" aria-label="Dog ${i + 1}, space ${j + 1}">${h}</select>`;
  }
  function trickSelect(value, i) {
    let h = option('', '— none —', !value);
    for (const c of COLORS) {
      h += `<optgroup label="${COLOR_NAME[c]}">`;
      for (const t of TRICKS.filter(t => t.color === c)) h += option(t.id, t.name, t.id === value);
      h += '</optgroup>';
    }
    const color = value ? TRICK[value].color : '';
    const down = state.down[i];
    const name = value ? TRICK[value].name : `trick ${i + 1}`;
    return `<div class="slot${down ? ' down' : ''}">`
      + `<select class="${color}" data-trick="${i}" aria-label="Trick ${i + 1}" title="${value ? esc(TRICK[value].text) : ''}">${h}</select>`
      + `<button type="button" class="flip" data-action="flip-trick" data-trick="${i}" aria-pressed="${down}"${value ? '' : ' disabled'}`
      + ` aria-label="${esc(name)} is face ${down ? 'down' : 'up'}" title="${down ? 'Face down: tap to flip it face up' : 'Face up: tap to flip it face down once it is used'}">${down ? 'Down' : 'Up'}</button></div>`;
  }
  /** The tricks you can choose from now. When only one is left face up, the
      start of your turn resets them: all face up, with a treat on that last one. */
  function choices() {
    const inPlay = state.tricks.map((id, i) => ({ id, down: state.down[i] })).filter(x => x.id);
    const up = inPlay.filter(x => !x.down);
    if (up.length === 1 && inPlay.length > 1) return { tricks: inPlay.map(x => x.id), facedown: 0, reset: up[0].id };
    return { tricks: up.map(x => x.id), facedown: inPlay.filter(x => x.down && x.id !== 'stay').length, reset: null };
  }

  // ---------- render ----------
  function render() {
    el.dogs.innerHTML = state.dogs.map((d, i) => {
      const used = d.spaces.filter(Boolean);
      const complete = used.length && used.every(v => v[0] === 'f');
      let spaces = '';
      if (card(d.id)) spaces = `<span class="spaces">${d.spaces.map((v, j) => spaceButton(v, i, j)).join('')}</span>`;
      const custom = d.id === 'custom'
        ? `<div class="custom">${d.spaces.map((v, j) => customSpace(v, i, j)).join('')}`
          + `<select class="paws" data-dog="${i}" data-paws aria-label="Dog ${i + 1} paw prints">${[0, 1, 2].map(n => option(n, pawWords(n), n === d.paws)).join('')}</select></div>`
        : '';
      return `<div class="dog${complete ? ' complete' : ''}"><div class="row">${dogSelect(d, i)}${spaces}`
        + `<button type="button" class="remove" data-action="remove-dog" data-dog="${i}" title="Remove this dog" aria-label="Remove dog ${i + 1}">${CROSS}</button></div>${custom}</div>`;
    }).join('');
    el.addDog.disabled = state.dogs.length >= MAX_DOGS - state.scored;
    el.tricks.innerHTML = state.tricks.map(trickSelect).join('');
    numberSelect(el.buried, 0, 7, state.buried);
    numberSelect(el.yard, 0, 7, state.yard);
    numberSelect(el.treats, 0, 20, state.treats);
    numberSelect(el.scored, 0, 5, state.scored);
    const mineNow = new Set(state.dogs.map(d => d.id));
    el.top.innerHTML = option('', 'Not sure', !state.top)
      + BY_NAME.map(c => option(c.name, c.name, state.top === c.name, mineNow.has(c.name))).join('');
    const paws = totalPaws();
    el.pawCount.textContent = paws ? `Your dogs have ${paws} paw print${paws > 1 ? 's' : ''}.` : 'Your dogs have no paw prints.';
    renderAdvice();
  }

  function problem() {
    const dogs = state.dogs.filter(d => d.spaces.some(Boolean));
    if (!dogs.length) return 'Choose your dogs to get advice.';
    if (!state.tricks.some(Boolean)) return 'Choose the tricks in play.';
    if (!choices().tricks.length) return 'Flip at least one trick face up.';
    if (state.buried === 0 && state.yard > 0) return 'Spots are buried, so set how many buried dice there are.';
    if (state.yard < state.buried) return `${state.buried} buried dice show at least ${state.buried} spots.`;
    if (state.yard > state.buried * 6) return `${state.buried} buried ${state.buried === 1 ? 'die' : 'dice'} can't show ${state.yard} spots.`;
    if (state.scored + state.dogs.length > MAX_DOGS) return 'You can only have 6 dog cards, scored and unscored.';
    return null;
  }

  function renderAdvice() {
    const issue = problem();
    el.best.hidden = true;
    if (issue) {
      const bad = !/^Choose /.test(issue);
      el.message.className = 'message' + (bad ? ' invalid' : '');
      setMessage(issue);
      return;
    }
    const mine = new Set(state.dogs.map(d => d.id));
    const pick = choices();
    const res = analyze({
      dogs: state.dogs.map(d => d.spaces.filter(Boolean).map(v => ({ v: +v[1], filled: v[0] === 'f' }))),
      deck: DOGS.filter(c => !mine.has(c.name)).map(c => c.spaces),
      top: state.top ? card(state.top).spaces : null,
      tricks: pick.tricks, facedown: pick.facedown, treatOn: pick.reset ? { [pick.reset]: 1 } : {},
      yard: state.yard, buried: state.buried, treats: state.treats, paws: totalPaws(), scored: state.scored,
    });
    const best = res.moves[0];
    // The card below shows the move, so the line is only read aloud, not shown twice.
    el.message.className = 'message hl-sr-only';
    setMessage(`Best move: ${best.name}.`);
    el.best.hidden = false;
    el.best.innerHTML = `<div class="label">Best move</div>`
      + `<div class="trick"><span class="chip ${best.color}"></span>${best.name}</div>`
      + `<div class="stats">${stats(best)}</div>`
      + `<ul>${best.tips.map(t => `<li>${t}</li>`).join('')}</ul>`;
    if (pick.reset) {
      const li = document.createElement('li');
      li.textContent = `Only ${TRICK[pick.reset].name} is face up, so first flip every trick face up and put a treat on ${TRICK[pick.reset].name}.`;
      el.best.querySelector('ul').prepend(li);
    }
  }

  /** The expected numbers for a move, in plain words. */
  function stats(m) {
    const parts = [];
    if (m.fill > 0.05) parts.push(`fills ${m.fill.toFixed(1)} spaces`);
    if (m.treats - state.treats > 0.05) parts.push(`+${(m.treats - state.treats).toFixed(1)} treats`);
    else if (m.fill > 0.05 && state.treats - m.treats > 0.05) parts.push(`uses ${(state.treats - m.treats).toFixed(1)} treats`);
    if (m.id === 'score') parts.push('banks your completed dogs');
    else if (m.score > 0.005) parts.push(`${pct(m.score)} scores dogs`);
    if (m.bust > 0.005) parts.push(`${pct(m.bust)} bust`);
    return parts.join(' · ') || 'no change';
  }
  const pct = p => (p < 0.01 ? '<1%' : Math.round(p * 100) + '%');

  /** Long messages go on two lines of similar length. */
  function setMessage(text) {
    const words = text.split(' ');
    let lines = [text];
    if (words.length > 9) {
      let best = 1, diff = Infinity;
      for (let k = 1; k < words.length; k++) {
        const d = Math.abs(words.slice(0, k).join(' ').length - words.slice(k).join(' ').length);
        if (d < diff) { diff = d; best = k; }
      }
      const sentences = text.match(/[^.!?]+[.!?]+/g);
      lines = sentences && sentences.length === 2 ? sentences.map(x => x.trim()) : [words.slice(0, best).join(' '), words.slice(best).join(' ')];
    }
    el.message.replaceChildren(...lines.flatMap((line, i) => {
      const span = document.createElement('span');
      span.textContent = line;
      return i ? [document.createTextNode(' '), span] : [span];
    }));
  }

  // ---------- input ----------
  function refocus(selector) { const again = document.querySelector(selector); if (again) again.focus(); }
  document.addEventListener('change', e => {
    const t = e.target;
    let focus;
    if (t.classList.contains('dog-name')) {
      const i = +t.dataset.dog;
      if (t.value === state.top) state.top = '';  // it came off the deck into your pack
      state.dogs[i] = card(t.value) ? fromCard(t.value)
        : t.value === 'custom' ? { id: 'custom', spaces: Array(CUSTOM_SPACES).fill(''), paws: 0 } : blankDog();
      focus = `.dog-name[data-dog="${i}"]`;
    } else if (t.dataset.paws !== undefined) {
      state.dogs[+t.dataset.dog].paws = +t.value;
      focus = `[data-paws][data-dog="${t.dataset.dog}"]`;
    } else if (t.dataset.space !== undefined) {
      state.dogs[+t.dataset.dog].spaces[+t.dataset.space] = t.value;
      focus = `select[data-dog="${t.dataset.dog}"][data-space="${t.dataset.space}"]`;
    } else if (t.dataset.trick !== undefined) {
      state.tricks[+t.dataset.trick] = t.value;
      state.down[+t.dataset.trick] = false;
      focus = `[data-trick="${t.dataset.trick}"]`;
    } else if (t.id === 'top') {
      state.top = t.value;
      focus = '#top';
    } else if (t.id in state) {
      state[t.id] = +t.value;
      focus = '#' + t.id;
    } else return;
    save();
    render();
    refocus(focus);
  });
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-action]');
    if (!b) return;
    const act = b.dataset.action;
    let focus;
    if (act === 'flip-trick') {
      const i = +b.dataset.trick;
      state.down[i] = !state.down[i];
      focus = `.flip[data-trick="${i}"]`;
    } else if (act === 'toggle-space') {
      const sp = state.dogs[+b.dataset.dog].spaces, j = +b.dataset.space;
      sp[j] = (sp[j][0] === 'f' ? 'o' : 'f') + sp[j][1];
      focus = `.space[data-dog="${b.dataset.dog}"][data-space="${j}"]`;
    } else if (act === 'add-dog' && state.dogs.length < MAX_DOGS - state.scored) {
      state.dogs.push(blankDog());
      focus = `.dog-name[data-dog="${state.dogs.length - 1}"]`;
    } else if (act === 'remove-dog') state.dogs.splice(+b.dataset.dog, 1);
    else if (act === 'reset') state = fresh();
    else return;
    save();
    render();
    if (focus) refocus(focus);
  });

  render();
  window.SpotsApp = { get state() { return state; }, render };
})();
