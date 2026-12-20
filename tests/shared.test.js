// Keeps the shared code current and in use. Run with: node tests/shared.test.js (or npm test).
//
// The apps share code in logic/ and words/. This checks, without a browser:
//   - every shared file and list is in its README table, and each table's "Used by"
//     names exactly the apps whose pages load it;
//   - every shared function has a test, and every page's shared scripts exist;
//   - no app does by hand what a shared helper does (saving, random picks,
//     shuffling, neighbors, combinations, word tries, letter frequencies, Wordle's colors);
//   - every app has its tests and says so in its README;
//   - logic/minnie-max.js still matches the minnie-max repo, when it's next door.
// When this fails, the message says what to change. A new helper means a new row
// in its README and a new rule below if apps used to write it themselves.
const fs = require("fs");
const path = require("path");
const { check, eq, section, done } = require("./check.js").suite();

const ROOT = path.join(__dirname, "..");
const read = (...p) => fs.readFileSync(path.join(ROOT, ...p), "utf8");
const exists = (...p) => fs.existsSync(path.join(ROOT, ...p));
const sorted = (list) => [...new Set(list)].sort();

// Each app: its folder, the name on its page, the shared scripts its page loads, its own scripts.
const apps = fs.readdirSync(path.join(ROOT, "apps")).filter((d) => exists("apps", d, "index.html")).sort().map((dir) => {
  const html = read("apps", dir, "index.html");
  const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
  const own = fs.readdirSync(path.join(ROOT, "apps", dir)).filter((f) => f.endsWith(".js"))
    .concat(exists("apps", dir, "ui") ? fs.readdirSync(path.join(ROOT, "apps", dir, "ui")).filter((f) => f.endsWith(".js")).map((f) => "ui/" + f) : []);
  return {
    dir,
    name: (html.match(/<h1>([^<]+)<\/h1>/) || [, dir])[1].trim(),
    html,
    shared: scripts.filter((s) => s.startsWith("../../")).map((s) => s.slice(6)),
    own: own.map((f) => ({ file: f, text: read("apps", dir, f) })),
  };
});

/** The apps a README "Used by" cell names, by the name on each app's page (with or without "Helper", "Solver" and so on).
    Longer names go first and are taken out once found, so "Hardest Wordle" doesn't also count as "Wordle". */
function named(cell) {
  let rest = cell;
  const found = [];
  for (const { name, dir } of [...apps].sort((a, b) => b.name.length - a.name.length)) {
    const short = name.replace(/ (Helper|Solver|Automator|Companion|Tracker)$/, "");
    for (const n of [name, short]) {
      const re = new RegExp(`(^|[^\\w-])${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^\\w-])`, "g");
      if (re.test(rest)) {
        found.push(dir);
        rest = rest.replace(re, "$1 $2");
        break;
      }
    }
  }
  return found;
}
/** The rows of the first markdown table whose header starts with `first`, as arrays of cells. */
function table(markdown, first) {
  const lines = markdown.split("\n");
  const start = lines.findIndex((l) => l.startsWith(`| ${first} |`));
  const rows = [];
  for (let i = start + 2; start >= 0 && i < lines.length && lines[i].startsWith("|"); i++) {
    rows.push(lines[i].split("|").slice(1, -1).map((c) => c.trim()));
  }
  return rows;
}
const loading = (file) => apps.filter((a) => a.shared.includes(file)).map((a) => a.dir);

section("logic/README.md lists every helper, and who uses it", () => {
  const rows = table(read("logic", "README.md"), "File");
  const listed = rows.map((r) => r[0].replace(/`/g, ""));
  eq("every logic/*.js has a row (add one for a new file)", sorted(listed), sorted(fs.readdirSync(path.join(ROOT, "logic")).filter((f) => f.endsWith(".js"))));
  for (const [file, , , usedBy] of rows) {
    const f = file.replace(/`/g, "");
    eq(`${f}: "Used by" names exactly the apps that load it`, sorted(named(usedBy)), sorted(loading("logic/" + f)));
  }
});

