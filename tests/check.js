/* Hatchlings check: the small test helpers every test file used to write for itself.

   In Node (each app's tests/*.test.js, run by `npm test`):
     const assert = require("assert");
     const { check, eq, section, done } = require("../../../tests/check.js").suite();
     eq("a corner has 3 neighbors", B.neighbors(4)[0].length, 3);
     check("solves the easy puzzle", solve(EASY) !== null);
     check("throws on nonsense", () => assert.throws(() => parse("?")));
     done();   // prints "12 passed, 0 failed" and fails the run if anything failed

   In a page, load this file first; tests/smoke.js builds on it. */
(function (root) {
  "use strict";

  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const show = (x) => {
    try {
      return typeof x === "string" ? x : JSON.stringify(x);
    } catch (e) {
      return String(x);
    }
  };

  /**
   * A new set of checks. `report(name, ok, detail)` is told about each one
   * (the page uses it to list them); in Node, failures are printed.
   */
  function suite({ report } = {}) {
    const results = { passed: 0, failed: 0, failures: [] };
    let current = "";
    const say = report || ((name, ok, detail) => {
      if (!ok) console.log("FAIL " + name + (detail !== undefined ? ": " + show(detail) : ""));
    });

    /**
     * Record one check. `ok` is true or false, or a function that runs the
     * check: it fails if it throws (as assert does) or returns false.
     */
    function check(name, ok, detail) {
      if (typeof ok === "function") {
        try {
          ok = ok() !== false;
        } catch (e) {
          detail = e.message;
          ok = false;
        }
      }
      const full = current ? current + ": " + name : name;
      if (ok) results.passed++;
      else {
        results.failed++;
        results.failures.push(full + (detail !== undefined ? " (" + show(detail) + ")" : ""));
      }
      say(report ? name : full, !!ok, ok ? undefined : detail); // a page lists checks under their section already
      return !!ok;
    }

    /** Check that `got` and `want` hold the same values. */
    const eq = (name, got, want) => check(name, same(got, want), { got, want });

    /**
     * A group of checks under one heading. Works with async groups too:
     * `await section(...)`. An error thrown inside counts as one failure.
     */
    function section(name, fn) {
      const before = current;
      current = name;
      const fail = (e) => check("no errors", false, e && e.message);
      const end = () => { current = before; };
      try {
        const out = fn();
        if (out && typeof out.then === "function") return out.catch(fail).finally(end);
        end();
        return out;
      } catch (e) {
        fail(e);
        end();
      }
    }

    /**
     * Finish: print "N passed, M failed" (with `extra` in brackets, if given)
     * and, in Node, make the run fail if anything did. Returns the results.
     */
    function done(extra) {
      const line = `${results.passed} passed, ${results.failed} failed` + (extra ? ` (${extra})` : "");
      if (!report) console.log(line);
      if (results.failed && typeof process !== "undefined") process.exitCode = 1;
      results.line = line;
      return results;
    }

    return { check, eq, same, section, done, results };
  }

  const api = { suite, same };
  root.HLCheck = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
