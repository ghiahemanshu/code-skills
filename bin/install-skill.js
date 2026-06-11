#!/usr/bin/env node
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");

const packageRoot = path.resolve(__dirname, "..");
const defaultSkill = "grounded-security-review";
const copyEntries = ["SKILL.md", "agents", "references", "assets", "scripts"];

function usage() {
  console.log(`Usage:
  npx github:ghiahemanshu/code-skills [install] [skill-name] [options]

Examples:
  npx github:ghiahemanshu/code-skills
  npx github:ghiahemanshu/code-skills install grounded-security-review
  npx github:ghiahemanshu/code-skills install grounded-security-review --force

Options:
  --target <dir>       Skills directory to install into. Defaults to $CODEX_HOME/skills or ~/.codex/skills.
  --codex-home <dir>   Codex home directory. Ignored when --target is provided.
  --force              Replace an existing installed skill.
  --list               List skills bundled in this package.
  -h, --help           Show this help.
`);
}

function parseArgs(argv) {
  const options = {
    force: false,
    help: false,
    list: false,
    target: null,
    codexHome: null,
    positional: []
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === "--force") {
      options.force = true;
    } else if (arg === "--help" || arg === "-h") {
      options.help = true;
    } else if (arg === "--list") {
      options.list = true;
    } else if (arg === "--target") {
      index += 1;
      if (!argv[index]) throw new Error("--target requires a directory");
      options.target = argv[index];
    } else if (arg === "--codex-home") {
      index += 1;
      if (!argv[index]) throw new Error("--codex-home requires a directory");
      options.codexHome = argv[index];
    } else if (arg.startsWith("--")) {
      throw new Error(`Unknown option: ${arg}`);
    } else {
      options.positional.push(arg);
    }
  }

  return options;
}

function resolveSkillName(positional) {
  if (positional.length === 0) return defaultSkill;
  if (positional[0] === "install") return positional[1] || defaultSkill;
  return positional[0];
}

function validateSkillName(skillName) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(skillName)) {
    throw new Error(`Invalid skill name: ${skillName}`);
  }
}

function listSkills() {
  return fs.readdirSync(packageRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .filter((name) => fs.existsSync(path.join(packageRoot, name, "SKILL.md")))
    .sort();
}

function copyRecursive(source, destination) {
  const stat = fs.statSync(source);

  if (stat.isDirectory()) {
    fs.mkdirSync(destination, { recursive: true });
    for (const child of fs.readdirSync(source)) {
      copyRecursive(path.join(source, child), path.join(destination, child));
    }
    return;
  }

  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.copyFileSync(source, destination);
}

function installSkill(options) {
  const skillName = resolveSkillName(options.positional);
  validateSkillName(skillName);

  const sourceDir = path.join(packageRoot, skillName);
  if (!fs.existsSync(path.join(sourceDir, "SKILL.md"))) {
    const available = listSkills();
    throw new Error(`Skill not found: ${skillName}${available.length ? `\nAvailable skills: ${available.join(", ")}` : ""}`);
  }

  const codexHome = path.resolve(options.codexHome || process.env.CODEX_HOME || path.join(os.homedir(), ".codex"));
  const skillsDir = path.resolve(options.target || path.join(codexHome, "skills"));
  const targetDir = path.join(skillsDir, skillName);

  if (fs.existsSync(targetDir)) {
    if (!options.force) {
      throw new Error(`Skill already exists at ${targetDir}\nRe-run with --force to replace it.`);
    }
    fs.rmSync(targetDir, { recursive: true, force: true });
  }

  fs.mkdirSync(targetDir, { recursive: true });

  for (const entry of copyEntries) {
    const source = path.join(sourceDir, entry);
    if (fs.existsSync(source)) {
      copyRecursive(source, path.join(targetDir, entry));
    }
  }

  console.log(`Installed ${skillName} to ${targetDir}`);
}

function main() {
  try {
    const options = parseArgs(process.argv.slice(2));

    if (options.help) {
      usage();
      return;
    }

    if (options.list) {
      for (const skill of listSkills()) console.log(skill);
      return;
    }

    installSkill(options);
  } catch (error) {
    console.error(`Error: ${error.message}`);
    console.error("Run with --help for usage.");
    process.exitCode = 1;
  }
}

main();