section("words/README.md lists every word list, and who uses it", () => {
  const rows = table(read("words", "README.md"), "List");
  const listed = rows.map((r) => r[0].replace(/`/g, ""));
  eq("every words/data/*.js has a row", sorted(listed), sorted(fs.readdirSync(path.join(ROOT, "words", "data")).filter((f) => f.endsWith(".js")).map((f) => f.slice(0, -3))));
  for (const [list, , , usedBy] of rows) {
    const l = list.replace(/`/g, "");
    check(`${l}: built into words/data/${l}.js`, exists("words", "data", l + ".js"));
    eq(`${l}: "Used by" names exactly the apps that load it`, sorted(named(usedBy)), sorted(loading(`words/data/${l}.js`)));
  }
  eq("an app that loads a list loads words.js too", apps.filter((a) => a.shared.some((s) => s.startsWith("words/data/")) && !a.shared.includes("words/words.js")).map((a) => a.dir), []);
});

section("every shared function has a test", () => {
  const tests = (dir) => fs.readdirSync(path.join(__dirname, dir)).filter((f) => f.endsWith(".js")).map((f) => read("tests", dir, f)).join("\n");
  const logicTests = tests("logic"), wordTests = tests("words");
  for (const f of fs.readdirSync(path.join(ROOT, "logic")).filter((f) => f.endsWith(".js") && f !== "minnie-max.js")) {
    const untested = Object.keys(require(path.join(ROOT, "logic", f))).filter((k) => !new RegExp(`\\.${k}\\b`).test(logicTests));
    eq(`logic/${f}: every export is used in tests/logic/`, untested, []);
  }
  const words = require(path.join(ROOT, "words", "words.js"));
  eq("words/words.js: every export is used in tests/words/", Object.keys(words).filter((k) => !new RegExp(`\\b${k}\\b`).test(wordTests)), []);
  eq("words/words.js: every export is in words/README.md", Object.keys(words).filter((k) => !read("words", "README.md").includes(k)), []);
});

