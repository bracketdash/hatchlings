"use strict";

/* The directory page: search and tag filters over one grid of tiles, one for every
   Hatchlings app (my own games among them). Each tile links to the app's own site.

   TAGS is the one list of tags. Each tile names all of its tags in data-tags ("watchable
   solvers"): what the app does, or the library it uses. Playable is every game that can
   be played here, and Full Games the ones that can be played without hints. Solvers take a
   puzzle you put in and solve it, whether or not they're games too. Helpers and Trainers are
   the apps with that word at the end of their names, and Other has the ones with another such word. The chips and their counts come
   from here, in this order, so adding a tag is one line below.

   Type to search; press / to jump to the box, Escape to clear it, Enter to open the
   only app left. A chip has three states, one tap apart: only apps with
   its tag, only apps without it, and off. The And / Or switch says whether an app needs all
   the chosen tags or any of them; a tag that's left out hides its apps either way. A bar above the grid says how many fit and clears
   the filters. The query and the tags are kept in the address (?q=...&tags=playable,-minniemax,
   a minus for a tag that's left out, and &match=or) so a view can be shared, and the tags and
   the switch are remembered (hl-filters, hl-match) for the next visit. */

const TAGS = [
  // id: used in data-tags and the address · label: the chip · words: extra search words for its apps
  { id: "minniemax", label: "MinnieMax", words: "two player board game ai best move engine computer" },
  { id: "annagram", label: "AnnaGram", words: "anna gram word list dictionary letters" },
  { id: "playable", label: "Playable", words: "play here games" },
  { id: "watchable", label: "Watchable", words: "auto autoplay watch fun plays itself step by step hints show one why" },
  { id: "full", label: "Full Games", words: "play without hints" },
  { id: "solvers", label: "Solvers", words: "puzzle solve answers solutions solo" },
  { id: "helpers", label: "Helpers", words: "best move next what to do advice companion table tools tabletop" },
  { id: "trainers", label: "Trainers", words: "best move next advice always shown practice learn two player board game tabletop" },
  { id: "originals", label: "Originals", words: "original games play hatch" },
  { id: "other", label: "Other", words: "tools" },
];

if (typeof module !== "undefined") module.exports = { TAGS };

