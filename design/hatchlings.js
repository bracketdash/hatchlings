/* Hatchlings: the light / dark switch in the top right of every header, and the
   "How to play" button and window for apps that have one (see the end of this file).
   The theme line in <head> applies the saved choice before the page paints;
   this file only adds the buttons. Load it with defer, after that line:
     <script src="hatchlings.js" defer></script>
   The choice is saved as "hl-theme" and shared by every app on the site. */
(() => {
  const root = document.documentElement;
  const header = document.querySelector(".header");
  if (!header || header.querySelector(".hl-theme-toggle")) return;

  const dark = window.matchMedia("(prefers-color-scheme: dark)");
  const isDark = () => root.dataset.hlTheme === "dark" || (root.dataset.hlTheme !== "light" && dark.matches);

  // A moon (go dark) or a sun (go light), drawn in the header's text color.
  const MOON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M20.5 14.6A8.5 8.5 0 0 1 9.4 3.5a8.5 8.5 0 1 0 11.1 11.1z"/></svg>';
  const SUN = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2" fill="currentColor"/>'
    + '<path stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/></svg>';

  const button = document.createElement("button");
  button.type = "button";
  button.className = "hl-theme-toggle";
  header.appendChild(button);

  const meta = document.querySelector('meta[name="theme-color"]');

  function show() {
    const on = isDark();
    button.innerHTML = on ? SUN : MOON;
    button.setAttribute("aria-label", on ? "Switch to light mode" : "Switch to dark mode");
    button.title = button.getAttribute("aria-label");
    // Match the phone's browser bar to the header, which is darker in dark mode.
    if (meta) meta.content = getComputedStyle(root).getPropertyValue("--hl-header-bg").trim() || meta.content;
  }

  button.addEventListener("click", () => {
    const next = isDark() ? "light" : "dark";
    root.dataset.hlTheme = next;
    try { localStorage.setItem("hl-theme", next); } catch (e) { /* private mode: still switches this page */ }
    show();
  });

  // Keep in step with the device (while nothing is saved) and with other open tabs.
  dark.addEventListener("change", show);
  window.addEventListener("storage", (e) => {
    if (e.key !== "hl-theme") return;
    root.dataset.hlTheme = e.newValue || "auto";
    show();
  });

  show();
})();

/* How to play: if the page has <dialog class="hl-help"> (its first <h2> is the title),
   add a "?" button just left of the light / dark switch that opens it. The title goes
   in a bar with a close button; Esc, the close button or a tap outside closes it. */
(() => {
  const help = document.querySelector("dialog.hl-help");
  const header = document.querySelector(".header");
  if (!help || !header || header.querySelector(".hl-help-toggle")) return;

  const QUESTION = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.2" fill="none" stroke="currentColor" stroke-width="1.8"/>'
    + '<path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M9.4 9.3a2.7 2.7 0 0 1 5.2 1c0 1.8-2.6 2.3-2.6 3.9"/>'
    + '<circle cx="12" cy="17.1" r="1.15" fill="currentColor"/></svg>';
  const CROSS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M6 6l12 12M18 6L6 18"/></svg>';

  // Bar (title and close) above a body that scrolls.
  const title = help.querySelector("h2");
  const bar = document.createElement("div");
  bar.className = "hl-help__bar";
  const body = document.createElement("div");
  body.className = "hl-help__body";
  if (title) {
    if (!title.id) title.id = "hl-help-title";
    help.setAttribute("aria-labelledby", title.id);
    bar.append(title);
  }
  const close = document.createElement("button");
  close.type = "button";
  close.className = "hl-help__close";
  close.setAttribute("aria-label", "Close");
  close.title = "Close";
  close.innerHTML = CROSS;
  bar.append(close);
  body.append(...help.childNodes);
  help.append(bar, body);

  const button = document.createElement("button");
  button.type = "button";
  button.className = "hl-help-toggle";
  // "How to play Kakuro" says "How to play"; an app with no game of its own titles
  // its window "About Word Finder", and the button says "About this app".
  const label = !title || /^\s*How to play/i.test(title.textContent) ? "How to play" : "About this app";
  button.setAttribute("aria-label", label);
  button.setAttribute("aria-haspopup", "dialog");
  button.title = label;
  button.innerHTML = QUESTION;
  // Left of the light / dark switch, and before it in the tab order.
  const theme = header.querySelector(".hl-theme-toggle");
  if (theme) theme.before(button);
  else header.append(button);

  button.addEventListener("click", () => {
    help.showModal();
    body.scrollTop = 0;
    close.focus();
  });
  close.addEventListener("click", () => help.close());
  // A tap on the dimmed page around the window lands on the dialog itself. Only a
  // press that starts there too counts, so selecting text and letting go outside
  // the window doesn't close it.
  let downOutside = false;
  help.addEventListener("pointerdown", (e) => { downOutside = e.target === help; });
  help.addEventListener("click", (e) => {
    if (e.target === help && downOutside) help.close();
    downOutside = false;
  });
  help.addEventListener("close", () => button.focus());
  // Keys typed in the window stay in it, so they never reach the board behind it. Escape
  // still closes it, and Tab still moves around in it: those are the browser's own.
  help.addEventListener("keydown", (e) => e.stopPropagation());
})();