section("every page's shared files exist", () => {
  const missing = apps.flatMap((a) => [...a.html.matchAll(/(?:src|href)="\.\.\/\.\.\/([^"#?]+)"/g)].map((m) => m[1]).filter((p) => !exists(p)).map((p) => `${a.dir}: ${p}`));
  eq("no broken links to design/, logic/ or words/", missing, []);
});

section("no app does by hand what a shared helper does", () => {
  // [what to look for, what to use instead]. Lines ending in "// shared-ok: why" are let through.
  const RULES = [
    [/localStorage(?!Key)/, "HLStore.read / HLStore.write (logic/store.js), or MinnieMax's localStorageKey"],
    [/Math\.random\(\)\s*[*-]/, "HLRandom.another (a random item), HLRandom.shuffle, or HLDice.roll"],
    [/sort\(\s*\(\)\s*=>\s*Math\.random/, "HLRandom.shuffle (a fair shuffle)"],
    [/function\s+(shuffle|another|seeded)\b/, "logic/random.js"],
    [/function\s+(combinations|subsets|permutations)\b/, "HLCombos (logic/combos.js)"],
    [/function\s+(neighbors|rowCol|distance)\b|for\s*\(\s*let\s+d[rc]\s*=\s*-1\s*;/, "HLGrid (logic/grid.js)"],
    [/function\s+(lines|windows|allLines)\b|lines\.push\(Array\.from/, "HLGrid.lines (logic/grid.js), every straight line of N squares"],
    [/function\s+(outcomes|rollMany|diceOf|countsOf)\b/, "HLDice (logic/dice.js)"],
    [/function\s+(compileTrie|parseTrie|encodeTrie|trieWords|wordCosts)\b|etaoin/i, "HLWords (words/words.js)"],
    [/unclaimed\[/, "HLCodes.colors (logic/codes.js), Wordle's colors"],
  ];
  for (const [pattern, instead] of RULES) {
    const found = apps.flatMap((a) => a.own.flatMap(({ file, text }) => text.split("\n")
      .map((line, i) => [line, i + 1])
      .filter(([line]) => pattern.test(line) && !/\/\/ shared-ok:/.test(line))
      .map(([, n]) => `apps/${a.dir}/${file}:${n}`)));
    eq(`${pattern.source.slice(0, 40)}… → use ${instead}`, found, []);
  }
  // The theme line in <head> is the one place a page reads localStorage itself.
  const pages = apps.filter((a) => (a.html.match(/localStorage/g) || []).length !== 1).map((a) => a.dir);
  eq("each page reads localStorage only in the theme line", pages, []);
});

section("every app has its tests, and its README says how to run them", () => {
  // Apps with no logic of their own to test in Node, and why.
  const NO_NODE_TESTS = { "dice-sandbox": "rolling is HLDice.roll; the rest is the page" };
  for (const a of apps) {
    const dir = path.join(ROOT, "apps", a.dir, "tests");
    const files = fs.existsSync(dir) ? fs.readdirSync(dir) : [];
    const node = files.filter((f) => /\.test\.c?js$/.test(f));
    check(`${a.dir}: a browser suite, tests/run.html and tests/smoke.js`, files.includes("run.html") && files.includes("smoke.js"));
    check(`${a.dir}: Node tests in tests/*.test.js`, node.length > 0 || NO_NODE_TESTS[a.dir]);
    const readme = read("apps", a.dir, "README.md");
    eq(`${a.dir}: README.md names each test`, node.concat("run.html").filter((f) => !readme.includes(`tests/${f}`)), []);
    if (files.includes("run.html")) {
      const html = read("apps", a.dir, "tests", "run.html");
      check(`${a.dir}: run.html loads the test kits`, html.includes("../../../tests/check.js") && html.includes("../../../tests/smoke.js") && html.includes('src="smoke.js"'));
    }
  }
});

section("every app has a How to play (or About) window", () => {
  // Apps with no game of their own explain themselves instead: "About Word Finder".
  // A commercial board game gets a short sketch, not its whole rulebook.
  const ABOUT = {
    "dice-sandbox": "a tray of dice for any game, not a game of its own",
    "spots": "a commercial board game; the window sketches it and what the helper does",
    "terraforming-mars": "a commercial board game; the window sketches it and what the tracker does",
    "word-finder": "a word lookup for many games, not one game",
  };
  for (const a of apps) {
    const dialogs = a.html.match(/<dialog class="hl-help"[^>]*>[\s\S]*?<\/dialog>/g) || [];
    eq(`${a.dir}: one <dialog class="hl-help">, right after </main>`, dialogs.length === 1 && /<\/main>\s*<dialog class="hl-help"/.test(a.html), true);
    if (dialogs.length !== 1) continue;
    const want = ABOUT[a.dir] ? "About" : "How to play";
    check(`${a.dir}: the window starts with <h2>${want} …</h2>`, new RegExp(`^<dialog class="hl-help"[^>]*>\\s*<h2>${want} [^<]+</h2>`).test(dialogs[0]));
    check(`${a.dir}: the window uses no classes, ids or styles (the design system styles it)`, !/\s(class|id|style)="/.test(dialogs[0].replace(/^<dialog[^>]*>/, "")));
    if (!ABOUT[a.dir]) check(`${a.dir}: the window has some <h3> sections`, (dialogs[0].match(/<h3>/g) || []).length >= 1);
  }
});

section("logic/minnie-max.js is the minnie-max repo's, unchanged", () => {
  const next = path.join(ROOT, "..", "minnie-max", "minnie-max.js");
  if (!fs.existsSync(next)) return check("(the minnie-max repo isn't next door; skipped)", true);
  check("the same as ../minnie-max/minnie-max.js (copy it over after changing it there)", read("logic", "minnie-max.js") === fs.readFileSync(next, "utf8"));
});

done();
