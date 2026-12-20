"use strict";

/* The directory page: search and tag filters over one grid of tiles: every Hatchlings
   app, plus my own games and the libraries (MinnieMax and the design systems).

   TAGS is the one list of tags. Each tile names its tags in data-tags, the main one
   first ("words codes"). The chips, their counts, the line under each name and the
   line above a filtered grid all come from here, so adding a tag is one line below.

   Type to search; press / to jump to the box, Escape to clear it, Enter to open the
   only app left. Chips narrow the grid to apps with any chosen tag. The query and the
   chosen tags are kept in the address (?q=...&tags=words,codes) so a view can be
   shared, and the tags are remembered (hl-filters) for the next visit. */

const TAGS = [
  // id: used in data-tags and the address · label: the chip · hint: the line above the grid
  // when only this tag is chosen (may hold a link) · words: extra search words for its apps
  { id: "numbers", label: "Numbers", hint: "Grids to fill with digits, from Sudoku to KenKen.", words: "logic puzzle solvers digits" },
  { id: "grids", label: "Grids", hint: "Logic puzzles on a grid: fill, shade, link or switch squares until every rule holds.", words: "logic puzzle solvers squares" },
  { id: "pieces", label: "Pieces", hint: "Fit pieces into a board, or clear them off it.", words: "logic puzzle solvers shapes" },
  { id: "words", label: "Words", hint: "Solvers and helpers for games played with letters.", words: "word puzzle solvers letters" },
  { id: "codes", label: "Codes", hint: "Crack a secret code, or keep one hidden.", words: "logic puzzle solvers secret" },
  { id: "two-player", label: "Two-Player", hint: 'Games for two, most with AI suggestions from <a href="https://bracketdash.github.io/minnie-max/">MinnieMax</a>.', words: "two player trainers ai" },
  { id: "tabletop", label: "Tabletop", hint: "Trackers, dice and planners to keep beside a board game.", words: "tabletop companions board game" },
  { id: "games", label: "Games", hint: "Games of my own: play against the computer or friends.", words: "original originalish games play hatch" },
  { id: "libraries", label: "Libraries", hint: "The engine and the design systems these apps and games are built on.", words: "library libraries code engine developers hatch" },
];

if (typeof module !== "undefined") module.exports = { TAGS };

