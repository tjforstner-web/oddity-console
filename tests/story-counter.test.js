"use strict";

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

test("legacy story counter builds DOM nodes with textContent, never HTML parsing", () => {
  const source = fs.readFileSync(path.join(__dirname, "../site/js/counter.js"), "utf8");
  const children = [];
  const classes = new Set();
  const element = {
    classList: {
      add(name) { classes.add(name); },
      remove(name) { classes.delete(name); }
    },
    appendChild(node) { children.push(node); }
  };
  Object.defineProperty(element, "textContent", {
    get() { return children.map(node => node.textContent).join(""); },
    set(value) { children.length = 0; this.plainText = String(value); }
  });
  Object.defineProperty(element, "innerHTML", {
    set() { throw new Error("unsafe HTML sink must not be used"); }
  });
  const document = {
    querySelectorAll(selector) {
      assert.equal(selector, "[data-dblpenny-counter]");
      return [element];
    },
    createElement(tagName) {
      return { tagName: tagName.toUpperCase(), className: "", textContent: "" };
    }
  };
  class FixedDate extends Date {
    constructor(...args) { super(...(args.length ? args : ["2026-12-30T12:00:00Z"])); }
    static now() { return Date.parse("2026-12-30T12:00:00Z"); }
  }
  const window = {};
  vm.runInNewContext(source, {
    window, document, Date: FixedDate, Intl, module: { exports: {} }
  });
  assert.equal(window.DBLPENNY_COUNTER.MAX_DAY, 30);
  assert.deepEqual(children.map(node => node.tagName), ["P", "P", "P"]);
  assert.deepEqual(children.map(node => node.className), [
    "story-counter-day", "story-counter-amount", "story-counter-note"
  ]);
  assert.match(element.textContent, /Story complete/);
  assert.doesNotMatch(source, /\.innerHTML\s*=/);
});
