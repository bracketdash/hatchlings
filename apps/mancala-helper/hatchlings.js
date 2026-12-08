/* Hatchlings: the light / dark switch in the top right of every header.
   The theme line in <head> applies the saved choice before the page paints;
   this file only adds the button. Load it with defer, after that line:
     <script src="hatchlings.js" defer></script>
   The choice is saved as "hl-theme" and shared by every app on the site. */
(() => {
  const root = document.documentElement;
  const header = document.querySelector(".header");
  if (!header || header.querySelector(".hl-theme-toggle")) return;

  const dark = window.matchMedia("(prefers-color-scheme: dark)");
  const isDark = () => root.dataset.hlTheme === "dark" || (root.dataset.hlTheme !== "light" && dark.matches);

  // A moon (go dark) or a sun (go light), drawn in the header's text colour.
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
