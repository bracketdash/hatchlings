/* Run every Node test in the repo: tests/shared.test.js and tests/directory.test.js,
   the shared code's tests in tests/words and tests/logic, then each app's
   tests/*.test.js (or .test.cjs). Each file runs on its own and sets a failing
   exit code if any check fails.

     npm test                 everything
     npm test -- wordle quixo just the files whose path in the repo includes one of these words

   The words are matched against the path from the repo's top (apps/wordle/tests/...),
   not the full path on disk, so a word that happens to be in the folder the repo
   sits in (such as "hatchlings") doesn't pick every file. */
const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const only = process.argv.slice(2);

function testsIn(tests) {
  if (!fs.existsSync(tests)) return [];
  return fs.readdirSync(tests)
    .filter((f) => /\.test\.c?js$/.test(f))
    .map((f) => path.join(tests, f));
}

const dirs = [
  __dirname, // shared.test.js and directory.test.js
  path.join(__dirname, "words"),
  path.join(__dirname, "logic"),
  ...fs.readdirSync(path.join(ROOT, "apps")).sort().map((d) => path.join(ROOT, "apps", d, "tests")),
];
/** The repo-relative path of a test file, with forward slashes: apps/wordle/tests/solver.test.js. */
const nameOf = (file) => path.relative(ROOT, file).replace(/\\/g, "/");
/** The files whose repo-relative path holds one of the words (every file, with no words). */
const pick = (list, words) => list.filter((f) => !words.length || words.some((w) => nameOf(f).includes(w)));
if (require.main !== module) {
  module.exports = { pick, nameOf }; // for tests/logic/helpers.test.js
  return;
}
const files = pick(dirs.flatMap(testsIn), only);

const failed = [];
const started = Date.now();
for (const file of files) {
  const name = nameOf(file);
  const t = Date.now();
  // Each test runs from its app's folder, as its "Run with:" line says.
  const run = spawnSync(process.execPath, [file], { cwd: path.dirname(path.dirname(file)), encoding: "utf8" });
  const lines = (run.stdout + run.stderr).trim().split("\n");
  const secs = ((Date.now() - t) / 1000).toFixed(1);
  if (run.status === 0) {
    console.log(`ok   ${name} (${secs}s): ${lines[lines.length - 1]}`);
  } else {
    failed.push(name);
    console.log(`FAIL ${name} (${secs}s)`);
    console.log(lines.map((l) => "     " + l).join("\n"));
  }
}

const total = ((Date.now() - started) / 1000).toFixed(0);
console.log(`\n${files.length - failed.length} of ${files.length} test files passed in ${total}s.`);
if (failed.length) {
  console.log("Failed: " + failed.join(", "));
  process.exitCode = 1;
}
