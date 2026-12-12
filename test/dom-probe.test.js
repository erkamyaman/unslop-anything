"use strict";

const test = require("node:test");
const assert = require("node:assert");
const path = require("path");

const probePath = path.join(__dirname, "..", "skills", "unslop-anything", "scripts", "dom-probe.js");

test("the DOM probe loads outside a browser and exports one function", () => {
  assert.strictEqual(typeof require(probePath), "function");
});

test("the DOM probe reads each aria-labelledby reference in order (issue #1282)", (t) => {
  const control = (attributes, textContent = "") => ({
    tagName: "BUTTON",
    getAttribute: (name) => attributes[name] ?? null,
    getBoundingClientRect: () => ({ width: 20, height: 20, right: 20 }),
    textContent,
    outerHTML: "<button></button>",
  });
  const controls = [
    control({ "aria-labelledby": "empty missing\t verb\n object" }),
    control({ "aria-labelledby": "empty missing" }, "Cancel"),
    control({ "aria-labelledby": "verb object", "aria-label": "Keep override" }),
  ];
  const labels = new Map([["empty", " "], ["verb", " Save "], ["object", " draft "]]);
  globalThis.getComputedStyle = () => ({});
  globalThis.document = {
    querySelector: () => null,
    getElementById: (id) => labels.has(id) ? { textContent: labels.get(id) } : null,
    documentElement: { scrollWidth: 0 },
    body: { querySelectorAll: (selector) => selector.startsWith("button,") ? controls : [] },
    createTreeWalker: () => ({ nextNode: () => null }),
  };
  t.after(() => {
    delete globalThis.getComputedStyle;
    delete globalThis.document;
  });

  const { noName, small } = require(probePath)();
  assert.deepStrictEqual(noName, []);
  assert.deepStrictEqual(small, ["Save draft 20x20", "Cancel 20x20", "Keep override 20x20"]);
});
