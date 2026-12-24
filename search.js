"use strict";

/* The directory page: search and tag filters over one grid of tiles, one for every
   Hatchlings app (my own games among them). Each tile links to the app's own site.

   TAGS is the one list of tags. Each tile names all of its tags in data-tags ("solvers
   steps"): what the app does, or the library it uses. The chips and their counts come
   from here, so adding a tag is one line below. The chips are shown in order of how
   many tiles each has, most first (ties keep the order below), so the list stays in
   order as apps come and go.

   Type to search; press / to jump to the box, Escape to clear it, Enter to open the
   only app left. Chips narrow the grid to apps with any chosen tag. The query and the
   chosen tags are kept in the address (?q=...&tags=solvers,autoplay) so a view can be
   shared, and the tags are remembered (hl-filters) for the next visit. */

const TAGS = [
  // id: used in data-tags and the address · label: the chip · words: extra search words for its apps
  { id: "helpers", label: "Helpers", words: "best move next what to do advice companion" },
  { id: "minniemax", label: "MinnieMax", words: "two player board game trainers ai best move engine computer" },
  { id: "solvers", label: "Solvers", words: "puzzle solve answers solutions solo" },
  { id: "play", label: "Play Here", words: "playable games play" },
  { id: "annagram", label: "AnnaGram", words: "anna gram word list dictionary letters" },
  { id: "steps", label: "Step by Step", words: "hints show one why" },
  { id: "autoplay", label: "Autoplay", words: "auto play watch fun plays itself automator" },
  { id: "table", label: "Table Tools", words: "tracker score keeper counter tabletop companions" },
  { id: "originals", label: "Original Games", words: "original games play hatch" },
];

if (typeof module !== "undefined") module.exports = { TAGS };

if (typeof document !== "undefined") (() => {
  const input = document.getElementById("search");
  const box = input.closest(".search");
  const top = document.getElementById("top");
  const chipBox = document.getElementById("filters");
  const empty = document.getElementById("no-results");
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
  // Most tiles first; sort() is stable, so ties keep their order in TAGS.
  const sizeOf = (id) => apps.filter((app) => app.tags.includes(id)).length;
  const order = TAGS.map((t) => ({ t, n: sizeOf(t.id) })).sort((x, y) => y.n - x.n).map((x) => x.t);
  const chips = order.map((t) => makeChip(t.id, t.label));

  const STORAGE_KEY = "hl-filters";
  // Retired tags and the nearest one now, so old links and saved choices still work.
  const RENAMED = {
    "two-player": "minniemax", libraries: "minniemax", "board-games": "helpers", tabletop: "helpers",
    deduction: "helpers", codes: "helpers", words: "annagram", games: "originals",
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
      const n = counts.get(order[i].id);
      chip.setAttribute("aria-pressed", String(chosen.includes(order[i].id)));
      chip.querySelector(".count").textContent = n;
      chip.setAttribute("aria-label", `${order[i].label}, ${n}`);
      chip.classList.toggle("is-empty", n === 0);
    });

    grid.hidden = shown === 0;

    if (shown === 0) {
      const tags = chosen.map((id) => byId.get(id).label);
      const tagText = tags.length ? ` in ${tags.length > 1 ? tags.slice(0, -1).join(", ") + " or " + tags[tags.length - 1] : tags[0]}` : "";
      empty.innerHTML = `<p class="ps-status is-quiet"></p><button type="button" class="ps-btn">Show all apps</button>`;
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
