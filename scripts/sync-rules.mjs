#!/usr/bin/env node
/**
 * Mirrors pack skills from `packs/` into top-level `skills/` for unified installs, and
 * generates `rules/roblox-luau.md` and the GitHub Copilot files from `AGENTS.md` and `packs/`.
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";

import { cleanAgentBody } from "./lib/adapters/shared/agents.mjs";
import { loadPacks } from "./lib/core/pack-loader.mjs";
import { PACKAGE_ROOT, ranAsScript } from "./lib/core/project.mjs";

const GENERATED_NOTICE = "<!-- Generated from AGENTS.md. Edit that file. -->";
const COPILOT_RULES = ".github/copilot-instructions.md";
const COPILOT_AGENTS = ".github/agents";
const RULE_FRONTMATTER = [
  "---",
  "trigger: glob",
  'globs: "*.luau, **/*.luau, **/*.project.json, **/sourcemap.json, **/wally.toml, **/rokit.toml, **/aftman.toml, **/selene.toml"',
  "description: Roblox and Luau coding standards and runtime invariants",
  "---",
].join("\n");

function collectTree(dir, out = new Map(), base = dir) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir).filter((entry) => entry !== "__pycache__").sort()) {
    const full = join(dir, name);
    const rel = relative(base, full).split("\\").join("/");
    if (statSync(full).isDirectory()) collectTree(full, out, base);
    else out.set(rel, readFileSync(full));
  }
  return out;
}

/** Renders a pack subagent as a read-only GitHub Copilot custom agent. */
function copilotAgent({ name, description, body }, source) {
  return [
    "---",
    `name: roblox-${name}`,
    `description: ${JSON.stringify(description)}`,
    'tools: ["read", "search"]',
    "---",
    `<!-- Generated from ${source}. Edit that file. -->`,
    "",
    cleanAgentBody(body).trim(),
    "",
  ].join("\n");
}

function desiredOutputs(root = PACKAGE_ROOT) {
  const { packs } = loadPacks(root);
  const desired = new Map();

  for (const pack of packs) {
    for (const skill of pack.skills) {
      const files = collectTree(skill.dir);
      for (const [rel, buf] of files.entries()) {
        desired.set(`skills/${skill.name}/${rel}`, buf);
      }
    }
  }

  const agentsBody = readFileSync(join(root, "AGENTS.md"), "utf8").replace(/\r\n/g, "\n");
  desired.set("rules/roblox-luau.md", Buffer.from(`${RULE_FRONTMATTER}\n${GENERATED_NOTICE}\n\n${agentsBody}`, "utf8"));

  if (existsSync(join(root, ".github"))) {
    desired.set(COPILOT_RULES, Buffer.from(`${GENERATED_NOTICE}\n\n${agentsBody}`, "utf8"));
    for (const pack of packs) {
      for (const agent of pack.agents) {
        const text = copilotAgent(agent, `packs/${pack.name}/agents/${agent.name}.md`);
        desired.set(`${COPILOT_AGENTS}/roblox-${agent.name}.agent.md`, Buffer.from(text, "utf8"));
      }
    }
  }

  return desired;
}

function existingSynced(root = PACKAGE_ROOT) {
  const existing = new Map();
  for (const top of ["skills", "rules", COPILOT_AGENTS]) {
    const dir = join(root, top);
    if (!existsSync(dir)) continue;
    for (const [rel, buf] of collectTree(dir).entries()) {
      existing.set(`${top}/${rel}`, buf);
    }
  }
  const copilotRules = join(root, COPILOT_RULES);
  if (existsSync(copilotRules)) existing.set(COPILOT_RULES, readFileSync(copilotRules));
  return existing;
}

function pruneEmptyDirs(dir) {
  if (!existsSync(dir)) return true;
  let empty = true;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      if (pruneEmptyDirs(full)) rmSync(full, { recursive: true, force: true });
      else empty = false;
    } else {
      empty = false;
    }
  }
  return empty;
}

/**
 * Synchronizes top-level `skills/`, `rules/roblox-luau.md`, and a checkout's GitHub Copilot
 * files from `packs/` and `AGENTS.md`.
 */
export function syncRules({ root = PACKAGE_ROOT, check = false } = {}) {
  const desired = desiredOutputs(root);
  const existing = existingSynced(root);
  const drifted = [];
  const stale = [];

  for (const [relPath, buf] of desired.entries()) {
    const prev = existing.get(relPath);
    const same =
      prev !== undefined &&
      (relPath.endsWith(".md") || relPath.endsWith(".json")
        ? prev.toString("utf8").replace(/\r\n/g, "\n") === buf.toString("utf8").replace(/\r\n/g, "\n")
        : prev.equals(buf));
    if (!same) drifted.push(relPath);
  }

  for (const relPath of existing.keys()) {
    if (!desired.has(relPath)) stale.push(relPath);
  }

  if (check) {
    return { drifted: [...drifted, ...stale], written: 0, removed: 0 };
  }

  for (const relPath of stale) {
    rmSync(join(root, relPath), { force: true });
  }
  for (const top of ["skills", "rules"]) {
    const dir = join(root, top);
    if (!existsSync(dir)) continue;
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      if (statSync(full).isDirectory() && pruneEmptyDirs(full)) {
        rmSync(full, { recursive: true, force: true });
      }
    }
  }

  for (const relPath of drifted) {
    const full = join(root, relPath);
    mkdirSync(dirname(full), { recursive: true });
    const content = desired.get(relPath);
    writeFileSync(full, content);
  }

  return { drifted: [], written: drifted.length, removed: stale.length };
}

if (ranAsScript(import.meta.url)) {
  const mode = process.argv[2];
  if (mode !== undefined && mode !== "--check") {
    process.stderr.write(`sync-rules: unknown option ${mode}\n\nUsage: sync-rules.mjs [--check]\n`);
    process.exit(2);
  }

  const check = mode === "--check";
  const result = syncRules({ check });
  if (check) {
    if (result.drifted.length > 0) {
      process.stderr.write(
        `sync-rules: ${result.drifted.length} synced file(s) out of date:\n` +
          result.drifted.map((p) => `  - ${p}\n`).join("") +
          `Run: node scripts/sync-rules.mjs\n`,
      );
      process.exit(1);
    }
    process.stdout.write("sync-rules: all synced skills, agents, and rules are current\n");
  } else {
    process.stdout.write(`sync-rules: wrote ${result.written} file(s), removed ${result.removed} stale file(s)\n`);
  }
}
