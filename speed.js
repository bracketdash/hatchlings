/* The switch for how fast moves are animated, normal or fast, in the header of each app that
   animates them. The apps load this file from https://bracketdash.github.io/hatchlings/speed.js,
   so a change here shows up in all of them, and the choice is saved once for them all.

   It puts its button just left of the light / dark switch, and gives the app one thing:

     AnimationSpeed.rate()   how many times normal speed to play: 1, or 2.5 for fast

   An app should still work without it (offline, say): use window.AnimationSpeed?.rate() ?? 1. */
(function () {
  "use strict";

  const KEY = "hatchlings-speed";
  const FAST = 2.5;
  const chevron = (x) => `<path d="M${x} 6l6 6-6 6" />`;
  const icon = (paths) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

  const read = () => { try { return localStorage.getItem(KEY) === "fast"; } catch (e) { return false; } };
  let fast = read();

  window.AnimationSpeed = { rate: () => (fast ? FAST : 1) };

  const theme = document.querySelector(".ps-header__tools > ps-theme-toggle");
  // With reduced motion on, nothing is animated, so there's nothing to speed up.
  if (!theme || matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const button = document.createElement("button");
  button.type = "button";
  button.className = "ps-header-btn";
  button.id = "animation-speed";
  function show() {
    const label = fast ? "Fast animations — click for normal" : "Normal animations — click for fast";
    button.innerHTML = icon(fast ? chevron(6) + chevron(12) : chevron(9));
    button.setAttribute("aria-label", label);
    button.dataset.psTip = label;
  }
  button.addEventListener("click", () => {
    fast = !fast;
    try { localStorage.setItem(KEY, fast ? "fast" : "normal"); } catch (e) { /* private mode: it lasts until the page closes */ }
    show();
  });
  // Changed in another tab, perhaps in another app.
  addEventListener("storage", (e) => {
    if (e.key !== KEY) return;
    fast = read();
    show();
  });
  show();
  theme.before(button);
})();
