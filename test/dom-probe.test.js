"use strict";

const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");

const probePath = path.join(__dirname, "..", "skills", "unslop-anything", "scripts", "dom-probe.js");

test("the DOM probe loads outside a browser and exports one function", () => {
  assert.strictEqual(typeof require(probePath), "function");
});

test("the probe joins every id in aria-labelledby (issue #1282)", () => {
  const src = fs.readFileSync(probePath, "utf8");
  // The attribute is an id list; reading only the first id loses the rest of the name.
  assert.doesNotMatch(src, /l\.split\(\" \"\)\[0\]/, "only the first labelledby id is read");
  assert.match(src, /split\(\/\\s\+\/\)/, "the labelledby list is not split into ids");
});
