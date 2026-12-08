"use strict";

/* Quick search: filters the app tiles as you type. Press / to jump to the box,
   Escape to clear it. The query is kept in the address (?q=) so a search can be shared.
   Each category opens and closes from its title; closed ones are remembered. */
(() => {
  const input = document.getElementById("search");
  const box = input.closest(".search");
  const jump = document.querySelector(".jump");
  const empty = document.getElementById("no-results");
  const sections = [...document.querySelectorAll(".category")];

  const fold = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9+ ]+/g, " ");

  // Everything a tile can be found by: its name, its keywords and its category.
  const apps = sections.flatMap((section) => {
    const category = section.querySelector(".category-title").textContent;
    return [...section.querySelectorAll(".hl-app")].map((tile) => ({
      tile,
      section,
      name: fold(tile.querySelector("span").textContent),
      text: fold([tile.textContent, tile.dataset.keywords || "", category].join(" ")),
    }));
  });

  /* ---------- opening and closing categories ---------- */

  const STORAGE_KEY = "hl-closed-categories";
  let closed = new Set();
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (Array.isArray(saved)) closed = new Set(saved.filter((id) => sections.some((s) => s.id === id)));
  } catch (e) { /* nothing saved, or private mode */ }
  let searching = false;

  /** Show each section open or closed; while searching, every section with a match is open. */
  function showCategories() {
    for (const section of sections) {
      const open = searching || !closed.has(section.id);
      const toggle = section.querySelector(".category-toggle");
      toggle.setAttribute("aria-expanded", String(open));
      toggle.disabled = searching;
      section.querySelector(".category-body").hidden = !open;
    }
  }

  function setOpen(section, open) {
    if (open) closed.delete(section.id);
    else closed.add(section.id);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify([...closed])); } catch (e) { /* private mode */ }
    showCategories();
  }

  for (const section of sections) {
    section.querySelector(".category-toggle").addEventListener("click", () => setOpen(section, closed.has(section.id)));
  }

  // A chip or a link to a closed category opens it.
  function openFromHash() {
    const section = sections.find((s) => "#" + s.id === location.hash);
    if (section && closed.has(section.id)) setOpen(section, true);
  }
  window.addEventListener("hashchange", openFromHash);
  jump.addEventListener("click", (e) => {
    const chip = e.target.closest("a[href^='#']");
    const section = chip && sections.find((s) => "#" + s.id === chip.getAttribute("href"));
    if (section && closed.has(section.id)) setOpen(section, true);
  });

  /* ---------- search ---------- */

  function filter() {
    const words = fold(input.value).split(" ").filter(Boolean);
    box.classList.toggle("has-query", words.length > 0);
    jump.classList.toggle("is-hidden", words.length > 0);
    searching = words.length > 0;
    showCategories();

    let shown = 0;
    for (const app of apps) {
      // Every word must match the start of a word somewhere, so "mast" finds Mastermind
      // but "ter" doesn't find every app with "letter" in its description.
      const hit = words.every((w) => app.name.includes(w) || (" " + app.text).includes(" " + w));
      app.tile.hidden = !hit;
      if (hit) shown++;
    }
    for (const section of sections) {
      const count = section.querySelectorAll(".hl-app:not([hidden])").length;
      section.hidden = count === 0;
      const badge = section.querySelector(".hl-badge");
      if (badge) badge.textContent = count;
    }

    empty.hidden = shown > 0;
    if (!shown) empty.textContent = `No apps match “${input.value.trim()}”.`;

    const url = new URL(location.href);
    if (words.length) url.searchParams.set("q", input.value.trim());
    else url.searchParams.delete("q");
    history.replaceState(null, "", url);
  }

  input.addEventListener("input", filter);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      input.value = "";
      filter();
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

  // Counts come from the page itself, so adding a tile is all it takes.
  input.placeholder = `Search ${apps.filter((a) => !("extra" in a.section.dataset)).length} apps`;
  const q = new URLSearchParams(location.search).get("q");
  if (q) input.value = q;
  filter();
  openFromHash();

  window.HatchlingsSearch = { filter, apps, setOpen, get closed() { return [...closed]; } };
})();
