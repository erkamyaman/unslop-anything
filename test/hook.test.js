"use strict";

const test = require("node:test");
const assert = require("node:assert");
const path = require("path");
const fs = require("fs");
const os = require("os");
const { spawnSync } = require("child_process");

const hookPath = path.join(__dirname, "..", "skills", "unslop-anything", "scripts", "hook.js");
const cliPath = path.join(__dirname, "..", "cli", "install.js");
const SLOP = '<p>Oops! Something went wrong</p>\n';

function withDir(fn) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "unslop-hook-")));
  try {
    return fn(root);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

const runHook = (payload, args = []) =>
  spawnSync(process.execPath, [hookPath, ...args], { input: typeof payload === "string" ? payload : JSON.stringify(payload), encoding: "utf8" });

const cli = (args, { cwd, home }) =>
  spawnSync(process.execPath, [cliPath, ...args], { cwd, encoding: "utf8", env: { ...process.env, HOME: home, USERPROFILE: home } });

test("the hook reports findings on an edited UI file inside a project that uses unslop-anything", () => {
  withDir((root) => {
    fs.mkdirSync(path.join(root, ".unslop-anything"));
    fs.mkdirSync(path.join(root, "src"));
    const file = path.join(root, "src", "Error.html");
    fs.writeFileSync(file, SLOP);
    const out = runHook({ tool_name: "Edit", tool_input: { file_path: file } });
    assert.strictEqual(out.status, 0);
    const context = JSON.parse(out.stdout).hookSpecificOutput;
    assert.strictEqual(context.hookEventName, "PostToolUse");
    assert.match(context.additionalContext, /Error\.html after the edit: 1 finding\./);
    assert.match(context.additionalContext, /line 1, oops-error \(noticeable\)/);
  });
});

test("the hook stays quiet outside such a project unless told --always, and on clean, non-UI or missing files", () => {
  withDir((root) => {
    const file = path.join(root, "Error.html");
    fs.writeFileSync(file, SLOP);
    const outside = runHook({ tool_input: { file_path: file } });
    assert.strictEqual(outside.status, 0);
    assert.strictEqual(outside.stdout, "");
    assert.match(JSON.parse(runHook({ tool_input: { file_path: file } }, ["--always"]).stdout).hookSpecificOutput.additionalContext, /oops-error/);

    fs.writeFileSync(path.join(root, "Clean.html"), "<p>Saved</p>\n");
    fs.writeFileSync(path.join(root, "notes.md"), "Oops! Something went wrong\n");
    for (const name of ["Clean.html", "notes.md", "gone.html"]) {
      const out = runHook({ tool_input: { file_path: path.join(root, name) } }, ["--always"]);
      assert.strictEqual(out.status, 0, name);
      assert.strictEqual(out.stdout, "", name);
    }
    for (const bad of ["not json", "{}", JSON.stringify({ tool_input: { file_path: 3 } })]) {
      const out = runHook(bad, ["--always"]);
      assert.strictEqual(out.status, 0);
      assert.strictEqual(out.stdout, "");
    }
  });
});

test("hook adds one entry to the global settings, keeps other hooks, and --remove takes only it out", () => {
  withDir((home) => {
    assert.strictEqual(cli(["--agent", "claude"], { cwd: home, home }).status, 0);
    const settingsPath = path.join(home, ".claude", "settings.json");
    const other = { matcher: "Bash", hooks: [{ type: "command", command: "echo hi" }] };
    const command = `node "${path.join(home, ".claude", "skills", "unslop-anything", "scripts", "hook.js")}"`;
    const shared = { matcher: "Write|Edit|MultiEdit", hooks: [{ type: "command", command: "echo format" }] };
    const before = { model: "x", hooks: { PostToolUse: [other, shared] } };
    const installed = { ...before, hooks: { PostToolUse: [other, { ...shared, hooks: [{ type: "command", command }, ...shared.hooks] }] } };
    const seed = () => fs.writeFileSync(settingsPath, JSON.stringify(installed));

    seed();
    assert.strictEqual(cli(["hook", "--remove"], { cwd: home, home }).status, 0);
    assert.deepStrictEqual(JSON.parse(fs.readFileSync(settingsPath, "utf8")), before);

    seed();
    const added = cli(["hook"], { cwd: home, home });
    assert.strictEqual(added.status, 0, added.stderr);
    assert.strictEqual(cli(["hook"], { cwd: home, home }).status, 0);
    const settings = JSON.parse(fs.readFileSync(settingsPath, "utf8"));
    assert.strictEqual(settings.model, "x");
    assert.deepStrictEqual(settings.hooks.PostToolUse.slice(0, 2), [other, shared]);
    assert.strictEqual(settings.hooks.PostToolUse.length, 3);
    const ours = settings.hooks.PostToolUse[2];
    assert.strictEqual(ours.matcher, "Write|Edit|MultiEdit");
    assert.deepStrictEqual(ours.hooks.map((h) => h.command), [command]);

    assert.strictEqual(cli(["hook", "--remove"], { cwd: home, home }).status, 0);
    assert.deepStrictEqual(JSON.parse(fs.readFileSync(settingsPath, "utf8")), before);
    assert.match(cli(["hook", "--remove"], { cwd: home, home }).stdout, /No unslop-anything hook/);
  });
});

test("hook --project writes the project settings with a portable command that runs on every UI file", () => {
  withDir((root) => {
    const home = path.join(root, "home");
    const project = path.join(root, "app");
    fs.mkdirSync(home);
    fs.mkdirSync(project);
    assert.strictEqual(cli(["--agent", "claude", "--project"], { cwd: project, home }).status, 0);
    const out = cli(["hook", "--project"], { cwd: project, home });
    assert.strictEqual(out.status, 0, out.stderr);
    const settings = JSON.parse(fs.readFileSync(path.join(project, ".claude", "settings.json"), "utf8"));
    assert.strictEqual(settings.hooks.PostToolUse[0].hooks[0].command, 'node "$CLAUDE_PROJECT_DIR/.claude/skills/unslop-anything/scripts/hook.js" --always');
    assert.ok(!fs.existsSync(path.join(home, ".claude", "settings.json")));
    assert.strictEqual(cli(["hook", "--remove", "--project"], { cwd: project, home }).status, 0);
    assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(project, ".claude", "settings.json"), "utf8")), {});
  });
});

test("hook refuses without the installed skill, with unreadable settings, and with an unknown option", () => {
  withDir((home) => {
    const missing = cli(["hook"], { cwd: home, home });
    assert.strictEqual(missing.status, 1);
    assert.match(missing.stderr, /npx unslop-anything --agent claude/);
    assert.ok(!fs.existsSync(path.join(home, ".claude", "settings.json")));

    assert.strictEqual(cli(["--agent", "claude"], { cwd: home, home }).status, 0);
    const settingsPath = path.join(home, ".claude", "settings.json");
    fs.writeFileSync(settingsPath, "{ not json");
    const broken = cli(["hook"], { cwd: home, home });
    assert.strictEqual(broken.status, 1);
    assert.strictEqual(fs.readFileSync(settingsPath, "utf8"), "{ not json");

    assert.strictEqual(cli(["hook", "--global"], { cwd: home, home }).status, 1);
  });
});
