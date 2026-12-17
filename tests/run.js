/* Run every test in the directory: each app's tests/*.test.js (or .test.cjs),
   plus the shared code's tests in tests/words and tests/logic, and tests/shared.test.js. Each file runs on its own and sets a
   failing exit code if any check fails.

     npm test                 everything
     npm test -- wordle quixo just the folders whose path includes one of these words */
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
  __dirname, // shared.test.js: the shared code is current and in use
  path.join(__dirname, "words"),
  path.join(__dirname, "logic"),
  ...fs.readdirSync(path.join(ROOT, "apps")).sort().map((d) => path.join(ROOT, "apps", d, "tests")),
];
const files = dirs.flatMap(testsIn).filter((f) => !only.length || only.some((w) => f.includes(w)));

const failed = [];
const started = Date.now();
for (const file of files) {
  const name = path.relative(ROOT, file).replace(/\\/g, "/");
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
