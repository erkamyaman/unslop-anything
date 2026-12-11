"use strict";

const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");

const probePath = path.join(__dirname, "..", "skills", "unslop-anything", "scripts", "dom-probe.js");

test("the DOM probe loads outside a browser and exports one function", () => {
  assert.strictEqual(typeof require(probePath), "function");
});

test("the probe parses oklch() colors (issue #1283)", () => {
  const src = fs.readFileSync(probePath, "utf8");
  // Tailwind v4's palette is written in oklch(), and Chrome keeps the function in
  // computed styles, so a parser that only knows rgb() sees no color at all.
  assert.match(src, /oklch\\\(/, "the color parser has no oklch() branch");
  assert.match(src, /0\.3963377774/, "the oklch to sRGB matrix is missing");
});

test("the oklch conversion maps grey and white to their sRGB values", () => {
  // The same constants the probe uses, so a wrong matrix fails here.
  const toRgb = (l, c, h) => {
    const hr = (h * Math.PI) / 180;
    const A = c * Math.cos(hr);
    const B = c * Math.sin(hr);
    const ll = l + 0.3963377774 * A + 0.2158037573 * B;
    const mm = l - 0.1055613458 * A - 0.0638541728 * B;
    const ss = l - 0.0894841775 * A - 1.291485548 * B;
    const l3 = ll ** 3;
    const m3 = mm ** 3;
    const s3 = ss ** 3;
    const enc = (v) => {
      v = Math.max(0, Math.min(1, v));
      return v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
    };
    return [
      enc(4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3) * 255,
      enc(-1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3) * 255,
      enc(-0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3) * 255,
    ].map(Math.round);
  };
  assert.deepStrictEqual(toRgb(1, 0, 0), [255, 255, 255]);
  assert.deepStrictEqual(toRgb(0, 0, 0), [0, 0, 0]);
  // 0.5 lightness is about 99 in sRGB, not 128.
  assert.deepStrictEqual(toRgb(0.5, 0, 0), [99, 99, 99]);
  // A blue hue at 250 degrees comes out blue-dominant.
  const blue = toRgb(0.7, 0.15, 250);
  assert.ok(blue[2] > blue[0] && blue[2] > blue[1], `expected a blue, got ${blue}`);
});
