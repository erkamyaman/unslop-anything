"use strict";

const test = require("node:test");
const assert = require("node:assert");
const path = require("path");
const fs = require("fs");
const os = require("os");
const { spawnSync } = require("child_process");
const { scanSource } = require("../skills/unslop-anything/scripts/detect.js");

const detectPath = path.join(__dirname, "..", "skills", "unslop-anything", "scripts", "detect.js");
const linesFor = (rule, src, file) => scanSource(src, file).filter((f) => f.rule === rule).map((f) => f.line);

test("slop-gradient skips brand asset files, not files whose name merely contains icon, logo or brand", () => {
  const src = 'const a = <LinearGradient colors={["#7c3aed", "#ec4899"]} />;\n';
  for (const file of ["LogoutScreen.tsx", "IconButton.tsx", "BrandedHero.tsx", "src/LoginScreen.tsx", "src/Iconography.tsx", "src/IconSet.tsx"]) {
    assert.deepStrictEqual(linesFor("slop-gradient", src, file), [1], file);
  }
  for (const file of ["AppIcon.tsx", "src/BrandLogo.tsx", "Logo.tsx", "icon.tsx", "src/brand.js", "app-icon.js", "brand_logo.jsx", "ios/Icons.tsx", "Logos.tsx"]) {
    assert.deepStrictEqual(linesFor("slop-gradient", src, file), [], file);
  }
});

test("status-dot in CSS reports the width line and honours an ignore comment", () => {
  const css = ".dot {\n  color: red;\n  width: 8px;\n  height: 8px;\n  border-radius: 50%;\n}\n";
  assert.deepStrictEqual(linesFor("status-dot", css, "a.css"), [3]);
  const scanned = scanSource(css, "a.css").find((f) => f.rule === "status-dot");
  assert.strictEqual(scanned.snippet, "width: 8px;");
  const ignored = ".dot {\n  color: red;\n  /* unslop-anything-ignore status-dot */\n  width: 8px;\n  height: 8px;\n  border-radius: 50%;\n}\n";
  assert.deepStrictEqual(linesFor("status-dot", ignored, "a.css"), []);
  assert.deepStrictEqual(linesFor("status-dot", ".a { top: 0 }\n.d {\n  width: 8px; height: 8px; border-radius: 50%;\n}\n", "a.css"), [3]);
  assert.deepStrictEqual(linesFor("status-dot", '<i style="color: red;\n width: 8px; height: 8px; border-radius: 50%"></i>', "a.html"), [2]);
});

test("status-dot keeps widths in their own CSS block or inline style", () => {
  const html = [
    "<style>.line { width: 8px; height: 2px; border-radius: 50% }",
    ".dot { width: 4px; width: 8px; height: 8px; border-radius: 50% }</style>",
    '<i style="width: 8px; height: 2px; border-radius: 50%"></i>',
    '<i style="width: 4px; width: 8px; height: 8px; border-radius: 50%"></i>',
  ].join("\n");
  assert.deepStrictEqual(linesFor("status-dot", html, "a.html"), [2, 4]);
});

test("welcome-back sees interpolated names in Swift, Kotlin, Dart and Android strings", () => {
  const cases = [
    ['Text("Welcome back, \\(user.name)")', "a.swift"],
    ['Text("Welcome back, \\(user.name ?? "friend")!")', "a.swift"],
    ['Text("Welcome back, $name")', "a.kt"],
    ['Text("Welcome back, ${user.name}")', "a.kt"],
    ["Text('Welcome back, $name')", "a.dart"],
    ["Text('Welcome back, ${user.name}!')", "a.dart"],
    ['<resources><string name="a">Welcome back, %1$s</string></resources>', "strings.xml"],
    ['<resources><string name="a">Welcome back, %s!</string></resources>', "strings.xml"],
    ["<h1>Welcome back, {{ name }}</h1>", "a.vue"],
  ];
  for (const [src, file] of cases) assert.deepStrictEqual(linesFor("welcome-back", src, file), [1], src);
  const prose = [
    ['Text("Welcome back to the team page")', "a.swift"],
    ['Text("Welcome back, \\(user.name) to the team")', "a.swift"],
    ['Text("Welcome back, $name to the team")', "a.kt"],
    ['<resources><string name="a">Welcome back, %1$s to the team</string></resources>', "strings.xml"],
  ];
  for (const [src, file] of prose) assert.deepStrictEqual(linesFor("welcome-back", src, file), [], src);
});

test("unvirtualized-list matches nested ScrollViews by depth and skips nested horizontal ones", () => {
  const rule = (src) => linesFor("unvirtualized-list", src, "a.tsx");
  assert.deepStrictEqual(rule("<ScrollView>\n<ScrollView horizontal>{chips.map(c => <Chip/>)}</ScrollView>\n<Text>hi</Text>\n</ScrollView>"), []);
  assert.deepStrictEqual(rule("<ScrollView>\n<ScrollView horizontal><Chip/></ScrollView>\n{items.map(c => <Row/>)}\n</ScrollView>"), [1]);
  assert.deepStrictEqual(rule("<ScrollView>\n<ScrollView horizontal={true}>{a.map(c => <Chip/>)}</ScrollView>\n{b.map(c => <Row/>)}\n</ScrollView>"), [1]);
  assert.deepStrictEqual(rule("<ScrollView>\n<ScrollView horizontal><View><ScrollView>{a.map(c => <Chip/>)}</ScrollView></View></ScrollView>\n</ScrollView>"), [2]);
  assert.deepStrictEqual(rule("<ScrollView>\n<ScrollView horizontal />\n{items.map(c => <Row/>)}\n</ScrollView>"), [1]);
  assert.deepStrictEqual(rule("<ScrollView>\n<Animated.ScrollView horizontal>{a.map(c => <Chip/>)}</Animated.ScrollView>\n</ScrollView>"), []);
  assert.deepStrictEqual(rule("<ScrollView>{items.map(i => <Row/>)}</ScrollView>"), [1]);
  assert.deepStrictEqual(rule("<ScrollView horizontal>{items.map(i => <Row/>)}</ScrollView>"), []);
  assert.deepStrictEqual(rule("<ScrollView horizontal={false}>{items.map(i => <Row/>)}</ScrollView>"), [1]);
  assert.deepStrictEqual(rule("<ScrollView>{items.map(i => <Row/>)}"), []);
  assert.deepStrictEqual(rule("<ScrollView><ScrollView>{a.map(c => <Row/>)}</ScrollView></ScrollView>"), [1]);
});

