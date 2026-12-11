"use strict";

const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");

const probePath = path.join(__dirname, "..", "skills", "unslop-anything", "scripts", "dom-probe.js");

test("the DOM probe loads outside a browser and exports one function", () => {
  assert.strictEqual(typeof require(probePath), "function");
});

test("the probe reads the alt of an image inside a control (issue #1281)", () => {
  const src = fs.readFileSync(probePath, "utf8");
  // A logo link or an icon button is named by the alt its image carries.
  assert.match(src, /querySelector\('img\[alt\]'\)/, "the alt of an inner image is not read");
  assert.match(src, /alt \|\| ""/, "the alt does not fall back to the other sources");
});
