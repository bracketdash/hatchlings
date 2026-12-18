/* Hatchlings smoke: the browser test kit. It drives an app's real page in a
   375px frame, like a phone, through its real controls.

   An app's tests/run.html only needs its title and three scripts:
     <title>Boggle Solver feature tests</title>
     <script src="../../../tests/check.js"></script>
     <script src="../../../tests/smoke.js"></script>
     <script src="smoke.js"></script>

   and its tests/smoke.js:
     HLSmoke.run({ key: "boggle", note: "The solver has its own suite: node tests/solver.test.js." }, async (t) => {
       await t.load(null);                           // a fresh start, with nothing saved
       await t.section("Typing a board", async () => {
         await t.type(t.$("#board .cell"), "c");
         t.check("the letter is in", t.$("#board .cell").value === "c");
         t.fitsPhone();
       });
     });

   The app's save under `key` is put back afterwards, so running the tests
   doesn't lose your game. Serve the repo over http: browsers block the
   frame on file:// pages. */
(function (root) {
  "use strict";

  const STYLE = `
    body { font: 14px/1.4 system-ui, sans-serif; margin: 16px; display: grid; grid-template-columns: 420px 1fr; gap: 16px; }
    #summary { font-size: 1.2rem; font-weight: 700; margin-bottom: 8px; }
    .pass { color: #1d7a36; } .fail { color: #c0392b; font-weight: 600; }
    .head { list-style: none; margin-top: 8px; font-weight: 700; }
    ol { padding-left: 20px; margin: 0; max-height: 90vh; overflow: auto; }
    iframe { width: 375px; height: 92vh; border: 1px solid #ccc; border-radius: 8px; }`;

  /** Make the page: a summary line, the list of checks, and the frame. */
  function layout(note) {
    const doc = root.document;
    const style = doc.createElement("style");
    style.textContent = STYLE;
    doc.head.appendChild(style);
    doc.body.innerHTML = `<div><div id="summary">Running…</div>
      <p>Drives the real app in the frame (375px wide, like a phone). Anything it saves is put back afterwards.
      Serve the repo over http (e.g. <code>python -m http.server</code> from its top folder): browsers block the frame on file:// pages.
      ${note || ""}</p><ol id="results"></ol></div><iframe id="app" title="The app under test"></iframe>`;
    return { summary: doc.getElementById("summary"), out: doc.getElementById("results"), frame: doc.getElementById("app") };
  }

  /**
   * Run the tests. Options:
   *   key     the app's localStorage key (or a list of keys), saved and put back afterwards
   *   page    the page to test (default "../index.html")
   *   fresh   files to fetch again first, so an edit isn't hidden by the browser's cache
   *   note    a line under the heading, such as where the Node tests are
   * `tests(t)` gets the helpers below.
   */
  async function run({ key, page = "../index.html", fresh = [], note } = {}, tests) {
    const { summary, out, frame } = layout(note);
    const keys = [].concat(key || []);
    const backup = keys.map((k) => [k, localStorage.getItem(k)]);

    const t = root.HLCheck.suite({
      report(name, ok, detail) {
        const li = document.createElement("li");
        li.className = ok ? "pass" : "fail";
        li.textContent = (ok ? "✓ " : "✗ ") + name + (ok || detail === undefined ? "" : ` (${typeof detail === "string" ? detail : JSON.stringify(detail)})`);
        out.appendChild(li);
      },
    });
    const section = t.section;
    t.section = (name, fn) => {
      const h = document.createElement("li");
      h.className = "head";
      h.textContent = name;
      out.appendChild(h);
      return section(name, fn);
    };

    t.frame = frame;
    let win = null;
    let doc = null;
    Object.defineProperty(t, "win", { get: () => win });
    Object.defineProperty(t, "doc", { get: () => doc });

    /** Wait `ms` milliseconds. */
    t.tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

    /** Wait until `test()` is true, checking every `every` ms, for at most `max` ms. Returns whether it came true. */
    t.until = async (test, { every = 20, max = 10000 } = {}) => {
      for (let waited = 0; waited <= max; waited += every) {
        try {
          if (test()) return true;
        } catch (e) { /* not ready yet */ }
        await t.tick(every);
      }
      return false;
    };

    /**
     * Load the page afresh with `saved` under the first key: null for nothing
     * saved (every key is cleared), a string to save as it is (say, broken JSON), anything else as
     * JSON, or undefined to leave the save alone. `query` is added to the URL.
     */
    t.load = async (saved, { query = "" } = {}) => {
      if (keys.length && saved !== undefined) {
        if (saved === null) keys.forEach((k) => localStorage.removeItem(k));
        else localStorage.setItem(keys[0], typeof saved === "string" ? saved : JSON.stringify(saved));
      }
      await new Promise((res) => {
        frame.onload = res;
        frame.src = page + "?t=" + Date.now() + (query ? "&" + query.replace(/^[?&]/, "") : "");
      });
      win = frame.contentWindow;
      doc = win.document;
      await t.tick(20);
    };

    t.$ = (s) => doc.querySelector(s);
    t.$$ = (s) => [...doc.querySelectorAll(s)];

    /** Click as a person does (a real click event, which bubbles). */
    t.click = async (el, wait = 10) => {
      el.dispatchEvent(new win.MouseEvent("click", { bubbles: true, cancelable: true }));
      await t.tick(wait);
    };
    /** Type into a field: the new text replaces what was there. */
    t.type = async (el, text, wait = 10) => {
      el.focus();
      el.value = text;
      el.dispatchEvent(new win.InputEvent("input", { bubbles: true, data: text }));
      await t.tick(wait);
    };
    /** Press a key, such as "ArrowLeft" or "Backspace", on `el` (default: the page). */
    t.key = async (el, key, wait = 10, more = {}) => {
      const target = el || doc.activeElement || doc.body;
      if (target.focus) target.focus();
      target.dispatchEvent(new win.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...more }));
      await t.tick(wait);
    };
    /** Pick a value in a select (or set a field) and tell the page it changed. */
    t.choose = async (el, value, wait = 20) => {
      el.value = value;
      el.dispatchEvent(new win.Event("input", { bubbles: true }));
      el.dispatchEvent(new win.Event("change", { bubbles: true }));
      await t.tick(wait);
    };
    /**
     * MinnieMax games: choose who plays each side in the control bar's P1 and P2 rows, by
     * the button's name ("Manual", "Low", "Mid" or "High"), as a person would. Leave a
     * side out (or undefined) to keep its choice. With no names, says what each row has
     * chosen, such as ["Manual", "Mid"].
     */
    t.players = async (p1, p2, wait = 20) => {
      const bar = doc.querySelector(".minniemax").shadowRoot;
      const row = (n) => bar.querySelector(`.player[data-player="${n}"]`);
      if (p1 === undefined && p2 === undefined) {
        return [1, 2].map((n) => (row(n).querySelector('[aria-pressed="true"]') || {}).textContent);
      }
      // Manual first, so a swap never has MinnieMax playing both sides for a moment.
      const order = [[1, p1], [2, p2]].sort((a, b) => (b[1] === "Manual") - (a[1] === "Manual"));
      for (const [n, name] of order) {
        if (name === undefined) continue;
        const button = [...row(n).querySelectorAll("button[data-side]")].find((b) => b.textContent === name);
        if (!button) throw new Error(`No "${name}" in the control bar's P${n} row`);
        button.click();
        await t.tick(wait);
      }
      return t.players();
    };
    /**
     * MinnieMax games: tick (true) or untick (false) the control bar's "Highlight best move"
     * checkbox, as a person would. Either way, or with nothing given, says how it is now:
     * { on, grayed }, grayed while MinnieMax plays both sides.
     */
    t.highlight = async (on, wait = 20) => {
      const box = doc.querySelector(".minniemax").shadowRoot.querySelector(".highlight input");
      if (on !== undefined && box.checked !== on) {
        if (box.disabled) throw new Error("Highlight best move is grayed out");
        box.click();
        await t.tick(wait);
      }
      return { on: box.checked, grayed: box.disabled };
    };
    /** MinnieMax games: is MinnieMax thinking for `player` (1 or 2), or for either with no player? */
    t.thinking = (player) => player
      ? doc.querySelector(".minniemax").shadowRoot.querySelector(`.player[data-player="${player}"] .thinking-orb`).classList.contains("active")
      : doc.querySelector(".minniemax").getAttribute("aria-busy") === "true";
    /** Paste text into `el` (default: the page). */
    t.paste = async (el, text, wait = 20) => {
      const target = el || doc;
      if (target.focus) target.focus();
      const data = new win.DataTransfer();
      data.setData("text/plain", text);
      target.dispatchEvent(new win.ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
      await t.tick(wait);
    };

    /** The design rule every app keeps: nothing spills past a phone screen. */
    t.fitsPhone = (name = "nothing spills past a phone screen") =>
      t.check(name, doc.documentElement.scrollWidth <= win.innerWidth, doc.documentElement.scrollWidth);

    /** The design rule that keeps an app usable from a keyboard: every one of `elements`
        is a real <button> (so Tab reaches it and Enter or Space presses it) with a name
        a screen reader can say. Fails on an empty list, and names the first bad one. */
    t.buttons = (name, elements) => {
      const list = [...elements];
      const bad = list.find((el) => el.tagName !== "BUTTON" || el.type !== "button" ||
        !((el.getAttribute("aria-label") || el.textContent).trim() || el.title));
      return t.check(name, list.length > 0 && !bad, bad ? bad.outerHTML.slice(0, 120) : list.length);
    };

    /** Run `fn` with the frame `width` pixels wide (a laptop is 1440), then put it back. */
    t.wide = async (width, fn) => {
      frame.style.width = width + "px";
      await t.tick(100);
      try {
        await fn();
      } finally {
        frame.style.width = "";
        await t.tick(50);
      }
    };

    try {
      await Promise.all(fresh.map((u) => fetch(u, { cache: "reload" }).catch(() => {})));
      await tests(t);
    } catch (e) {
      t.check("the tests ran to the end", false, e.message);
      console.error(e);
    } finally {
      for (const [k, v] of backup) {
        if (v === null) localStorage.removeItem(k);
        else localStorage.setItem(k, v);
      }
    }

    const { passed, failed, failures } = t.results;
    summary.textContent = failed ? `${failed} failed, ${passed} passed` : `All ${passed} checks passed`;
    summary.className = failed ? "fail" : "pass";
    root.testResults = { passed, failed, failures };
    return root.testResults;
  }

  root.HLSmoke = { run };
})(typeof globalThis !== "undefined" ? globalThis : this);
