"use strict";

/* The directory page: search and tag filters over one grid of tiles, one for every
   Hatchlings app (my own games among them). Each tile links to the app's own site.

   TAGS is the one list of tags. Each tile names all of its tags in data-tags ("watchable
   solvers"): what the app does, or the library it uses. The chips and their counts come
   from here, in this order, so adding a tag is one line below.

   Type to search; press / to jump to the box, Escape to clear it, Enter to open the
   only app left. Chips narrow the grid to apps with every chosen tag, and a bar above the
   grid says how many fit and clears the filters. The query and the chosen tags are kept in the address (?q=...&tags=solvers,watchable) so a view can be
   shared, and the tags are remembered (hl-filters) for the next visit. */

const TAGS = [
  // id: used in data-tags and the address · label: the chip · words: extra search words for its apps
  { id: "minniemax", label: "MinnieMax", words: "two player board game trainers ai best move engine computer" },
  { id: "annagram", label: "AnnaGram", words: "anna gram word list dictionary letters" },
  { id: "playable", label: "Playable", words: "play here games" },
  { id: "watchable", label: "Watchable", words: "auto autoplay watch fun plays itself automator step by step hints show one why" },
  { id: "solvers", label: "Solvers", words: "puzzle solve answers solutions solo" },
  { id: "helpers", label: "Helpers", words: "best move next what to do advice companion table tools tracker score keeper counter tabletop" },
  { id: "originals", label: "Originals", words: "original games play hatch" },
];

if (typeof module !== "undefined") module.exports = { TAGS };

if (typeof document !== "undefined") (() => {
  const input = document.getElementById("search");
  const box = input.closest(".search");
  const top = document.getElementById("top");
  const chipBox = document.getElementById("filters");
  const empty = document.getElementById("no-results");
  // Made here, like the chips, so a page the browser saved before this bar existed still works.
  const fit = document.createElement("div");
  fit.className = "fit";
  fit.innerHTML = `<p aria-live="polite"></p><button type="button" class="ps-btn ps-btn--link" hidden>Clear filters</button>`;
  empty.before(fit);
  const fitText = fit.querySelector("p");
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
  const clean = (list) => [...new Set(list.map((id) => RENAMED[id] || id))].filter((id) => byId.has(id));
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
    const chip = e.target.closest(".ps-chip");
    if (!chip) return;
    const id = chip.dataset.tag;
    if (!id) setChosen([]);
    else if (chosen.includes(id)) setChosen(chosen.filter((t) => t !== id));
    else setChosen([...chosen, id]);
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
    for (const app of apps) {
      const hit = matches(app, words);
      if (hit) total++;
      const show = hit && chosen.every((id) => app.tags.includes(id));
      app.tile.hidden = !show;
      if (!show) continue;
      shown++;
      // A chip's count is how many apps would be left with its tag chosen too.
      for (const id of app.tags) counts.set(id, counts.get(id) + 1);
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

    grid.hidden = shown === 0;

    // With tags chosen, a bar says what the grid is showing.
    const fits = [...chosen.map((id) => byId.get(id).label), ...(query ? [`“${query}”`] : [])];
    fit.classList.toggle("is-on", chosen.length > 0);
    fitText.textContent = chosen.length ? `Showing ${shown} of ${apps.length} apps that fit: ${fits.join(", ")}.` : "";
    clearButton.hidden = !chosen.length;

    if (shown > 0) {
      empty.textContent = "";
    } else if (chosen.length) {
      // The bar says the rest, and has the button.
      empty.innerHTML = `<p class="ps-status is-quiet">${fits.length > 1 ? "Nothing fits all of these. Try taking one off." : "Nothing fits."}</p>`;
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
  input.placeholder = `Search ${apps.length} apps`;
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