test("glass-everywhere counts a prefixed and standard pair once inside an inline style and ignores support queries", () => {
  const rule = (src, file = "a.tsx") => linesFor("glass-everywhere", src, file);
  const pair = '<div style="-webkit-backdrop-filter: blur(8px); backdrop-filter: blur(8px)"></div>\n';
  assert.deepStrictEqual(rule(pair.repeat(3), "a.html"), [1]);
  assert.deepStrictEqual(rule(pair.repeat(2), "a.html"), []);
  assert.deepStrictEqual(rule('<header className="sticky backdrop-blur supports-[backdrop-filter]:bg-background/60"/>\n<div className="backdrop-blur-sm"/>'), []);
  assert.deepStrictEqual(rule('<header className="sticky backdrop-blur supports-[backdrop-filter]:bg-background/60"/>\n<div className="backdrop-blur-sm"/>\n<div className="backdrop-blur-md"/>'), [1]);
  const css = ".a { background: white }\n@supports (backdrop-filter: blur(1px)) {\n.a { backdrop-filter: blur(8px) }\n}\n.b { backdrop-filter: blur(8px) }\n";
  assert.deepStrictEqual(rule(css, "a.css"), []);
  assert.deepStrictEqual(rule(css + ".c { backdrop-filter: blur(8px) }\n", "a.css"), [3]);
  const rules = "a{-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px)}b{backdrop-filter:blur(4px)}c{backdrop-filter:blur(4px)}";
  assert.deepStrictEqual(rule(rules, "a.css"), [1]);
});

test("glow-shadow reads every layer and every color notation", () => {
  const rule = (src, file) => linesFor("glow-shadow", src, file);
  assert.deepStrictEqual(rule(".a {\n  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1),\n    0 0 20px rgba(124, 58, 237, 0.4);\n}", "a.css"), [2]);
  assert.deepStrictEqual(rule(".a {\n  box-shadow:\n    0 1px 2px #000,\n    0 0 20px #7c3aed;\n}", "a.css"), [2]);
  assert.deepStrictEqual(rule(".a {\n  box-shadow: 0 1px 2px #000,\n    0 2px 4px #111;\n}", "a.css"), []);
  assert.deepStrictEqual(rule(".a{box-shadow:0 0 20px hsl(262 83% 58%)}", "a.css"), [1]);
  assert.deepStrictEqual(rule(".a{box-shadow:0 0 20px hsl(262, 83%, 58%)}", "a.css"), [1]);
  assert.deepStrictEqual(rule(".a{box-shadow:0 0 20px hsla(262, 83%, 58%, .4)}", "a.css"), [1]);
  assert.deepStrictEqual(rule(".a{box-shadow:0 0 20px oklch(0.6 0.25 300)}", "a.css"), [1]);
  assert.deepStrictEqual(rule(".a{box-shadow:0 0 20px rgb(50% 0% 100%)}", "a.css"), [1]);
  assert.deepStrictEqual(rule(".a{box-shadow:0 0 20px rgb(50% 50% 50%)}", "a.css"), []);
  assert.deepStrictEqual(rule(".a{box-shadow:0 0 20px hsl(0 0% 50%)}", "a.css"), []);
  assert.deepStrictEqual(rule(".a{box-shadow:0 0 20px oklch(0.6 0.01 300)}", "a.css"), []);
  assert.deepStrictEqual(rule("view.layer.shadowColor = UIColor.systemPurple.cgColor", "a.swift"), [1]);
  assert.deepStrictEqual(rule("view.layer.shadowColor = UIColor.systemBlue.cgColor", "a.swift"), [1]);
  assert.deepStrictEqual(rule("view.layer.shadowColor = UIColor.systemGray.cgColor", "a.swift"), []);
  assert.deepStrictEqual(rule("Text(\"a\").shadow(color: Color(red: 0.5, green: 0.2, blue: 0.9), radius: 8)", "a.swift"), [1]);
  assert.deepStrictEqual(rule("Text(\"a\").shadow(color: Color(red: 0.1, green: 0.1, blue: 0.1), radius: 8)", "a.swift"), []);
  assert.deepStrictEqual(rule("layer.shadowColor = UIColor(red: 0.5, green: 0.2, blue: 0.9, alpha: 1).cgColor", "a.swift"), [1]);
  assert.deepStrictEqual(rule("Text(\"a\").shadow(color: .black.opacity(0.2), radius: 20)", "a.swift"), []);
  assert.deepStrictEqual(rule("const s = { shadowColor: 'rgba(124, 58, 237, 0.4)', shadowRadius: 20 };", "a.tsx"), [1]);
  assert.deepStrictEqual(rule("BoxShadow(color: Color.fromRGBO(124, 58, 237, 1), blurRadius: 20)", "a.dart"), [1]);
});

