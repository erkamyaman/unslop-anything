"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");

const MATCHER = "Write|Edit|MultiEdit";

const usage = `Usage:
  npx unslop-anything hook             run the detector after each edit Claude Code makes, in projects with a .unslop-anything folder
  npx unslop-anything hook --project   the same for this project only, on every UI file
  npx unslop-anything hook --remove    take the hook out again (add --project for this project)`;

// Our command is one of the commands an entry can hold, not the entry itself: another tool's
// formatter often sits under the same matcher (issue #1280).
const isOurs = (h) =>
  !!h && typeof h.command === "string" && /unslop-anything/.test(h.command) && /hook\.js/.test(h.command);
const ours = (entry) => Array.isArray(entry && entry.hooks) && entry.hooks.some(isOurs);
// The entry without our command, and without an empty hook list.
const withoutOurs = (entry) => ({ ...entry, hooks: (Array.isArray(entry && entry.hooks) ? entry.hooks : []).filter((h) => !isOurs(h)) });

module.exports = function hook(args) {
  if (args.includes("--help") || args.includes("-h")) {
    console.log(usage);
    return 0;
  }
  const unknown = args.find((a) => !["--project", "--remove"].includes(a));
  if (unknown) {
    console.error(`${unknown.startsWith("-") ? "Unknown option" : "Unknown command"} ${unknown}\n\n${usage}`);
    return 1;
  }
  const project = args.includes("--project");
  const remove = args.includes("--remove");
  const home = os.homedir();
  if (!project && (!home || !path.isAbsolute(home))) {
    console.error("Could not find your home folder. Set HOME (USERPROFILE on Windows) to an absolute path.");
    return 1;
  }
  const base = project ? process.cwd() : home;
  const settingsPath = path.join(base, ".claude", "settings.json");
  const script = path.join(base, ".claude", "skills", "unslop-anything", "scripts", "hook.js");

  let settings = {};
  if (fs.existsSync(settingsPath)) {
    try {
      settings = JSON.parse(fs.readFileSync(settingsPath, "utf8"));
    } catch {
      console.error(`${settingsPath} is not valid JSON, so it was left alone. Fix it, then run this again.`);
      return 1;
    }
    if (!settings || typeof settings !== "object" || Array.isArray(settings)) {
      console.error(`${settingsPath} does not hold a settings object, so it was left alone.`);
      return 1;
    }
  }

  const hooks = settings.hooks && typeof settings.hooks === "object" ? settings.hooks : {};
  const list = Array.isArray(hooks.PostToolUse) ? hooks.PostToolUse : [];
  const present = list.some(ours);
  // Every entry loses only our command: a formatter sharing the matcher stays where it is.
  const stripped = () => list.map(withoutOurs).filter((entry) => entry.hooks.length);

  if (remove) {
    if (!present) {
      console.log(`No unslop-anything hook in ${settingsPath}.`);
      return 0;
    }
    const left = stripped();
    if (left.length) hooks.PostToolUse = left;
    else delete hooks.PostToolUse;
    if (Object.keys(hooks).length) settings.hooks = hooks;
    else delete settings.hooks;
  } else {
    if (!fs.existsSync(script)) {
      console.error(`The skill is not installed at ${path.dirname(path.dirname(script))}.\nInstall it for Claude Code first: npx unslop-anything --agent claude${project ? " --project" : ""}`);
      return 1;
    }
    const command = project
      ? `node "$CLAUDE_PROJECT_DIR/.claude/skills/unslop-anything/scripts/hook.js" --always`
      : `node "${script}"`;
    // Ours is added to the entry that already uses the matcher, so a formatter under it keeps
    // running, and a stale copy of our own command is dropped first.
    const base = stripped();
    const target = base.find((entry) => entry.matcher === MATCHER);
    if (target) target.hooks.push({ type: "command", command, timeout: 10 });
    else base.push({ matcher: MATCHER, hooks: [{ type: "command", command, timeout: 10 }] });
    hooks.PostToolUse = base;
    settings.hooks = hooks;
  }

  fs.mkdirSync(path.dirname(settingsPath), { recursive: true });
  const temp = `${settingsPath}.unslop-${process.pid}`;
  fs.writeFileSync(temp, `${JSON.stringify(settings, null, 2)}\n`);
  fs.renameSync(temp, settingsPath);

  if (remove) {
    console.log(`Removed the unslop-anything hook from ${settingsPath}.`);
  } else {
    const where = project ? "every UI file in this project" : "UI files in projects that have a .unslop-anything folder";
    console.log(`Added the unslop-anything hook to ${settingsPath}.\nAfter each edit, Claude Code now runs the detector on ${where} and sees what it finds.\nStart a new Claude Code session to load it. Remove it with: npx unslop-anything hook --remove${project ? " --project" : ""}`);
  }
  return 0;
};
