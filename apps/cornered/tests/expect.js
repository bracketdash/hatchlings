/* describe / it / expect, on top of the Hatchlings check kit (tests/check.js).

   Cornered's rules tests were written in this style before the game joined
   Hatchlings; this keeps them as they were while every result goes through
   HLCheck, so `npm test` counts and reports them like any other app's.

     const { describe, it, expect, done } = require("./expect.js");
     describe("Muster", () => { it("places a troop", () => expect(1).toBe(1)); });
     done(); */
"use strict";
const { check, section, done, same } = require("../../../tests/check.js").suite();

const show = (v) => {
  try {
    return JSON.stringify(v);
  } catch (e) {
    return String(v);
  }
};

let group = "";

/** A group of tests, under one heading. */
function describe(name, fn) {
  const before = group;
  group = before ? before + " › " + name : name;
  fn();
  group = before;
}

/** One test: it passes unless an expect() inside it fails or it throws. */
function it(name, fn) {
  section(group, () => check(name, () => { fn(); }));
}

/** expect(actual).toBe(want) and friends: each throws when it doesn't hold. */
function expect(actual) {
  const assert = (ok, msg) => { if (!ok) throw new Error(msg); };
  const api = {
    toBe: (e) => assert(actual === e, `Expected ${show(actual)} to be ${show(e)}`),
    toEqual: (e) => assert(same(actual, e), `Expected ${show(actual)} to equal ${show(e)}`),
    toBeTruthy: () => assert(!!actual, `Expected ${show(actual)} to be truthy`),
    toBeFalsy: () => assert(!actual, `Expected ${show(actual)} to be falsy`),
    toBeGreaterThan: (e) => assert(actual > e, `Expected ${show(actual)} > ${show(e)}`),
    toBeGreaterThanOrEqual: (e) => assert(actual >= e, `Expected ${show(actual)} >= ${show(e)}`),
    toBeLessThan: (e) => assert(actual < e, `Expected ${show(actual)} < ${show(e)}`),
    toBeLessThanOrEqual: (e) => assert(actual <= e, `Expected ${show(actual)} <= ${show(e)}`),
    toContain: (e) => assert(actual != null && actual.indexOf(e) !== -1, `Expected ${show(actual)} to contain ${show(e)}`),
    toMatch: (re) => assert(re.test(actual), `Expected ${show(actual)} to match ${re}`),
    toThrow: () => {
      let threw = false;
      try {
        actual();
      } catch (e) {
        threw = true;
      }
      assert(threw, "Expected the function to throw");
    },
  };
  api.not = {
    toBe: (e) => assert(actual !== e, `Expected ${show(actual)} not to be ${show(e)}`),
    toEqual: (e) => assert(!same(actual, e), `Expected the values to differ: ${show(actual)}`),
    toContain: (e) => assert(actual == null || actual.indexOf(e) === -1, `Expected ${show(actual)} not to contain ${show(e)}`),
  };
  return api;
}

module.exports = { describe, it, expect, done };
