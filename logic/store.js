/* Hatchlings store: saving an app's state in the browser, and an undo history.

   Every app saves the same way: read the save, or start fresh if it's missing
   or broken; write the save, or carry on without one in private browsing or
   when storage is full. This file does that once, so a broken save never
   stops an app loading. Without localStorage (in Node, say) reads give the
   fallback and writes do nothing.

   In a page:  <script src="../../logic/store.js"></script>  then HLStore.read("boggle")
   In Node:    const HLStore = require("../../logic/store.js"); */
(function (root) {
  "use strict";

  const storage = () => {
    try {
      return root.localStorage || null;
    } catch (e) {
      return null; // some browsers refuse access outright
    }
  };

  /**
   * The saved value under `key`, or `fallback` if there's none or it can't be read.
   * Always check what comes back: a save from an older version can hold anything.
   * An app that renamed its key reads the old one the same way when the new one is missing:
   *   const saved = HLStore.read(KEY) || upgrade(HLStore.read(OLD_KEY));
   */
  function read(key, fallback = null) {
    const store = storage();
    if (!store) return fallback;
    try {
      const text = store.getItem(key);
      const value = text === null ? null : JSON.parse(text);
      return value === null ? fallback : value;
    } catch (e) {
      return fallback; // broken: start fresh
    }
  }

  /**
   * Save `value` under `key`. Returns true if it was saved.
   * If storage is full and `shrink` is given, shrink(value) is called to make
   * it smaller (it returns false when it can't) and the save is tried again.
   */
  function write(key, value, { shrink } = {}) {
    const store = storage();
    if (!store) return false;
    for (let tries = 0; tries < 30; tries++) {
      try {
        store.setItem(key, JSON.stringify(value));
        return true;
      } catch (e) {
        if (!shrink || shrink(value) === false) return false;
      }
    }
    return false;
  }

  /** Delete the save under `key`. */
  function forget(key) {
    const store = storage();
    try {
      if (store) store.removeItem(key);
    } catch (e) { /* nothing to do */ }
  }

  /**
   * An undo history that keeps at most `limit` steps, dropping the oldest.
   *   const history = HLStore.history(200, saved.history);
   *   history.push(state); state = next;   // before each change
   *   if (history.canUndo()) state = history.undo();
   *   HLStore.write(key, { state, history: history.list });
   * `list` is the plain array, to save. `start` is an earlier list, from a save;
   * pass `normalize` to check each step of it.
   */
  function history(limit = 200, start = [], normalize = (x) => x) {
    const list = Array.isArray(start) ? start.slice(-limit).map(normalize) : [];
    return {
      list,
      push(step) {
        list.push(step);
        if (list.length > limit) list.splice(0, list.length - limit);
      },
      undo: () => list.pop(),
      canUndo: () => list.length > 0,
      clear() { list.length = 0; },
      /** Drop the oldest half: for write()'s `shrink` when storage is full. */
      halve() {
        if (list.length < 2) return false;
        list.splice(0, Math.ceil(list.length / 2));
        return true;
      },
      get length() { return list.length; },
    };
  }

  const api = { read, write, forget, history };
  root.HLStore = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