if (typeof document !== "undefined") (() => {
  const input = document.getElementById("search");
  const box = input.closest(".search");
  const top = document.getElementById("top");
  const chipBox = document.getElementById("filters");
  const hint = document.getElementById("tag-hint");
  const empty = document.getElementById("no-results");
  const grid = document.getElementById("apps");
  const byId = new Map(TAGS.map((t) => [t.id, t]));

  const fold = (s) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9+ ]+/g, " ");

  // The old open / closed sections are gone; forget them.
  try { localStorage.removeItem("hl-closed-categories"); } catch (e) { /* private mode */ }

  /* ---------- the tiles ---------- */

  const toTile = (tile) => {
    const tags = (tile.dataset.tags || "").split(" ").filter((id) => byId.has(id));
    const name = tile.querySelector("span").textContent;
    if (tags.length) {
      // The main tag, as a small line under the name (shown when two or more tags are chosen).
      const small = document.createElement("small");
      small.textContent = byId.get(tags[0]).label;
      tile.append(small);
    }
    return {
      tile,
      tags,
      name: fold(name),
      text: fold([name, tile.dataset.keywords || "", ...tags.map((id) => byId.get(id).label + " " + (byId.get(id).words || ""))].join(" ")),
    };
  };
  const apps = [...grid.querySelectorAll(".hl-app")].map(toTile);

  /* ---------- the chips ---------- */

  const makeChip = (id, label) => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "hl-chip";
    chip.dataset.tag = id;
    chip.innerHTML = `<span>${label}</span><span class="count"></span>`;
    chipBox.append(chip);
    return chip;
  };
  const allChip = makeChip("", "All");
  const chips = TAGS.map((t) => makeChip(t.id, t.label));

  const STORAGE_KEY = "hl-filters";
  const clean = (list) => [...new Set(list)].filter((id) => byId.has(id));
  let chosen = [];
  const params = new URLSearchParams(location.search);
  if (params.has("tags")) {
    chosen = clean(params.get("tags").split(","));
  } else {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (Array.isArray(saved)) chosen = clean(saved);
    } catch (e) { /* nothing saved, broken, or private mode */ }
  }

  function setChosen(list) {
    chosen = clean(list);
    update();
    // If the bar is stuck to the top, bring the start of the grid back up under it.
    if (top.classList.contains("is-stuck")) window.scrollTo(0, sentinel.offsetTop);
  }

  chipBox.addEventListener("click", (e) => {
    const chip = e.target.closest(".hl-chip");
    if (!chip) return;
    const id = chip.dataset.tag;
    if (!id) setChosen([]);
    else if (chosen.includes(id)) setChosen(chosen.filter((t) => t !== id));
    else setChosen([...chosen, id]);
  });

  /* ---------- showing what matches ---------- */

  const wordsOf = () => fold(input.value).split(" ").filter(Boolean);
  // Every word must match the start of a word somewhere, so "mast" finds Mastermind
  // but "ter" doesn't find every app with "letter" in its description.
  const matches = (app, words) => words.every((w) => app.name.includes(w) || (" " + app.text).includes(" " + w));

  function update() {
    const words = wordsOf();
    const query = input.value.trim();
    box.classList.toggle("has-query", words.length > 0);

    let shown = 0;
    const counts = new Map(TAGS.map((t) => [t.id, 0]));
    let total = 0;
    for (const app of apps) {
      const hit = matches(app, words);
      if (hit) {
        total++;
        for (const id of app.tags) counts.set(id, counts.get(id) + 1);
      }
      const show = hit && (!chosen.length || app.tags.some((id) => chosen.includes(id)));
      app.tile.hidden = !show;
      if (show) shown++;
    }

    allChip.setAttribute("aria-pressed", String(!chosen.length));
    allChip.querySelector(".count").textContent = total;
    allChip.setAttribute("aria-label", `All, ${total}`);
    chips.forEach((chip, i) => {
      const n = counts.get(TAGS[i].id);
      chip.setAttribute("aria-pressed", String(chosen.includes(TAGS[i].id)));
      chip.querySelector(".count").textContent = n;
      chip.setAttribute("aria-label", `${TAGS[i].label}, ${n}`);
      chip.classList.toggle("is-empty", n === 0);
    });

    // One tag chosen: say what it is. The line under each name shows only while two or
    // more tags are chosen, where it tells them apart; under All it would only be clutter.
    const one = chosen.length === 1 ? byId.get(chosen[0]) : null;
    hint.hidden = !one || shown === 0;
    if (one) hint.innerHTML = one.hint;
    grid.classList.toggle("is-plain", chosen.length < 2);
    grid.hidden = shown === 0;

    if (shown === 0) {
      const tags = chosen.map((id) => byId.get(id).label);
      const tagText = tags.length ? ` in ${tags.length > 1 ? tags.slice(0, -1).join(", ") + " or " + tags[tags.length - 1] : tags[0]}` : "";
      empty.innerHTML = `<p class="hl-status is-quiet"></p><button type="button" class="hl-btn">Show all apps</button>`;
      empty.firstChild.textContent = query ? `No apps match “${query}”${tagText}.` : `No apps${tagText}.`;
      empty.lastChild.addEventListener("click", () => {
        input.value = "";
        setChosen([]);
        input.focus();
      });
    } else if (empty.firstChild) {
      empty.textContent = "";
    }

    // Remember the tags (from a chip or a shared link) for coming back from an app.
    try {
      if (chosen.length) localStorage.setItem(STORAGE_KEY, JSON.stringify(chosen));
      else localStorage.removeItem(STORAGE_KEY);
    } catch (e) { /* private mode */ }

    const url = new URL(location.href);
    if (query) url.searchParams.set("q", query);
    else url.searchParams.delete("q");
    if (chosen.length) url.searchParams.set("tags", chosen.join(","));
    else url.searchParams.delete("tags");
    history.replaceState(null, "", url);
  }

  /* ---------- keys ---------- */

  input.addEventListener("input", update);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && input.value) {
      e.preventDefault();
      input.value = "";
      update();
    } else if (e.key === "Enter") {
      // Enter opens the app if only one is left.
      const left = apps.filter((a) => !a.tile.hidden);
      if (left.length === 1) location.href = left[0].tile.href;
    }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "/" && document.activeElement !== input && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      input.focus();
    }
  });

  /* ---------- the sticky bar ---------- */

  // A marker just above the bar: once it scrolls out of view, the bar is stuck,
  // and gets its hairline. (The bar only sticks from 960px; see styles.css.)
  const sentinel = document.createElement("div");
  sentinel.className = "top-sentinel";
  top.before(sentinel);
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([entry]) => {
      top.classList.toggle("is-stuck", !entry.isIntersecting && entry.boundingClientRect.top < 0);
    }).observe(sentinel);
  }

  // The count comes from the page itself, so adding a tile is all it takes.
  input.placeholder = `Search ${apps.length} apps & libraries`;
  if (params.get("q")) input.value = params.get("q");
  update();

  // On a phone the chips are one row that scrolls sideways: arriving with tags already
  // chosen (remembered, or from a shared link), bring the first one into view.
  const firstChosen = chips.find((chip) => chip.getAttribute("aria-pressed") === "true");
  if (firstChosen && chipBox.scrollWidth > chipBox.clientWidth) {
    chipBox.scrollLeft += firstChosen.getBoundingClientRect().left - chipBox.getBoundingClientRect().left - 12;
  }

  window.HatchlingsSearch = { update, apps, get chosen() { return [...chosen]; }, setChosen };
})();
