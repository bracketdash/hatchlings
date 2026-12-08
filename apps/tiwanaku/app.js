'use strict';

/*
 * Tiwanaku Solver: copy a board from the real game, tile by tile, and the
 * solver works out the crops. State, undo history, persistence and rendering.
 */
(() => {
  const STORAGE_KEY = 'tiwanaku-solver/v2';
  const OLD_STORAGE_KEY = 'tiwanaku-solver/v1';
  const HISTORY_LIMIT = 2000;
  // The two boards in the real game.
  const SIZES = {
    short:   { rows: 5, cols: 5, label: 'Short' },
    classic: { rows: 5, cols: 9, label: 'Long' },
  };

  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const el = {
    grid: $('#grid'), sizes: $('#sizes'),
    terrainBrushes: $('#terrain-brushes'), cropBrushes: $('#crop-brushes'),
    cands: $('#cands-btn'), terrains: $('#terrains-btn'), solve: $('#solve-btn'),
    statusBar: $('#status-bar'), message: $('#message'),
    undo: $('#undo-btn'), redo: $('#redo-btn'), clear: $('#clear-btn'),
  };

  /*
   * state.board          the board as entered (terrain null = hidden, crop null = none)
   * state.brush          what a tap paints: { kind: 'terrain' | 'crop', value }
   * state.showSolution   the solver's crops are shown on the board
   * state.showCandidates / showTerrains   pencil in possible crops / terrains
   * state.history/future board snapshots for undo / redo
   */
  let state = loadState() || freshState();
  let stroke = null;      // the paint stroke in progress (pointer held down)
  let notice = null;      // a one-off message that replaces the status until the next change
  let cache = { key: null, value: null };
  let terrainCache = { key: null, value: null };

  /* ---------- state & persistence ---------- */

  function freshState(board) {
    const s = SIZES.classic;
    return {
      board: board || Puzzle.makeBoard(s.rows, s.cols),
      brush: { kind: 'terrain', value: 0 },
      showSolution: false, showCandidates: false, showTerrains: false, history: [], future: [],
    };
  }

  /** The official size matching the board, if any. (A declaration: loadState runs before the consts below exist.) */
  function sizeOf(b) {
    return Object.keys(SIZES).find(k => SIZES[k].rows === b.rows && SIZES[k].cols === b.cols);
  }

  function validBoard(b) {
    return !!b && !!sizeOf(b) && Array.isArray(b.terrain) && Array.isArray(b.crop) &&
      b.terrain.length === b.rows * b.cols && b.crop.length === b.rows * b.cols &&
      b.terrain.every(t => t === null || (Number.isInteger(t) && t >= 0 && t < TERRAINS.length)) &&
      b.crop.every(c => c === null || (Number.isInteger(c) && c >= 1 && c <= MAX_CROP));
  }

  function validBrush(br) {
    if (!br || (br.kind !== 'terrain' && br.kind !== 'crop')) return false;
    if (br.value === null) return true;
    return br.kind === 'terrain' ? br.value >= 0 && br.value < TERRAINS.length : br.value >= 1 && br.value <= MAX_CROP;
  }

  function loadState() {
    try {
      const s = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (s && validBoard(s.board)) {
        const snaps = list => (Array.isArray(list) ? list.filter(x => x && validBoard(x.board)) : []);
        return {
          board: s.board,
          brush: validBrush(s.brush) ? s.brush : { kind: 'terrain', value: 0 },
          showSolution: !!s.showSolution, showCandidates: !!s.showCandidates, showTerrains: !!s.showTerrains,
          history: snaps(s.history), future: snaps(s.future),
        };
      }
      // Carry over the board from the earlier version of the app.
      const old = JSON.parse(localStorage.getItem(OLD_STORAGE_KEY));
      if (old && validBoard(old.board)) return freshState(old.board);
    } catch { /* unreadable: start fresh */ }
    return null;
  }

  function save() {
    for (let tries = 0; tries < 6; tries++) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        return;
      } catch {
        // Storage full: drop the oldest half of the undo history and retry.
        if (state.history.length < 2) return;
        state.history.splice(0, Math.ceil(state.history.length / 2));
      }
    }
  }

  const snapshot = () => ({ board: Puzzle.cloneBoard(state.board) });

  function pushHistory(before) {
    state.history.push(before);
    if (state.history.length > HISTORY_LIMIT) state.history.splice(0, state.history.length - HISTORY_LIMIT);
    state.future = [];
  }

  /** Run an undoable change to the board, then save and redraw. */
  function commit(change) {
    const before = snapshot();
    change();
    pushHistory(before);
    state.showSolution = false;
    notice = null;
    save();
    render();
  }

  function undo() {
    const prev = state.history.pop();
    if (!prev) return;
    state.future.push(snapshot());
    state.board = prev.board;
    state.showSolution = false;
    notice = null;
    save();
    render();
  }

  function redo() {
    const next = state.future.pop();
    if (!next) return;
    state.history.push(snapshot());
    state.board = next.board;
    state.showSolution = false;
    notice = null;
    save();
    render();
  }

  /* ---------- what the solver says ---------- */

  const boardKey = b => JSON.stringify([b.rows, b.cols, b.terrain, b.crop]);
  const isBlank = b => b.terrain.every(t => t === null);
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

  function analysis() {
    const key = boardKey(state.board);
    if (cache.key !== key) cache = { key, value: Puzzle.analyze(state.board) };
    return cache.value;
  }

  /** Which terrains could still be under each hidden tile (bitmasks), or null. */
  function terrainOptions() {
    const key = boardKey(state.board);
    if (terrainCache.key !== key) terrainCache = { key, value: Puzzle.terrainOptions(state.board) };
    return terrainCache.value;
  }

  /** Uncovered tiles that have no crop yet. */
  const openTiles = b => b.terrain.map((t, i) => (t !== null && b.crop[i] === null ? i : -1)).filter(i => i >= 0);

  /**
   * Where the board stands: { kind, text, solvable }.
   * kind is the status bar colour: '' (waiting), 'complete' or 'invalid'.
   */
  function status() {
    const b = state.board;
    if (isBlank(b)) {
      return { kind: '', text: 'Pick a terrain or crop, then tap the tiles to copy your game board.' };
    }
    const check = Puzzle.checkGivens(b);
    if (check.messages.length) {
      return { kind: 'invalid', text: `${check.messages[0]} The tiles are circled in red.` };
    }
    const open = openTiles(b);
    const hidden = b.terrain.filter(t => t === null).length;
    if (!open.length) {
      return hidden
        ? { kind: '', text: 'Every uncovered tile has its crop. Uncover more land to keep going.' }
        : { kind: 'complete', text: 'Board complete: every tile has its crop.' };
    }
    const a = analysis();
    if (a.messages.length) {
      return a.incomplete
        ? { kind: '', text: 'Too many possibilities to check yet. Add a few more clues.' }
        : { kind: 'invalid', text: 'No answer fits these crops. Check them against your board.' };
    }
    if (a.unique) {
      return { kind: 'complete', solvable: true, text: `Enough clues! Solve Puzzle fills in ${plural(open.length, 'crop')}.` };
    }
    const sure = open.filter(i => Puzzle.bitsOf(a.candidates[i]).length === 1).length;
    return {
      kind: '',
      text: sure
        ? `${sure} of ${plural(open.length, 'open crop')} ${sure === 1 ? 'is' : 'are'} certain. Add more clues to solve the rest.`
        : 'Not enough clues yet. Add more terrain or crops.',
    };
  }

  /* ---------- actions ---------- */

  function setBrush(kind, value) {
    state.brush = { kind, value };
    save();
    render();
  }

  function setSize(key) {
    const { rows, cols } = SIZES[key];
    if (sizeOf(state.board) === key) return;
    commit(() => { state.board = Puzzle.makeBoard(rows, cols); });
    if (state.history.length && !isBlank(state.history[state.history.length - 1].board)) {
      notice = { kind: '', text: 'Started a blank board. Undo brings your last one back.' };
      render();
    }
  }

  function clearBoard() {
    if (isBlank(state.board)) return;
    commit(() => { state.board = Puzzle.makeBoard(state.board.rows, state.board.cols); });
  }

  /** A random board with the land uncovered and a scenario's starting crops: ready to solve. */
  function example() {
    const { rows, cols } = state.board;
    const { solution, start } = Puzzle.generatePuzzle(rows, cols);
    commit(() => {
      state.board = { rows, cols, terrain: solution.terrain.slice(), crop: start.crop.slice() };
    });
  }

  function toggleSolution() {
    if (state.showSolution) state.showSolution = false;
    else if (status().solvable) state.showSolution = true;
    else return;
    save();
    render();
  }

  function toggleCandidates() {
    state.showCandidates = !state.showCandidates;
    save();
    render();
  }

  function toggleTerrains() {
    state.showTerrains = !state.showTerrains;
    save();
    render();
  }

  const actions = {
    undo, redo, example, clear: clearBoard,
    solve: toggleSolution,
    'toggle-cands': toggleCandidates,
    'toggle-terrains': toggleTerrains,
  };

  /* ---------- painting tiles ---------- */

  /** Does painting tile i with the brush mean taking it back off (a second tap)? */
  function isErase(i) {
    const { kind, value } = state.brush, b = state.board;
    if (value === null) return false;
    return kind === 'terrain' ? b.terrain[i] === value : b.crop[i] === value;
  }

  /** Paint one tile with the current brush (or take it back off when erasing). */
  function paint(i) {
    const { kind, value } = state.brush, b = state.board;
    if (kind === 'terrain') {
      const t = stroke.erase ? null : value;
      if (b.terrain[i] === t) return;
      if (stroke.erase && b.terrain[i] !== value) return;
      b.terrain[i] = t;
      if (t === null) b.crop[i] = null;
    } else {
      if (b.terrain[i] === null) { stroke.skipped = true; return; }
      const c = stroke.erase ? null : value;
      if (b.crop[i] === c) return;
      if (stroke.erase && b.crop[i] !== value) return;
      b.crop[i] = c;
    }
    stroke.changed = true;
  }

  function startStroke(i) {
    stroke = { before: snapshot(), erase: isErase(i), last: i, changed: false, skipped: false };
    state.showSolution = false;
    paint(i);
    renderBoard();
  }

  function continueStroke(i) {
    if (i === stroke.last) return;
    // Fast drags skip tiles between pointer events: fill in the straight path.
    for (const j of tilesBetween(stroke.last, i)) paint(j);
    stroke.last = i;
    renderBoard();
  }

  function endStroke() {
    const s = stroke;
    stroke = null;
    if (s.changed) {
      pushHistory(s.before);
      notice = null;
    } else if (s.skipped) {
      notice = { kind: '', text: 'Give a tile its terrain first, then its crop.' };
    }
    save();
    render();
  }

  /** Tiles on the straight line from tile a to tile b, inclusive. */
  function tilesBetween(a, b) {
    const cols = state.board.cols;
    const [r0, c0, r1, c1] = [Math.floor(a / cols), a % cols, Math.floor(b / cols), b % cols];
    const steps = Math.max(Math.abs(r1 - r0), Math.abs(c1 - c0));
    const out = [];
    for (let s = 0; s <= steps; s++) {
      const t = steps ? s / steps : 0;
      out.push(Math.round(r0 + (r1 - r0) * t) * cols + Math.round(c0 + (c1 - c0) * t));
    }
    return out;
  }

  /* ---------- rendering ---------- */

  /** A crop token: the plant's picture with its level as a small badge. */
  const token = v => `<span class="token c${v}" style="--tok:${CROPS[v - 1].color}" title="${cropName(v)}">`
    + `<svg class="crop-ic" aria-hidden="true"><use href="#${CROPS[v - 1].icon}"/></svg><b>${v}</b></span>`;

  function render() {
    const st = status();
    if (state.showSolution && !st.solvable) state.showSolution = false;

    el.sizes.querySelectorAll('button').forEach(btn => btn.setAttribute('aria-checked', btn.dataset.size === sizeOf(state.board)));
    $$('.brush').forEach(btn => {
      const on = btn.dataset.kind === state.brush.kind && btn.dataset.value === String(state.brush.value ?? '');
      btn.setAttribute('aria-checked', on);
    });

    el.undo.disabled = !state.history.length;
    el.redo.disabled = !state.future.length;
    el.clear.disabled = isBlank(state.board);

    el.cands.setAttribute('aria-pressed', state.showCandidates);
    el.terrains.setAttribute('aria-pressed', state.showTerrains);
    el.solve.disabled = !st.solvable;
    el.solve.classList.toggle('ready', !!st.solvable && !state.showSolution);
    el.solve.classList.toggle('showing', state.showSolution);
    el.solve.textContent = state.showSolution ? 'Hide Solution' : 'Solve Puzzle';

    let kind = st.kind, text = st.text;
    if (state.showSolution) {
      text = `Solved! The ${plural(openTiles(state.board).length, 'crop')} ringed in green follow from your clues.`;
    } else if (notice) {
      ({ kind, text } = notice);
    }
    el.statusBar.className = `status-bar ${kind}`;
    el.message.className = `message ${kind}`;
    // One block per line, with a space between so the text still reads as a sentence.
    const lines = twoLines(text).map(line => {
      const span = document.createElement('span');
      span.textContent = line;
      return span;
    });
    el.message.replaceChildren(...lines.flatMap((span, k) => (k ? [' ', span] : [span])));

    renderBoard();
  }

  /** Split text of more than about 9 words into two lines of similar length,
      at a sentence break when there is one, otherwise between words. */
  function twoLines(text) {
    const words = text.split(' ');
    if (words.length <= 9) return text ? [text] : [];
    const sentences = text.match(/[^.!?]+[.!?]+/g)?.map(x => x.trim()) ?? [];
    const parts = sentences.length > 1 && sentences.join(' ') === text ? sentences : words;
    let best = 1, bestDiff = Infinity;
    for (let k = 1; k < parts.length; k++) {
      const diff = Math.abs(parts.slice(0, k).join(' ').length - parts.slice(k).join(' ').length);
      if (diff < bestDiff) { best = k; bestDiff = diff; }
    }
    return [parts.slice(0, best).join(' '), parts.slice(best).join(' ')];
  }

  function renderBoard() {
    const b = state.board, { rows, cols } = b;
    const painting = !!stroke;
    const check = Puzzle.checkGivens(b);
    // While a stroke is in progress skip the (slower) solver; it runs when the stroke ends.
    const a = !painting && (state.showSolution || state.showCandidates) && !check.messages.length ? analysis() : null;
    const solution = state.showSolution && a ? a.solution : null;
    const tOpts = !painting && state.showTerrains && !check.messages.length ? terrainOptions() : null;
    const regionId = Puzzle.findRegions(b).id;

    let html = '';
    for (let i = 0; i < rows * cols; i++) {
      const r = Math.floor(i / cols), c = i % cols, t = b.terrain[i];
      const crop = b.crop[i] ?? (solution ? solution[i] : null);
      const cls = ['cell'];
      let style = '', inner = '', label;
      if (t === null) {
        cls.push('hidden');
        inner += '<svg class="ticon q"><use href="#i-hidden"/></svg>';
        label = 'Hidden tile';
        if (tOpts) {
          const opts = TERRAINS.map((_, k) => k).filter(k => tOpts[i] & (1 << k));
          if (opts.length === 1) {
            const o = TERRAINS[opts[0]];
            cls.push('tsure');
            inner += `<span class="tmarks"><span class="on" style="--m:${o.color}"><svg><use href="#${o.icon}"/></svg></span></span>`;
          } else {
            inner += '<span class="tmarks">'
              + TERRAINS.map((o, k) => `<span${opts.includes(k) ? ` class="on" style="--m:${o.color}"` : ''}></span>`).join('')
              + '</span>';
          }
          label += opts.length ? `, could be ${opts.map(k => TERRAINS[k].name).join(' or ')}` : ', no terrain fits';
        }
      } else {
        cls.push(`t${t}`);
        if (TERRAINS[t].light) cls.push('light');
        style = `--tile:${TERRAINS[t].color}`;
        inner += `<svg class="ticon"><use href="#${TERRAINS[t].icon}"/></svg>`;
        label = TERRAINS[t].name;
      }
      if (c < cols - 1 && regionId[i] !== regionId[i + 1]) cls.push('edge-r');
      if (r < rows - 1 && regionId[i] !== regionId[i + cols]) cls.push('edge-b');
      if (crop) {
        inner += token(crop);
        label += `, ${cropName(crop)}`;
        if (b.crop[i] === null) { cls.push('solved'); label += ' (solved)'; }
      } else if (a && a.candidates && t !== null && state.showCandidates) {
        const vals = Puzzle.bitsOf(a.candidates[i]);
        inner += '<span class="pencil">';
        for (let v = 1; v <= MAX_CROP; v++) inner += `<span>${vals.includes(v) ? v : ''}</span>`;
        inner += '</span>';
        if (vals.length === 1) cls.push('sure');
        label += `, could be ${vals.map(v => CROPS[v - 1].name).join(' or ')}`;
      }
      if (check.conflicts.has(i)) cls.push('conflict');
      html += `<div class="${cls.join(' ')}" style="${style}" data-i="${i}" role="gridcell" aria-label="${label}">${inner}</div>`;
    }
    el.grid.style.setProperty('--cols', cols);
    el.grid.style.setProperty('--rows', rows);
    el.grid.innerHTML = html;
  }

  /* ---------- static UI ---------- */

  function buildStaticUI() {
    el.sizes.innerHTML = Object.entries(SIZES).map(([k, s]) =>
      `<button role="radio" data-size="${k}">${s.label} (${s.rows} × ${s.cols})</button>`).join('');

    const brush = (kind, value, art, name, keyName) =>
      `<button class="brush" role="radio" data-kind="${kind}" data-value="${value ?? ''}" title="${name} (${keyName})">${art}<span>${name}</span></button>`;

    el.terrainBrushes.innerHTML =
      brush('terrain', null, '<span class="swatch hidden"><svg><use href="#i-hidden"/></svg></span>', 'Hidden', 'H')
      + TERRAINS.map((t, k) => brush('terrain', k,
        `<span class="swatch" style="--tile:${t.color}"><svg><use href="#${t.icon}"/></svg></span>`, t.name, t.key.toUpperCase())).join('');

    let crops = brush('crop', null, '<span class="none-mark" aria-hidden="true">✕</span>', 'No crop', '0');
    for (let v = 1; v <= MAX_CROP; v++) crops += brush('crop', v, token(v), CROPS[v - 1].name, String(v));
    el.cropBrushes.innerHTML = crops;

  }

  /* ---------- events ---------- */

  document.addEventListener('click', e => {
    const btn = e.target.closest('button');
    if (!btn || btn.disabled) return;
    if (btn.dataset.action && actions[btn.dataset.action]) actions[btn.dataset.action]();
    else if (btn.dataset.size) setSize(btn.dataset.size);
    else if (btn.dataset.kind) {
      const v = btn.dataset.value === '' ? null : Number(btn.dataset.value);
      setBrush(btn.dataset.kind, v);
    }
  });

  const cellAt = (x, y) => {
    const node = document.elementFromPoint(x, y);
    const c = node && node.closest ? node.closest('.cell') : null;
    return c && el.grid.contains(c) ? c : null;
  };

  // Press on a tile to paint it; drag across others to paint them too.
  el.grid.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    const c = e.target.closest('.cell');
    if (!c) return;
    e.preventDefault();
    startStroke(Number(c.dataset.i));
  });

  document.addEventListener('pointermove', e => {
    if (!stroke) return;
    const c = cellAt(e.clientX, e.clientY);
    if (c) continueStroke(Number(c.dataset.i));
  });

  const finish = () => { if (stroke) endStroke(); };
  document.addEventListener('pointerup', finish);
  document.addEventListener('pointercancel', finish);

  document.addEventListener('keydown', e => {
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    let handled = true;
    if (mod) {
      if (k === 'z' && !e.shiftKey) undo();
      else if (k === 'y' || (k === 'z' && e.shiftKey)) redo();
      else handled = false;
    } else if (e.altKey) {
      handled = false;
    } else {
      const t = TERRAINS.findIndex(x => x.key === k);
      const v = Number(e.key);
      if (t >= 0) setBrush('terrain', t);
      else if (k === 'h') setBrush('terrain', null);
      else if (v >= 1 && v <= MAX_CROP) setBrush('crop', v);
      else if (e.key === '0' || e.key === 'Delete' || e.key === 'Backspace') setBrush('crop', null);
      else if (k === 'c') toggleCandidates();
      else if (k === 't') toggleTerrains();
      else if (e.key === 'Enter' && !e.target.closest('button, summary')) toggleSolution();
      else if (e.key === 'Escape' && state.showSolution) toggleSolution();
      else handled = false;
    }
    if (handled) e.preventDefault();
  });

  /* ---------- start ---------- */

  buildStaticUI();
  render();

  // Read-only hook for the automated tests in tests/.
  window.TiwanakuApp = { state: () => state };
})();
