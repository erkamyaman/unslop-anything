"use strict";

const test = require("node:test");
const assert = require("node:assert");
const path = require("path");

const probePath = path.join(__dirname, "..", "skills", "unslop-anything", "scripts", "dom-probe.js");

test("the DOM probe loads outside a browser and exports one function", () => {
  assert.strictEqual(typeof require(probePath), "function");
});

test("DOM probe measures contrast for oklch() text and background colors (issue #1283)", () => {
  const probe = require(probePath);
  const styles = new WeakMap();
  const makeEl = (tag, style, parentElement = null) => {
    const el = {
      tagName: tag.toUpperCase(),
      className: "",
      textContent: "",
      outerHTML: `<${tag}></${tag}>`,
      children: [],
      scrollWidth: 200,
      clientWidth: 200,
      parentElement,
      getAttribute() { return null; },
      getBoundingClientRect() { return { width: 200, height: 20, right: 200 }; },
      closest() { return null; },
      matches() { return false; }
    };
    styles.set(el, Object.assign({
      visibility: "visible",
      display: "block",
      cursor: "auto",
      textOverflow: "clip",
      position: "static",
      backgroundColor: "rgba(0, 0, 0, 0)",
      backgroundImage: "none",
      color: "rgb(0, 0, 0)",
      fontSize: "16px",
      fontWeight: "400",
      opacity: "1"
    }, style));
    return el;
  };

  const body = makeEl("body", { backgroundColor: "rgb(255, 255, 255)" });
  body.querySelectorAll = () => [];

  const lightOnWhite = makeEl("p", { backgroundColor: "rgb(255, 255, 255)", color: "oklch(0.85 0 0)" }, body);
  const lightOnDark = makeEl("p", { backgroundColor: "oklch(0.2 0 0)", color: "rgb(212, 212, 212)" }, body);
  const pctLightOnWhite = makeEl("p", { backgroundColor: "rgb(255, 255, 255)", color: "oklch(85% 0 none)" }, body);
  const alphaDarkBg = makeEl("p", { backgroundColor: "oklch(0.2 0 0 / 0.9)", color: "rgb(255, 255, 255)" }, body);
  const chromaticFail = makeEl("p", { backgroundColor: "rgb(255, 255, 255)", color: "oklch(0.627955 0.257683 29.2339)" }, body);
  const gradHue = makeEl("p", { backgroundColor: "rgb(255, 255, 255)", color: "oklch(0.75 0.15 100grad)" }, body);
  const degHue = makeEl("p", { backgroundColor: "rgb(255, 255, 255)", color: "oklch(0.75 0.15 90deg)" }, body);

  const textNodes = [
    { nodeValue: "Light gray text on white.", parentElement: lightOnWhite },
    { nodeValue: "Light gray text on near-black.", parentElement: lightOnDark },
    { nodeValue: "Percent lightness on white.", parentElement: pctLightOnWhite },
    { nodeValue: "White text on translucent dark.", parentElement: alphaDarkBg },
    { nodeValue: "Pure red text on white.", parentElement: chromaticFail },
    { nodeValue: "Hue in grad.", parentElement: gradHue },
    { nodeValue: "Hue in deg.", parentElement: degHue }
  ];

  const prevDoc = globalThis.document;
  const prevGcs = globalThis.getComputedStyle;
  const prevW = globalThis.innerWidth;
  const prevH = globalThis.innerHeight;
  globalThis.innerWidth = 1280;
  globalThis.innerHeight = 800;
  globalThis.document = {
    body,
    documentElement: { scrollWidth: 1280 },
    querySelector() { return null; },
    getElementById() { return null; },
    createTreeWalker() {
      let idx = 0;
      return { nextNode() { return idx < textNodes.length ? textNodes[idx++] : null; } };
    }
  };
  globalThis.getComputedStyle = (el) => styles.get(el);

  try {
    const r = probe();
    assert.strictEqual(r.contrastUnchecked, 0);
    assert.strictEqual(r.contrastFailTotal, 5);
    const samples = r.contrastFails.map((f) => f.sample);
    assert.ok(samples.includes("Light gray text on white."));
    assert.ok(samples.includes("Percent lightness on white."));
    assert.ok(samples.includes("Pure red text on white."));
    assert.ok(!samples.includes("Light gray text on near-black."));
    assert.ok(!samples.includes("White text on translucent dark."));
    const redFail = r.contrastFails.find((f) => f.sample === "Pure red text on white.");
    assert.strictEqual(redFail.ratio, 4);
    const gradFail = r.contrastFails.find((f) => f.sample === "Hue in grad.");
    const degFail = r.contrastFails.find((f) => f.sample === "Hue in deg.");
    assert.strictEqual(gradFail.ratio, degFail.ratio);
  } finally {
    globalThis.document = prevDoc;
    globalThis.getComputedStyle = prevGcs;
    globalThis.innerWidth = prevW;
    globalThis.innerHeight = prevH;
  }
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