test("keyboard-cover classifies app/ by the project, not by the working directory", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "unslop-rules-"));
  try {
    const project = path.join(root, "app", "proj");
    fs.mkdirSync(path.join(project, "src"), { recursive: true });
    fs.writeFileSync(path.join(project, "package.json"), JSON.stringify({ dependencies: { "react-native": "*" } }));
    const input = 'import { TextInput } from "react-native";\nexport const Field = () => <TextInput placeholder="Email" />;\n';
    fs.writeFileSync(path.join(project, "src", "Field.tsx"), input);
    fs.mkdirSync(path.join(project, "app"), { recursive: true });
    fs.writeFileSync(path.join(project, "app", "login.tsx"), input);
    const run = (cwd, target) => {
      const r = spawnSync(process.execPath, [detectPath, "--json", "--platform", "mobile", target], { cwd, encoding: "utf8" });
      return JSON.parse(r.stdout).findings.filter((f) => f.rule === "keyboard-cover").map((f) => f.file.split(path.sep).join("/")).sort();
    };
    assert.deepStrictEqual(run(project, "src"), []);
    assert.deepStrictEqual(run(path.join(root, "app"), "proj/src"), []);
    assert.deepStrictEqual(run(root, "app/proj/src"), []);
    assert.deepStrictEqual(run(project, "app"), ["app/login.tsx"]);
    assert.deepStrictEqual(run(path.join(root, "app"), "proj/app"), ["proj/app/login.tsx"]);
    assert.deepStrictEqual(run(root, "app/proj/app"), ["app/proj/app/login.tsx"]);
    assert.deepStrictEqual(linesFor("keyboard-cover", input, "src/Field.tsx"), []);
    assert.deepStrictEqual(linesFor("keyboard-cover", input, "app/login.tsx"), [2]);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

const runRule = (ruleId, stack, source, ms) => {
  const script = [
    `const D = require(${JSON.stringify(detectPath)});`,
    `const rule = D.rules.find((r) => r.id === ${JSON.stringify(ruleId)});`,
    `const text = require("fs").readFileSync(0, "utf8");`,
    `const code = D.blankComments(text, ${JSON.stringify(stack)});`,
    `process.stdout.write(String(rule.find({ code, stack: ${JSON.stringify(stack)}, file: "a.x" }).length));`,
  ].join("\n");
  return spawnSync(process.execPath, ["-e", script], { input: source, timeout: ms, encoding: "utf8", maxBuffer: 1 << 26 });
};
const repeat = (s, chars) => s.repeat(Math.ceil(chars / s.length));
const hostile = [
  ["rtl-physical", "js", repeat("style={{ ", 300000)],
  ["rtl-physical", "js", repeat("style={{ a: { ", 300000)],
  ["hover-scale", "css", repeat("&:hover { transform: translate(", 16000)],
  ["hover-scale", "css", repeat(":hover { a:b; ", 200000)],
  ["clickable-div", "js", repeat("<a ", 60000)],
  ["img-no-alt", "js", repeat('<img src="a" ', 150000)],
  ["sparkle-icon", "js", repeat('<ion-icon name="sparkles" ', 30000)],
  ["back-gesture", "js", repeat("<IonNav swipeGesture={false} ", 300000)],
  ["back-gesture", "web", repeat('<ion-nav swipe-gesture="false"></ion-nav> ', 300000)],
  ["back-gesture", "kotlin", repeat("override fun onKeyDown(", 900000)],
  ["back-gesture", "kotlin", repeat("override fun onKeyDown()", 900000)],
  ["back-gesture", "kotlin", repeat("override fun onKeyDown(): Boolean {", 900000)],
  ["back-gesture", "kotlin", repeat("override fun onKeyDown(): Boolean = ", 900000)],
  ["safe-area-off", "swift", repeat(".ignoresSafeArea()", 100000)],
  ["glass-everywhere", "swift", repeat('"a"', 600000) + repeat("Material.thin ", 140000)],
  ["reduced-motion", "js", repeat("'a\\", 150000)],
  ["reduced-motion", "js", repeat("cn(\n", 200000) + '"animate-bounce"'],
  ["reduced-motion", "js", "cn(" + repeat('"animate-bounce", ', 900000) + '"motion-reduce:animate-none")'],
  ["reduced-motion", "js", repeat('cn("motion-safe:animate-bounce");\n', 3400000)],
  ["transition-all", "css", repeat("transition: ", 400000)],
  ["default-lucide", "js", repeat("<svg ", 100000)],
  ["default-lucide", "js", repeat('<svg "', 200000)],
  ["default-lucide", "js", repeat('<path d="M0 0" />\n', 2000000)],
  ["status-dot", "css", "a {" + repeat("width: 8px; ", 300000) + "}"],
  ["status-dot", "css", repeat("a { width: 8px; ", 300000)],
  ["status-dot", "dart", repeat("Container(BoxShape.circle ", 300000)],
  ["status-dot", "dart", repeat("A(", 200000) + repeat("BoxShape.circle ", 300000)],
  ["vague-button", "swift", repeat("Button(", 200000)],
  ["vague-button", "js", repeat("<button>Submit</button>", 200000)],
  ["vague-button", "js", repeat("<a>Learn more</a>", 400000)],
  ["vague-button", "js", repeat("<Pressable><Text>Submit</Text>", 200000)],
  ["vague-button", "js", repeat("<button ", 300000) + ">Submit<"],
  ["vague-button", "js", "<a>" + repeat("<span>Learn more</span>", 300000) + "</a>"],
  ["vague-button", "js", "<a>" + repeat('<span class="x">More</span>', 300000) + "</a>"],
  ["vague-button", "js", "<a>" + repeat("<i>More</i>", 300000)],
  ["unvirtualized-list", "js", repeat("<ScrollView>", 300000)],
  ["unvirtualized-list", "js", repeat("<ScrollView ", 200000)],
  ["unvirtualized-list", "js", repeat("<ScrollView><ScrollView horizontal>", 200000)],
  ["unvirtualized-list", "dart", repeat("ListView(", 200000)],
  ["glow-shadow", "dart", repeat("Shadow(", 200000)],
  ["glow-shadow", "dart", repeat("BoxShadow(blurRadius: 1, ", 200000)],
  ["unvirtualized-list", "swift", repeat("ScrollView { VStack {", 200000)],
  ["unvirtualized-list", "swift", "ScrollView { VStack { " + repeat("LazyVStack(", 2000000) + "ForEach(items) { Row($0) } }"],
  ["unvirtualized-list", "swift", repeat("ScrollView ", 400000)],
  ["unvirtualized-list", "kotlin", repeat("Column(Modifier.verticalScroll(s)) {", 200000)],
  ["placeholder-label", "js", repeat("<input placeholder=", 200000)],
  ["nested-cards", "js", repeat("<Card ", 200000)],
  ["nested-cards", "kotlin", repeat("Card {", 200000)],
  ["nested-cards", "swift", repeat("GroupBox(", 20000)],
  ["nested-cards", "swift", repeat("GroupBox { GroupBox {} }\n", 25000)],
  ["slop-gradient", "js", repeat("linear-gradient(", 200000)],
  ["slop-gradient", "js", repeat('cn("bg-gradient-to-r") ', 300000)],
  ["slop-gradient", "js", repeat('cn(cn("bg-gradient-to-r from-[#7c3aed]") ', 300000)],
  ["drawer-nav", "kotlin", repeat("Scaffold(", 200000)],
  ["tracked-caps-label", "js", repeat('<thead><TableCell className="uppercase tracking-wide">a</TableCell>', 900000)],
  ["focus-removed", "css", repeat(".a:focus{outline:none}", 900000)],
  ["focus-removed", "js", repeat('cn("outline-none") ', 300000)],
  ["focus-removed", "js", repeat('cn(cn("outline-none") ', 300000)],
  ["focus-removed", "js", "<div " + repeat(' a="outline-none"', 300000) + ">"],
  ["focus-removed", "js", "<div " + repeat(' a="outline-none"', 300000)],
  ["fixed-text-size", "xml", repeat('<item name="android:textSize" a="b"\n', 900000)],
  ["tracked-caps-label", "js", repeat('<Typography variant="overline" ', 300000)],
  ["tracked-caps-label", "js", repeat('<Typography variant="overline" ', 300000) + ">"],
  ["vague-button", "js", "<button " + repeat('title="Submit" ', 300000) + ">x</button>"],
  ["vague-button", "js", repeat('<button title="Submit" ', 300000)],
  ["tracked-caps-label", "xml", repeat("<style>", 300000)],
  ["tracked-caps-label", "xml", repeat("<style ", 300000)],
  ["tracked-caps-label", "xml", "<style>" + repeat("<item ", 300000) + "</style>"],
  ["tracked-caps-label", "xml", repeat("<style>", 300000) + "</style>"],
  ["welcome-back", "js", repeat("hi ${", 200000)],
  ["welcome-back", "js", repeat("welcome, ${", 200000)],
  ["entrance-everywhere", "js", repeat("<a v-motion ", 200000)],
  ["entrance-everywhere", "js", repeat("<a v-motion-slide-top ", 200000)],
  ["entrance-everywhere", "js", repeat("<a v-motion :initial=x ", 200000)],
  ["entrance-everywhere", "js", repeat("<a data-aos=fade-up ", 400000)],
  ["entrance-everywhere", "js", repeat('<a data-aos="fade-up" ', 400000)],
  ["entrance-everywhere", "js", "<a x={ /" + repeat(" data-aos=fade-up", 400000)],
  ["entrance-everywhere", "js", "<motion.div title='" + repeat(' :initial="x"', 500000) + "'>"],
  ["entrance-everywhere", "js", repeat("animate-in ", 300000)],
  ["entrance-everywhere", "js", repeat("animate-in\n", 300000)],
  ["entrance-everywhere", "js", '"' + repeat("animate-in ", 300000) + '"'],
  ["entrance-everywhere", "js", repeat("<motion.div ", 300000)],
  ["entrance-everywhere", "js", repeat("<motion.div a={", 300000) + ">"],
  ["entrance-everywhere", "js", repeat("<AnimatePresence ", 300000)],
  ["entrance-everywhere", "js", repeat("<AnimatePresence a={", 200000) + ">"],
  ["reduced-motion", "css", repeat("a ", 300000)],
  ["decorative-blob", "css", repeat("a ", 300000)],
  ["decorative-pulse", "css", repeat("a ", 100000)],
  ["placeholder-label", "web", repeat("<mat-form-field>", 200000)],
  ["placeholder-label", "js", repeat("<FormItem>", 200000)],
  ["fixed-text-size", "swift", repeat(".dynamicTypeSize((", 200000)],
  ["fixed-text-size", "swift", repeat("#Preview {", 200000)],
  ["fixed-text-size", "dart", repeat(".clamp(", 200000)],
  ["hover-scale", "css", repeat(":hover, a", 200000)],
  ["hover-scale", "css", repeat(":hover:a", 200000)],
  ["hover-scale", "css", repeat(":hover:not(a", 200000)],
  ["default-font", "js", repeat("fontFamily: {", 200000)],
  ["default-font", "js", "fontFamily: {" + repeat("{}", 100000) + "}"],
  ["gradient-text", "kotlin", repeat("TextStyle(brush = g) ", 200000)],
  ["gradient-text", "kotlin", repeat("val g = Brush.linearGradient(", 200000) + repeat("TextStyle(brush = g) ", 100000)],
  ["gradient-text", "kotlin", repeat("val g = Brush.linearGradient() TextStyle(brush = g) ", 200000)],
  ["gradient-text", "kotlin", repeat("brush=Brush.aGradient ", 400000)],
  ["gradient-text", "kotlin", repeat("(brush=Brush.aGradient", 400000)],
  ["gradient-text", "swift", repeat("LinearGradient(", 200000)],
  ["gradient-text", "swift", repeat("LinearGradient().mask(", 400000)],
  ["gradient-text", "swift", repeat(".foregroundStyle(a.b ", 200000)],
  ["gradient-text", "swift", ".foregroundStyle(" + repeat("(a.b) ", 200000)],
  ["gradient-text", "kotlin", repeat("a. ", 200000)],
  ["gradient-text", "kotlin", repeat("a .\n ", 200000)],
  ["unverified-claim", "js", repeat("★★★★★ ", 300000)],
  ["unverified-claim", "js", '"' + repeat("★★★★★ ", 300000)],
  ["unverified-claim", "js", repeat('"★★★★★" ', 300000)],
  ["unverified-claim", "js", repeat('<a title="★★★★★ ', 300000)],
  ["unverified-claim", "js", repeat("<button onClick={() => setRating(1)}>★★★★★ ", 300000)],
  ["unverified-claim", "js", '<div data-x="' + repeat("a", 300000) + '">' + repeat("★★★★★ ", 300000)],
  ["unverified-claim", "js", repeat("<div>★★★★★ ", 600000)],
  ["unverified-claim", "js", repeat("<div></x>★★★★★ ", 600000)],
  ["unverified-claim", "js", repeat('"★★★★★".slice(0 ', 600000)],
  ["unverified-claim", "js", repeat('S="★★★★★";S.slice(0,', 1000000)],
  ["unverified-claim", "js", " ." + repeat("1", 300000)],
  ["unverified-claim", "js", "up to 0." + repeat("1", 300000)],
];
for (const [ruleId, stack, source] of hostile) {
  test(`${ruleId} (${stack}) stays fast on hostile input of ${source.length} characters`, () => {
    const r = runRule(ruleId, stack, source, 4000);
    assert.ifError(r.error);
    assert.strictEqual(r.status, 0);
  });
}

test("vague-button still finds the enclosing button or link with many labels in one file (#614)", () => {
  const src = [
    "<h1>Submit</h1>",
    "<button>Submit</button>",
    "<div><button>Save</button>Submit</div>",
    "<Pressable><Pressable><Text>Cancel</Text></Pressable><Text>Submit</Text></Pressable>",
    "<Pressable><Text>Done</Text></Pressable><Text>Tap here</Text>",
    '<head><link rel="stylesheet" href="a.css"></head><p>Click here</p>',
    "<button/><span>Submit</span>",
    "<MyButton onPress={() => go(n > 0)}><Text>Submit</Text></MyButton>",
    '<a href="/a">Learn more</a>',
    '<a href="/b" aria-label="About b">Learn more</a>',
    "<a href=\"/c\">x</a><p>Read more</p>",
    '<a href="/d"><span>Details</span></a>',
    '<a href="/e">More<span className="sr-only"> about e</span></a>',
  ].join("\n") + "\n";
  assert.deepStrictEqual(linesFor("vague-button", src, "a.tsx"), [2, 4, 8, 9, 12]);
  // Many labels in one link share its hidden text, as on main; a label after the link does not.
  const many = '<a href="/x">\n<span>More</span>\n<span>More<span class="sr-only"> about x</span></span>\n</a>\n<a href="/y">More</a>\n<a href="/z">More</a>\n';
  assert.deepStrictEqual(linesFor("vague-button", many, "a.tsx"), [5, 6]);
  // Unclosed button tags later in the file do not hide an earlier submit input.
  const input = '<input type="submit" value="Submit">\n<h1>Submit</h1>\n' + "<button ".repeat(40000);
  assert.deepStrictEqual(linesFor("vague-button", input, "a.tsx"), [1]);
});

test("hover-scale, transition-all and the fixed rules still answer the same on normal input", () => {
  const rule = (id, src, file) => linesFor(id, src, file);
  assert.deepStrictEqual(rule("hover-scale", ".card:hover {\n  box-shadow: none;\n  transform: scale(1.05);\n}", "a.css"), [1]);
  assert.deepStrictEqual(rule("hover-scale", ".card:hover { transform: translateY(-4px) }", "a.css"), [1]);
  assert.deepStrictEqual(rule("hover-scale", ".card:hover { transform: translate(0, -4px) }", "a.css"), [1]);
  assert.deepStrictEqual(rule("hover-scale", ".card:hover { transform: translate( calc(1px + 2px) , -4px) }", "a.css"), [1]);
  assert.deepStrictEqual(rule("hover-scale", ".card:hover { transform: rotate(3deg) scale(1.1) }", "a.css"), [1]);
  assert.deepStrictEqual(rule("hover-scale", ".card:hover { transform: scale(1) }", "a.css"), []);
  assert.deepStrictEqual(rule("hover-scale", ".card:hover { color: red }\n.b { transform: scale(1.2) }", "a.css"), []);
  assert.deepStrictEqual(rule("hover-scale", ".card:hover { scale: 1.05 }", "a.css"), [1]);
  assert.deepStrictEqual(rule("hover-scale", ".card:hover { translate: 0 -4px }", "a.css"), [1]);
  assert.deepStrictEqual(rule("hover-scale", "<motion.div whileHover={{ scale: 1.05 }} />", "a.tsx"), [1]);
  assert.deepStrictEqual(rule("hover-scale", "const s = { '&:hover': { transform: 'translateY(-2px)' } };", "a.tsx"), [1]);
  assert.deepStrictEqual(rule("transition-all", ".a { transition: all .3s }", "a.css"), [1]);
  assert.deepStrictEqual(rule("transition-all", ".a { transition: color .2s, all .3s }", "a.css"), [1]);
  assert.deepStrictEqual(rule("transition-all", ".a { transition: opacity .2s }", "a.css"), []);
  assert.deepStrictEqual(rule("transition-all", ".a { transition-property: all }", "a.css"), [1]);
  assert.deepStrictEqual(rule("transition-all", ".a { transition: .3s ease }", "a.css"), [1]);
  assert.deepStrictEqual(rule("reduced-motion", ".a { animation: spin 1s linear infinite }", "a.css"), [1]);
  assert.deepStrictEqual(rule("reduced-motion", "const a = 'x'; const m = useReducedMotion(); .a { animation: spin 1s }", "a.tsx"), []);
});

test("drawer-nav ignores form fields and slots named menu", () => {
  const rule = (src, file = "a.html") => linesFor("drawer-nav", src, file);
  assert.deepStrictEqual(rule('<select name="menu"><option>a</option></select>'), []);
  assert.deepStrictEqual(rule('<input name="menu" type="text">'), []);
  assert.deepStrictEqual(rule('<form name="menu"></form>'), []);
  assert.deepStrictEqual(rule('<textarea name="menu"></textarea>'), []);
  assert.deepStrictEqual(rule('<slot name="menu"></slot>'), []);
  assert.deepStrictEqual(rule('<ion-icon name="menu"></ion-icon>'), [1]);
  assert.deepStrictEqual(rule('<Ionicons name="menu" size={24} />', "a.tsx"), [1]);
  assert.deepStrictEqual(rule('<Feather name="menu" size={24} />', "a.tsx"), [1]);
  assert.deepStrictEqual(rule('<select name="menu"></select>\n<ion-icon name="menu"></ion-icon>'), [2]);
  assert.deepStrictEqual(rule('<button icon="menu"></button>'), []);
});

test("transition-all does not read a Svelte transition directive as transition: all", () => {
  const rule = (src) => linesFor("transition-all", src, "a.svelte");
  assert.deepStrictEqual(rule("<div transition:fade>\n  <p>Show all items</p>\n</div>"), []);
  assert.deepStrictEqual(rule("<div transition:fade={{ duration: 200 }}>\n  <p>Show all items</p>\n</div>"), []);
  assert.deepStrictEqual(rule("<div transition:slide>\n  <p>Clear all filters</p>\n</div>"), []);
  assert.deepStrictEqual(rule("<style>\n.a { transition: all .3s }\n</style>"), [2]);
  assert.deepStrictEqual(rule("<style>\n.a { transition: color .3s,\n    all .3s }\n</style>"), [2]);
});

test("nested-cards does not read card names inside strings as cards", () => {
  const rule = (src, file) => linesFor("nested-cards", src, file);
  assert.deepStrictEqual(rule("<Card>{'<Card>'}</Card>", "a.tsx"), []);
  assert.deepStrictEqual(rule('<Card>{"<Card>"}</Card>', "a.tsx"), []);
  assert.deepStrictEqual(rule("<Card><Card>x</Card></Card>", "a.tsx"), [1]);
  assert.deepStrictEqual(rule("<Card>\n  {'<Card>'}\n  <View><Card>x</Card></View>\n</Card>", "a.tsx"), [1]);
  assert.deepStrictEqual(rule('Card {\n  Text("Card (1)")\n}', "a.kt"), []);
  assert.deepStrictEqual(rule('Card {\n  Text("Card {1}")\n}', "a.kt"), []);
  assert.deepStrictEqual(rule("Card {\n  Card { Text(\"x\") }\n}", "a.kt"), [1]);
  assert.deepStrictEqual(rule("Card(child: Text('Card(1)'))", "a.dart"), []);
  assert.deepStrictEqual(rule("Card(child: Card(child: Text('x')))", "a.dart"), [1]);
});

test("unvirtualized-list in Dart leaves horizontal scrollers and handler loops alone", () => {
  const rule = (src) => linesFor("unvirtualized-list", src, "a.dart");
  assert.deepStrictEqual(rule("SingleChildScrollView(scrollDirection: Axis.horizontal, child: Row(children: chips.map((i) => Chip()).toList()))"), []);
  assert.deepStrictEqual(rule("ListView(scrollDirection: Axis.horizontal, children: chips.map((i) => Chip()).toList())"), []);
  assert.deepStrictEqual(rule("SingleChildScrollView(child: Column(children: [ElevatedButton(onPressed: () { for (var i = 0; i < 3; i++) {} }, child: Text('x'))]))"), []);
  assert.deepStrictEqual(rule("SingleChildScrollView(child: Column(children: [for (var i in items) Row()]))"), [1]);
  assert.deepStrictEqual(rule("ListView(children: [Header(), for (var i in items) Row(i)])"), [1]);
  assert.deepStrictEqual(rule("SingleChildScrollView(child: Column(children: items.map((i) => Row()).toList()))"), [1]);
  assert.deepStrictEqual(rule("ListView(children: items.map((i) => Row()).toList())"), [1]);
  assert.deepStrictEqual(rule("SingleChildScrollView(child: Column(children: [SingleChildScrollView(scrollDirection: Axis.horizontal, child: Row(children: chips.map((c) => Chip()).toList())), Text('x')]))"), []);
  assert.deepStrictEqual(rule("SingleChildScrollView(child: Column(children: [SingleChildScrollView(scrollDirection: Axis.horizontal, child: Row(children: [Chip()])), ...items.map((i) => Row())]))"), [1]);
});

test("a ScrollView tag inside a string is not a nested container", () => {
  const rows = (open) => `export function A({ items }) {\n  return (\n    <ScrollView>\n      {${open}}\n      {items.map(renderRow)}\n    </ScrollView>\n  );\n}\n`;
  for (const literal of ['"<ScrollView>"', "'<ScrollView>'", '`<ScrollView>`', 'cond && "<ScrollView>"']) {
    const found = scanSource(rows(literal), "a.tsx").filter((f) => f.rule === "unvirtualized-list");
    assert.deepStrictEqual(found.map((f) => f.line), [3], literal);
  }
  assert.deepStrictEqual(scanSource(rows("cond && '<ScrollView horizontal>'"), "a.tsx").filter((f) => f.rule === "unvirtualized-list").map((f) => f.line), [3]);
});

test("a long string that mentions useReducedMotion is not a fallback", () => {
  const long = `${"x".repeat(2500)} useReducedMotion()`;
  const src = `const note = "${long}";\nconst el = <div className="animate-bounce" />;\n`;
  assert.deepStrictEqual(linesFor("reduced-motion", src, "a.tsx"), [2]);
  assert.deepStrictEqual(linesFor("reduced-motion", src.replace(/"/g, "'"), "a.tsx"), [2]);
  assert.deepStrictEqual(linesFor("reduced-motion", `const note = \`${long}\`;\nconst el = <div className="animate-bounce" />;\n`, "a.tsx"), [2]);
  assert.deepStrictEqual(linesFor("reduced-motion", `const reduce = useReducedMotion();\nconst el = <div className="animate-bounce" />;\n`, "a.tsx"), []);
  assert.deepStrictEqual(linesFor("reduced-motion", `<p>don't</p>\nconst reduce = useReducedMotion();\nconst el = <div className="animate-bounce" />;\n`, "a.tsx"), []);
});

test("a parenthesis inside a regex literal does not keep a log call open", () => {
  assert.deepStrictEqual(linesFor("oops-error", 'logger.error(/\\(/);\nconst copy = "Oops";\n', "a.ts"), [2]);
  assert.deepStrictEqual(linesFor("oops-error", 'logger.error(/\\(/); const copy = "Oops";\n', "a.ts"), [1]);
  assert.deepStrictEqual(linesFor("oops-error", 'logger.error(/[(]/g);\nconst copy = "Oops";\n', "a.ts"), [2]);
  assert.deepStrictEqual(linesFor("oops-error", 'logger.error(\n  /\\(/,\n  "Oops",\n);\n', "a.ts"), []);
  assert.deepStrictEqual(linesFor("oops-error", 'logger.error(a / (b + c),\n  "Oops");\n', "a.ts"), []);
});

test("an identifier named of is a division operand, not a keyword before a regex", () => {
  assert.deepStrictEqual(linesFor("oops-error", 'logger.error(of / n); const copy = "Oops";\n', "a.ts"), [1]);
  assert.deepStrictEqual(linesFor("oops-error", 'logger.error(of / n);\nconst copy = "Oops";\n', "a.ts"), [2]);
  assert.deepStrictEqual(linesFor("oops-error", 'logger.error(a, of / n);\nconst copy = "Oops";\n', "a.ts"), [2]);
  assert.deepStrictEqual(linesFor("oops-error", 'logger.error(x.of / n);\nconst copy = "Oops";\n', "a.ts"), [2]);
  assert.deepStrictEqual(linesFor("oops-error", 'logger.error(/[(]/g);\nconst copy = "Oops";\n', "a.ts"), [2]);
});

test("a regex literal in a class-name call does not widen the gradient scope to the rest of the file", () => {
  const green = 'const a = cn(/\\(/.test(value), "bg-gradient-to-r", "from-green-600");\nconst b = "from-purple-600";\n';
  assert.deepStrictEqual(linesFor("slop-gradient", green, "a.tsx"), []);
  assert.deepStrictEqual(linesFor("slop-gradient", green.replace("green", "violet"), "a.tsx"), [1]);
  assert.deepStrictEqual(linesFor("slop-gradient", 'const a = cn(/\\(/.test(value), "bg-gradient-to-r",\n  "from-violet-600");\n', "a.tsx"), [1]);
  assert.deepStrictEqual(linesFor("slop-gradient", 'const a = cn("bg-gradient-to-r", "from-green-600", (v;\nconst b = "from-purple-600";\n', "a.tsx"), []);
});

test("nested cards after a Dart raw string are still found", () => {
  const src = "final label = r'hello'; return Card(child: Card(child: Text(label)));\n";
  assert.deepStrictEqual(linesFor("nested-cards", src, "a.dart"), [1]);
  assert.deepStrictEqual(linesFor("nested-cards", src.replace(/'/g, '"'), "a.dart"), [1]);
  assert.deepStrictEqual(linesFor("nested-cards", "final label = r'''hello''';\nreturn Card(child: Card(child: Text(label)));\n", "a.dart"), [2]);
  assert.deepStrictEqual(linesFor("nested-cards", "final label = r'a\\'; return Card(child: Card(child: Text(label)));\n", "a.dart"), [1]);
});

test("nested cards after a triple-quoted string with quotes and braces inside are still found", () => {
  const kotlin = 'Card { Text("""say "a"}"""); Card {} }\n';
  assert.deepStrictEqual(linesFor("nested-cards", kotlin, "A.kt"), [1]);
  assert.deepStrictEqual(linesFor("nested-cards", 'Card { Text("""x"""); Card {} }\n', "A.kt"), [1]);
  assert.deepStrictEqual(linesFor("nested-cards", "var s = '''say '}';''';\nCard(child: Card(child: Text(s)));\n", "a.dart"), [2]);
});

test("nested-cards reads a GroupBox inside a GroupBox in SwiftUI (#1159)", () => {
  const rule = (src) => linesFor("nested-cards", src, "Plan.swift");
  assert.deepStrictEqual(rule('GroupBox("Plan") {\n  GroupBox("Usage") {\n    Text("12 of 20 seats")\n  }\n}\n'), [1]);
  assert.deepStrictEqual(rule('GroupBox {\n  GroupBox {\n    Text("x")\n  }\n}\n'), [1]);
  assert.deepStrictEqual(rule('GroupBox("Plan") {\n  Text("12 of 20 seats")\n}\n'), []);
  assert.deepStrictEqual(rule('VStack {\n  Text("12 of 20 seats")\n}\n.padding()\n.background(.background, in: RoundedRectangle(cornerRadius: 16))\n'), []);
  // A content: argument nests like a trailing closure.
  assert.deepStrictEqual(rule('GroupBox(content: { GroupBox { Text("x") } })\n'), [1]);
  // Three nested GroupBoxes are one card, reported once.
  assert.deepStrictEqual(rule('GroupBox {\n  GroupBox {\n    GroupBox {\n      Text("x")\n    }\n  }\n}\n'), [1]);
  // A single GroupBox with a content: argument is still one container.
  assert.deepStrictEqual(rule('GroupBox(content: { Text("x") })\n'), []);
});

test("entrance-everywhere reads Moti's from and translateY (#1160)", () => {
  const three = (t) => [1, 2, 3].map((n) => t.replace("N", n)).join("\n") + "\n";
  const rule = (src) => linesFor("entrance-everywhere", src, "HomeScreen.tsx");
  assert.deepStrictEqual(rule(three("<MotiView from={{ opacity: 0, translateY: 24 }} animate={{ opacity: 1, translateY: 0 }}>N</MotiView>")), [1]);
  // No animate target, or an already-visible start, is not an entrance.
  assert.deepStrictEqual(rule(three("<MotiView from={{ opacity: 0, translateY: 24 }}>N</MotiView>")), []);
  assert.deepStrictEqual(rule(three("<MotiView from={{ opacity: 1 }} animate={{ opacity: 1 }}>N</MotiView>")), []);
  // animate has to belong to the Moti tag itself, not to a child or a quoted value.
  assert.deepStrictEqual(rule(three('<MotiView from={{ opacity: 0, translateY: 24 }}><Child animate={{ x: 1 }}>N</Child></MotiView>')), []);
  assert.deepStrictEqual(rule(three('<MotiView from={{ opacity: 0, translateY: 24 }} title="animate={{ x: 1 }}">N</MotiView>')), []);
  assert.deepStrictEqual(rule(three("<MotiView animate={{ opacity: 1 }}>N</MotiView>")), []);
  // Markup written inside a string literal is not a component.
  assert.deepStrictEqual(rule(three("const a = '<MotiView from={{ opacity: 0, translateY: 24 }} animate={{ opacity: 1 }}>x</MotiView>';")), []);
  // translateX counts the same way in a Motion initial.
  assert.deepStrictEqual(
    linesFor("entrance-everywhere", three('<motion.section initial={{ opacity: 0, translateX: -24 }} whileInView={{ opacity: 1, translateX: 0 }}>N</motion.section>'), "Landing.tsx"),
    [1],
  );
});

test("unverified-claim reads each of many star runs in one file the same as on its own (#617)", () => {
  const src = [
    "<button onClick={() => setRating(5)}><span>★★★★★</span></button>",
    "<p>★★★★★</p>",
    "const STARS = \"★★★★★\";",
    "<p>{STARS.slice(0, rating)}</p>",
    "<p>{\"★★★★★\".slice(0, rating)}</p>",
    "const FIXED = \"★★★★★\";",
    "<p>{FIXED.slice(0, 3)}</p>",
    "<a title=\"★★★★★\">★★★★★</a>",
    "<div aria-label=\"Rate this\"><b>★★★★★</b></div>",
    "<p>'★★★★★ ★★★★★'</p>",
  ].join("\n") + "\n";
  assert.deepStrictEqual(linesFor("unverified-claim", src, "a.tsx"), [2, 6, 8, 10]);
});

test("unverified-claim still finds later claims once the star template budget is spent (#617)", () => {
  let src = "";
  for (let i = 0; i < 1500; i++) src += `const S${i} = "★★★★★";\n`;
  src += "x".repeat(20000) + "\n<p>10x faster</p>\n";
  assert.ok(linesFor("unverified-claim", src, "a.tsx").includes(1502));
});

test("unverified-claim keeps a directly sliced star literal quiet once the budget is spent (#617)", () => {
  let src = "";
  for (let i = 0; i < 1500; i++) src += `const S${i} = "★★★★★";\n`;
  src += "x".repeat(20000) + "\n<p>{\"★★★★★\".slice(0, rating)}</p>\n<p>{\"★★★★★\".slice(0, 3)}</p>\n";
  const lines = linesFor("unverified-claim", src, "a.tsx");
  assert.ok(!lines.includes(1502));
  assert.ok(lines.includes(1503));
});

test("unverified-claim reads deeply nested elements around star runs the same (#617)", () => {
  const deep = "<div>".repeat(3000);
  assert.deepStrictEqual(linesFor("unverified-claim", `${deep}\n<p>★★★★★</p>\n<p>★★★★★</p>\n`, "a.tsx"), [2, 3]);
  const input = `<section aria-label="Rate this">${deep}\n<p>★★★★★</p>\n</section>\n<p>★★★★★</p>\n`;
  assert.deepStrictEqual(linesFor("unverified-claim", input, "a.tsx"), [4]);
});
