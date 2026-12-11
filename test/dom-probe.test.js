"use strict";

const test = require("node:test");
const assert = require("node:assert");
const path = require("path");

const probePath = path.join(__dirname, "..", "skills", "unslop-anything", "scripts", "dom-probe.js");

test("the DOM probe loads outside a browser and exports one function", () => {
  assert.strictEqual(typeof require(probePath), "function");
});

test("a link that holds only an image with alt text is not listed as having no name", () => {
  const probe = require(probePath);
  const makeEl = (tag, { attrs = {}, text = "", outerHTML = "", rect = { width: 32, height: 19, right: 32 }, children = [] } = {}) => {
    const el = {
      tagName: tag.toUpperCase(),
      className: "",
      textContent: text,
      outerHTML,
      children,
      scrollWidth: rect.width,
      clientWidth: rect.width,
      parentElement: null,
      getAttribute(k) { return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null; },
      getBoundingClientRect() { return rect; },
      closest() { return null; },
      matches() { return false; },
      querySelectorAll(sel) {
        if (sel === "img[alt]") return children.filter((c) => c.tagName === "IMG" && c.getAttribute("alt") !== null);
        if (sel === "img") return children.filter((c) => c.tagName === "IMG");
        return [];
      }
    };
    children.forEach((c) => { c.parentElement = el; });
    return el;
  };

  const logoImg = makeEl("img", { attrs: { src: "logo.svg", alt: "Acme home" }, rect: { width: 32, height: 32, right: 32 } });
  const logoLink = makeEl("a", {
    attrs: { href: "/" },
    outerHTML: '<a href="/"><img src="logo.svg" alt="Acme home" width="32" height="32"></a>',
    rect: { width: 32, height: 19, right: 32 },
    children: [logoImg]
  });
  const emptyAltImg = makeEl("img", { attrs: { src: "dot.svg", alt: "" }, rect: { width: 32, height: 32, right: 32 } });
  const emptyAltLink = makeEl("a", {
    attrs: { href: "/empty" },
    outerHTML: '<a href="/empty"><img src="dot.svg" alt=""></a>',
    rect: { width: 32, height: 32, right: 32 },
    children: [emptyAltImg]
  });
  const noAltImg = makeEl("img", { attrs: { src: "raw.svg" }, rect: { width: 32, height: 32, right: 32 } });
  const noAltLink = makeEl("a", {
    attrs: { href: "/noalt" },
    outerHTML: '<a href="/noalt"><img src="raw.svg"></a>',
    rect: { width: 32, height: 32, right: 32 },
    children: [noAltImg]
  });
  const helpLink = makeEl("a", {
    attrs: { href: "/help" },
    text: "Help",
    outerHTML: '<a href="/help">Help</a>',
    rect: { width: 31, height: 19, right: 31 }
  });

  const controls = [logoLink, emptyAltLink, noAltLink, helpLink];
  const imgs = [logoImg, emptyAltImg, noAltImg];
  const allNodes = [...controls, ...imgs];
  const body = {
    querySelectorAll(sel) {
      if (sel.indexOf("a[href]") >= 0) return controls;
      if (sel === "img") return imgs;
      if (sel === "*") return allNodes;
      return [];
    }
  };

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
    createTreeWalker() { return { nextNode() { return null; } }; }
  };
  globalThis.getComputedStyle = () => ({
    visibility: "visible",
    display: "inline",
    cursor: "auto",
    textOverflow: "clip",
    position: "static",
    backgroundColor: "rgba(0, 0, 0, 0)",
    backgroundImage: "none",
    color: "rgb(0, 0, 0)",
    fontSize: "16px",
    fontWeight: "400",
    opacity: "1"
  });

  try {
    const r = probe();
    assert.strictEqual(r.controls, 4);
    assert.deepStrictEqual(r.noName, [
      '<a href="/empty"><img src="dot.svg" alt=""></a>',
      '<a href="/noalt"><img src="raw.svg"></a>'
    ]);
    assert.deepStrictEqual(r.small, ["Acme home 32x19", "Help 31x19"]);
  } finally {
    globalThis.document = prevDoc;
    globalThis.getComputedStyle = prevGcs;
    globalThis.innerWidth = prevW;
    globalThis.innerHeight = prevH;
  }
});
