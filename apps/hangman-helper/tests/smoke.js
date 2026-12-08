"use strict";

/* End-to-end tests: drive the real page in an iframe. */
(async () => {
  const frame = document.getElementById("app");
  const out = document.getElementById("results");
  const summary = document.getElementById("summary");
  await Promise.all(["../index.html", "../app.js", "../solver.js", "../puzzles.js", "../styles.css"]
    .map((u) => fetch(u, { cache: "reload" })));
  let win, doc, passed = 0, failed = 0;
  const failures = [];

  function check(name, cond, detail = "") {
    const li = document.createElement("li");
    li.className = cond ? "pass" : "fail";
    li.textContent = (cond ? "✓ " : "✗ ") + name + (cond || !detail ? "" : ` (${detail})`);
    out.appendChild(li);
    if (cond) passed++;
    else { failed++; failures.push(name + (detail ? ` (${detail})` : "")); }
  }
  const eq = (name, got, want) => check(name, JSON.stringify(got) === JSON.stringify(want), `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
  async function section(name, fn) {
    const h = document.createElement("li");
    h.style.listStyle = "none";
    h.style.marginTop = "8px";
    h.innerHTML = `<b>${name}</b>`;
    out.appendChild(h);
    try { await fn(); } catch (err) { check(`${name}: no errors`, false, err.message); console.error(err); }
  }
  const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));

  async function load() {
    await new Promise((res) => { frame.onload = res; frame.src = "../index.html?t=" + Date.now(); });
    win = frame.contentWindow;
    doc = win.document;
    for (let i = 0; i < 500 && !(win.HangmanApp && win.HangmanApp.dict); i++) await tick(20);
  }

  const $ = (s) => doc.querySelector(s);
  const $$ = (s) => [...doc.querySelectorAll(s)];
  const box = (l) => $$(".letterbox")["abcdefghijklmnopqrstuvwxyz".indexOf(l)];
  const odds = (l) => box(l).querySelector(".probability").textContent;
  const suggested = () => $$(".letterbox.suggested").map((b) => b.querySelector(".letter").textContent);
  const click = (node) => node.dispatchEvent(new win.MouseEvent("click", { bubbles: true, cancelable: true }));
  function type(text) {
    const t = $("textarea");
    t.value = text;
    t.dispatchEvent(new win.Event("input", { bubbles: true }));
  }

  await section("A fresh page", async () => {
    await load();
    check("the word lists load", !!win.HangmanApp.dict);
    eq("26 letters", $$(".letterbox").length, 26);
    eq("no odds yet", $$(".probability").every((p) => p.textContent === "-"), true);
    eq("nothing suggested", suggested(), []);
    eq("the same board box as before", [$("textarea").maxLength, $("textarea").placeholder], [60, "PL?CEH?LDER B??RD F?R EX?MPLE"]);
  });

  await section("Typing a board", async () => {
    type("h?ll? w?rld");
    eq("capitals", $("textarea").value, "H?LL? W?RLD");
    eq("letters on the board are greyed", ["h", "l", "w", "r", "d"].every((l) => box(l).classList.contains("on-board")), true);
    eq("they get no odds", odds("h"), "-");
    eq("one letter is suggested", suggested().length, 1);
    eq("it's O (hello world)", suggested(), ["o"]);
    check("odds are percentages", /^\d+\.\d%$/.test(odds("o")), odds("o"));
    check("O is likely", parseFloat(odds("o")) > 50, odds("o"));
    type("h_ll_");
    eq("underscores become blanks", $("textarea").value, "H?LL?");
    check("and still get advice", suggested().length === 1);
    type("hello");
    eq("no blanks: no advice", suggested(), []);
    eq("and no odds", $$(".probability").every((p) => p.textContent === "-"), true);
  });

  await section("Crossing off letters", async () => {
    type("?A?");
    const first = suggested()[0];
    click(box(first));
    check("a tried letter is crossed off", box(first).classList.contains("crossed-off"));
    eq("it gets no odds", odds(first), "-");
    check("a different letter is suggested", suggested().length === 1 && suggested()[0] !== first, suggested().join());
    click(box(first));
    check("click again to bring it back", !box(first).classList.contains("crossed-off") && suggested()[0] === first);
    click(box("a"));
    check("a letter on the board can't be crossed off", !box("a").classList.contains("crossed-off"));
    click(box("z"));
    type("?AZ?");
    check("typing a crossed-off letter onto the board un-crosses it", !box("z").classList.contains("crossed-off") && box("z").classList.contains("on-board"));
  });

  await section("Odds", async () => {
    type("?????? ?? ??? ?????");
    eq("a blank phrase: E", suggested(), ["e"]);
    const ps = $$(".probability").map((p) => p.textContent).filter((t) => t !== "-").map(parseFloat);
    check("every chance is between 0 and 100", ps.every((p) => p >= 0 && p <= 100), ps.join(","));
    check("most letters get odds", ps.length > 20, ps.length);
    type("Q??CK");
    eq("a sure letter comes first", suggested(), ["u"]);
    eq("and shows as 100%", odds("u"), "100.0%");
    for (const l of "abcdefghijklmnopqrstuvwxyz") if (!"qck".includes(l)) click(box(l));
    eq("nothing left to try: no advice", suggested(), []);
    for (const l of "abcdefghijklmnopqrstuvwxyz") if (box(l).classList.contains("crossed-off")) click(box(l));
  });

  await section("Speed", async () => {
    const t0 = performance.now();
    type("??????????? ???? ?? ??? ??????");
    check("a long blank board answers quickly", performance.now() - t0 < 1500, Math.round(performance.now() - t0) + " ms");
    const t1 = performance.now();
    type("?ATCH");
    check("planning ahead is quick", performance.now() - t1 < 500, Math.round(performance.now() - t1) + " ms");
    check("and gives a letter", suggested().length === 1);
  });

  await section("Random puzzle", async () => {
    await load();
    const link = $(".hl-hint #random");
    check("the help text offers a random puzzle", !!link && /fill with a random puzzle\.$/.test(link.parentElement.textContent));
    click(link);
    const board = $("textarea").value;
    const P = win.HangmanPuzzles;
    const puzzle = P.PUZZLES.find((p) => P.board(p) === board);
    check("fills the board with one of the puzzles", !!puzzle, board);
    check("with blanks to guess", board.includes("?"));
    eq("and the misses crossed off", $$(".letterbox.crossed-off").map((b) => b.querySelector(".letter").textContent.toUpperCase()).join(""),
      [...puzzle.missed].sort().join(""));
    check("the letters showing are marked", [...puzzle.shown].every((l) => box(l.toLowerCase()).classList.contains("on-board")));
    eq("and a letter is suggested", suggested().length, 1);
    click(link);
    check("another click gives another puzzle", $("textarea").value !== board && P.PUZZLES.some((p) => P.board(p) === $("textarea").value));
    type("");
  });

  await section("Phone layout", async () => {
    frame.style.width = "375px";
    await tick(50);
    const over = $$(".container *").filter((el) => el.getBoundingClientRect().right > doc.documentElement.clientWidth + 0.5);
    eq("nothing spills past a 375px screen", over.map((el) => el.className || el.tagName), []);
    frame.style.width = "";
  });

  summary.textContent = `${passed} passed, ${failed} failed`;
  summary.className = failed ? "fail" : "pass";
  window.testResults = { passed, failed, failures };
})();