if (typeof document !== "undefined") (() => {
  const input = document.getElementById("search");
  const box = input.closest(".search");
  const top = document.getElementById("top");
  const chipBox = document.getElementById("filters");
  const matchBox = document.getElementById("match"); // And / Or
  const empty = document.getElementById("no-results");
  // Made here, like the chips, so a page the browser saved before this bar existed still works.
  const fit = document.createElement("div");
  fit.className = "fit";
  fit.innerHTML = `<p aria-live="polite"></p><p class="tip" hidden>Tap a tag again to leave it out.</p><button type="button" class="ps-btn ps-btn--link" hidden>Clear filters</button>`;
  empty.before(fit);
  const fitText = fit.querySelector("p");
  const tip = fit.querySelector(".tip");
  const clearButton = fit.querySelector("button");
  const grid = document.getElementById("apps");
  const byId = new Map(TAGS.map((t) => [t.id, t]));

  const fold = (s) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9+ ]+/g, " ");

  /* ---------- the tiles ---------- */

  const toTile = (tile) => {
    const tags = (tile.dataset.tags || "").split(" ").filter((id) => byId.has(id));
    const name = tile.querySelector("span").textContent;
    return {
      tile,
      tags,
      name: fold(name),
      text: fold([name, tile.dataset.keywords || "", ...tags.map((id) => byId.get(id).label + " " + (byId.get(id).words || ""))].join(" ")),
    };
  };
  const apps = [...grid.querySelectorAll(".tile")].map(toTile);

  /* ---------- the chips ---------- */

  const makeChip = (id, label) => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "ps-chip";
    chip.dataset.tag = id;
    chip.innerHTML = `<span>${label.replace("&", "&amp;")}</span><span class="count"></span>`;
    chipBox.append(chip);
    return chip;
  };
  const allChip = makeChip("", "All");
  const chips = TAGS.map((t) => makeChip(t.id, t.label));

  const STORAGE_KEY = "hl-filters";
  // Retired tags and the nearest one now, so old links and saved choices still work.
  const RENAMED = {
    "two-player": "minniemax", libraries: "minniemax", "board-games": "helpers", tabletop: "helpers",
    deduction: "helpers", codes: "helpers", words: "annagram", games: "originals", steps: "watchable",
    autoplay: "watchable", play: "playable", table: "helpers",
    logic: "solvers", numbers: "solvers", daily: "solvers", pieces: "solvers", puzzles: "solvers", grids: "solvers",
  };
  // A chosen tag is its id, with a minus in front if apps with it are left out.
  const isOut = (tag) => tag.startsWith("-");
  const idOf = (tag) => tag.replace(/^-/, "");
  const clean = (list) => {
    const kept = new Map(); // each tag once; the last word on it counts
    for (const tag of list.map(String)) {
      const id = RENAMED[idOf(tag)] || idOf(tag);
      if (byId.has(id)) kept.set(id, (isOut(tag) ? "-" : "") + id);
    }
    return [...kept.values()];
  };
  let chosen = [];
  let any = false; // Or: any of the chosen tags will do
  const MATCH_KEY = "hl-match";
  const params = new URLSearchParams(location.search);
  if (params.has("tags")) {
    chosen = clean(params.get("tags").split(","));
    any = params.get("match") === "or"; // a shared link says how its tags go together
  } else {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (Array.isArray(saved)) chosen = clean(saved);
      any = localStorage.getItem(MATCH_KEY) === "or";
    } catch (e) { /* nothing saved, broken, or private mode */ }
  }

  function setChosen(list) {
    chosen = clean(list);
    refresh();
  }

  function setAny(on) {
    any = on;
    refresh();
  }

  function refresh() {
    update();
    // If the bar is stuck to the top, bring the start of the grid back up under it.
    if (top.classList.contains("is-stuck")) window.scrollTo(0, sentinel.offsetTop);
  }

  chipBox.addEventListener("click", (e) => {
    const chip = e.target.closest(".ps-chip");
    if (!chip) return;
    const id = chip.dataset.tag;
    if (!id) setChosen([]);
    else if (chosen.includes(id)) setChosen(chosen.map((t) => (t === id ? "-" + id : t)));
    else if (chosen.includes("-" + id)) setChosen(chosen.filter((t) => t !== "-" + id));
    else setChosen([...chosen, id]);
  });

  matchBox?.addEventListener("click", (e) => {
    const b = e.target.closest("[data-match]");
    if (b) setAny(b.dataset.match === "or");
  });
  // Two choices, so any arrow key goes to the other one.
  matchBox?.addEventListener("keydown", (e) => {
    if (!e.key.startsWith("Arrow")) return;
    e.preventDefault();
    setAny(!any);
    matchBox.querySelector('[aria-checked="true"]').focus();
  });

  // The bar names the search too, so its button clears both.
  clearButton.addEventListener("click", () => {
    input.value = "";
    setChosen([]);
    allChip.focus({ preventScroll: true }); // the button is gone now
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
    const wanted = chosen.filter((tag) => !isOut(tag)), left = chosen.filter(isOut);
    for (const app of apps) {
      const hit = matches(app, words);
      if (hit) total++;
      const hiding = left.filter((tag) => app.tags.includes(idOf(tag)));
      const lacks = wanted.filter((tag) => !app.tags.includes(tag));
      const fitting = hit && (any && wanted.length ? lacks.length < wanted.length : !lacks.length);
      const show = fitting && !hiding.length;
      app.tile.hidden = !show;
      if (show) shown++;
      // With And, a chip's count is how many apps would be left with its tag chosen too. With Or,
      // that would only ever grow, so it's how many apps have the tag. On a tag that's left out,
      // it's how many apps that takes away.
      if (show || (any && hit && !hiding.length)) for (const id of app.tags) counts.set(id, counts.get(id) + 1);
      else if (fitting && hiding.length === 1) counts.set(idOf(hiding[0]), counts.get(idOf(hiding[0])) + 1);
    }

    matchBox?.querySelectorAll("[data-match]").forEach((b) => {
      const on = (b.dataset.match === "or") === any;
      b.setAttribute("aria-checked", String(on));
      b.tabIndex = on ? 0 : -1;
    });
    allChip.setAttribute("aria-pressed", String(!chosen.length));
    allChip.querySelector(".count").textContent = total;
    allChip.setAttribute("aria-label", `All, ${total}`);
    chips.forEach((chip, i) => {
      const n = counts.get(TAGS[i].id), out = chosen.includes("-" + TAGS[i].id);
      chip.setAttribute("aria-pressed", String(chosen.includes(TAGS[i].id)));
      chip.classList.toggle("is-out", out);
      chip.querySelector(".count").textContent = n;
      chip.setAttribute("aria-label", `${TAGS[i].label}, ${out ? `left out, ${n} hidden` : n}`);
      chip.classList.toggle("is-empty", n === 0);
    });

    grid.hidden = shown === 0;

    // With tags chosen, a bar says what the grid is showing.
    const label = (tag) => (isOut(tag) ? "not " : "") + byId.get(idOf(tag)).label;
    const fits = [...(any && wanted.length ? [wanted.map(label).join(" or ")] : wanted.map(label)), ...left.map(label)];
    if (query) fits.push(`“${query}”`);
    fit.classList.toggle("is-on", chosen.length > 0);
    fitText.textContent = chosen.length ? `Showing ${shown} of ${apps.length} apps that fit: ${fits.join(", ")}.` : "";
    clearButton.hidden = !chosen.length;
    tip.hidden = !chosen.length || chosen.some(isOut); // once it's been done, it's known

    if (shown > 0) {
      empty.textContent = "";
    } else if (chosen.length) {
      // The bar says the rest, and has the button.
      empty.innerHTML = `<p class="ps-status is-quiet">${fits.length > 1 ? `Nothing fits all of these. Try taking one off${wanted.length > 1 && !any ? ", or switch to Or" : ""}.` : "Nothing fits."}</p>`;
    } else {
      empty.innerHTML = `<p class="ps-status is-quiet"></p><button type="button" class="ps-btn">Show all apps</button>`;
      empty.firstChild.textContent = `No apps match “${query}”.`;
      empty.lastChild.addEventListener("click", () => {
        input.value = "";
        update();
        input.focus();
      });
    }

    // Remember the tags (from a chip or a shared link) for coming back from an app.
    try {
      if (chosen.length) localStorage.setItem(STORAGE_KEY, JSON.stringify(chosen));
      else localStorage.removeItem(STORAGE_KEY);
      if (any) localStorage.setItem(MATCH_KEY, "or");
      else localStorage.removeItem(MATCH_KEY);
    } catch (e) { /* private mode */ }

    const url = new URL(location.href);
    if (query) url.searchParams.set("q", query);
    else url.searchParams.delete("q");
    if (chosen.length) url.searchParams.set("tags", chosen.join(","));
    else url.searchParams.delete("tags");
    if (any && chosen.length) url.searchParams.set("match", "or");
    else url.searchParams.delete("match");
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
  input.placeholder = `Search ${apps.length} apps`;
  if (params.get("q")) input.value = params.get("q");
  update();

  // On a phone the chips are one row that scrolls sideways: arriving with tags already
  // chosen (remembered, or from a shared link), bring the first one into view.
  const firstChosen = chips.find((chip) => chip.matches('[aria-pressed="true"], .is-out'));
  if (firstChosen && chipBox.scrollWidth > chipBox.clientWidth) {
    chipBox.scrollLeft += firstChosen.getBoundingClientRect().left - chipBox.getBoundingClientRect().left - 12;
  }

  window.HatchlingsSearch = { update, apps, get chosen() { return [...chosen]; }, setChosen, get any() { return any; }, setAny };
})();
