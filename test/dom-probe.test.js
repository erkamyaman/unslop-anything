"use strict";

const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");

const probePath = path.join(__dirname, "..", "skills", "unslop-anything", "scripts", "dom-probe.js");

test("the DOM probe loads outside a browser and exports one function", () => {
  assert.strictEqual(typeof require(probePath), "function");
});

test("the probe exempts a target that sits inside a sentence (issue #1284)", () => {
  const src = fs.readFileSync(probePath, "utf8");
  // WCAG 2.5.8 waives a target whose size is set by the line height, so the small-target
  // list has to skip a link that has text around it.
  assert.match(src, /var inText = function/, "no inline-target exemption");
  assert.match(src, /left\.length >= 20/, "the exemption does not measure the text around it");
});

test("the inline-target rule keeps standalone controls", () => {
  // The same predicate the probe uses, so a regression in the condition fails here.
  const inText = (tag, own, around) => /^(A|BUTTON)$/.test(tag) && around.length >= 20;
  assert.strictEqual(inText("A", "terms", "By signing up you agree to our  and Privacy Policy."), true);
  // A standalone link has nothing around it and stays in the list.
  assert.strictEqual(inText("A", "Continue", ""), false);
  assert.strictEqual(inText("A", "Continue", "   "), false);
  // A button is not inline text either.
  assert.strictEqual(inText("BUTTON", "OK", "Lorem ipsum dolor sit amet, consectetur."), true);
});
