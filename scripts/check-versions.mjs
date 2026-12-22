#!/usr/bin/env node
/**
 * Proves every manifest, pack, and skill card carries the version declared in package.json,
 * and ensures no shipped file pins a fixed version or `@latest` tag.
 */

import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const STATIC_MANIFESTS = [
  ["package.json", [["version"]]],
  ["plugin.json", [["version"]]],
  [join(".claude-plugin", "plugin.json"), [["version"]]],
  [join(".antigravity-plugin", "plugin.json"), [["version"]]],
];

const SKIP = new Set(["node_modules", ".git", "dist", "coverage"]);
const PIN = /roblox-optimum@(?:latest|\d+\.\d+\.\d+)/;

function at(value, path) {
  return path.reduce((here, key) => (here === undefined || here === null ? undefined : here[key]), value);
}

function walk(dir, found = []) {
  for (const entry of readdirSync(dir)) {
    if (SKIP.has(entry)) continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, found);
    else found.push(full);
  }
  return found;
}

function declaredVersion(root = ROOT) {
  return JSON.parse(readFileSync(join(root, "package.json"), "utf8")).version;
}

function packManifests(root = ROOT) {
  const out = [...STATIC_MANIFESTS];
  const marketPath = join(root, ".claude-plugin", "marketplace.json");
  if (existsSync(marketPath)) {
    const market = JSON.parse(readFileSync(marketPath, "utf8"));
    const paths = (market.plugins ?? [])
      .map((entry, idx) => (entry && "version" in entry ? ["plugins", idx, "version"] : null))
      .filter(Boolean);
    if (paths.length > 0) out.push([join(".claude-plugin", "marketplace.json"), paths]);
  }
  const ghMarketPath = join(root, ".github", "plugin", "marketplace.json");
  if (existsSync(ghMarketPath)) {
    const ghMarket = JSON.parse(readFileSync(ghMarketPath, "utf8"));
    const ghPaths = [];
    if ("version" in (ghMarket.metadata ?? {})) ghPaths.push(["metadata", "version"]);
    for (const [idx, entry] of (ghMarket.plugins ?? []).entries()) {
      if (entry && "version" in entry) ghPaths.push(["plugins", idx, "version"]);
    }
    if (ghPaths.length > 0) out.push([join(".github", "plugin", "marketplace.json"), ghPaths]);
  }
  const packsDir = join(root, "packs");
  if (existsSync(packsDir)) {
    for (const pack of readdirSync(packsDir).sort()) {
      const pj = join("packs", pack, "pack.json");
      if (existsSync(join(root, pj))) out.push([pj, [["version"]]]);
    }
  }
  return out;
}

/**
 * Returns version drift entries across package, harness, marketplace, and pack manifests.
 */
export function drifted(version, root = ROOT) {
  const out = [];
  for (const [file, paths] of packManifests(root)) {
    const full = join(root, file);
    if (!existsSync(full)) {
      out.push({ path: file, key: "", found: "the file is missing" });
      continue;
    }
    const json = JSON.parse(readFileSync(full, "utf8"));
    for (const path of paths) {
      const found = at(json, path);
      if (found !== version) out.push({ path: file, key: path.join("."), found: String(found) });
    }
  }
  return out;
}

function skillCards(root = ROOT) {
  const found = [];
  const packsDir = join(root, "packs");
  if (existsSync(packsDir)) {
    for (const pack of readdirSync(packsDir).sort()) {
      const sDir = join(packsDir, pack, "skills");
      if (!existsSync(sDir)) continue;
      for (const skill of readdirSync(sDir).sort()) {
        const card = join("packs", pack, "skills", skill, "SKILL.md");
        if (existsSync(join(root, card))) found.push(card);
      }
    }
  }
  const topSkills = join(root, "skills");
  if (existsSync(topSkills)) {
    for (const skill of readdirSync(topSkills).sort()) {
      const card = join("skills", skill, "SKILL.md");
      if (existsSync(join(root, card))) found.push(card);
    }
  }
  return found;
}

function driftedSkills(version, root = ROOT) {
  const out = [];
  for (const file of skillCards(root)) {
    const head = readFileSync(join(root, file), "utf8").split(/^---$/m)[1] ?? "";
    const found = head.match(/^\s+version:\s*"?([^"\n]+)"?\s*$/m)?.[1];
    if (found !== version) out.push({ path: file, key: "metadata.version", found: String(found) });
  }
  return out;
}

/**
 * Lists files carrying a pinned version or `@latest` reference outside CHANGELOG.md and self-tests.
 */
export function pinned(root = ROOT) {
  return walk(root)
    .filter((full) => !/(?:CHANGELOG\.md|check-versions\.mjs|audit\.mjs|[\\/]audit[\\/][^\\/]+\.mjs)$/i.test(full))
    .filter((full) => !/[\\/]test[\\/]/.test(full))
    .filter((full) => {
      try {
        return PIN.test(readFileSync(full, "utf8"));
      } catch {
        return false;
      }
    })
    .map((full) => relative(root, full).split("\\").join("/"));
}

const PLUGIN_FILES = [
  "packs/",
  "skills/",
  "agents/",
  "rules/",
  "hooks/",
  "AGENTS.md",
  "plugin.json",
  "hooks.json",
  "mcp.json",
  "mcp_config.json",
  ".mcp.json",
  ".lsp.json",
  ".claude-plugin/",
  ".antigravity-plugin/",
  ".agents/",
  "scripts/roblox-optimum.mjs",
  "scripts/roblox-mcp.mjs",
  "scripts/studio-mcp-antigravity.mjs",
  "scripts/build-packs.mjs",
  "scripts/sync-rules.mjs",
  "scripts/opencode-plugin.mjs",
  "scripts/lib/",
];

function unshipped(root = ROOT) {
  const shipped = new Set(JSON.parse(readFileSync(join(root, "package.json"), "utf8")).files ?? []);
  return PLUGIN_FILES.filter((file) => !shipped.has(file));
}

function fix(version, reports, root = ROOT) {
  const files = new Set(reports.map((r) => r.path).filter((p) => p !== "package.json"));
  for (const file of files) {
    const stale = new Set(reports.filter((r) => r.path === file).map((r) => r.found));
    const full = join(root, file);
    if (!existsSync(full)) continue;
    const before = readFileSync(full, "utf8");
    const after = /\.md$/.test(file)
      ? before.replace(/^(\s+version:\s*")\d+\.\d+\.\d+(")/m, `$1${version}$2`)
      : before.replace(/("version"\s*:\s*")(\d+\.\d+\.\d+)(")/g, (whole, open, found, close) =>
          stale.has(found) ? `${open}${version}${close}` : whole,
        );
    if (after === before) continue;
    writeFileSync(full, after);
    process.stdout.write(`  updated ${file}\n`);
  }
}

function main(fixing = process.argv.includes("--fix")) {
  const version = declaredVersion();
  const manifests = packManifests();
  const reports = [...drifted(version), ...driftedSkills(version)];
  const pins = pinned();
  const missing = unshipped();

  if (fixing && reports.length > 0) {
    process.stdout.write(`check-versions: writing ${version} into ${reports.length} place(s):\n`);
    fix(version, reports);
    return main(false);
  }

  if (reports.length === 0 && pins.length === 0 && missing.length === 0) {
    const cards = skillCards().length;
    process.stdout.write(
      `check-versions: ${manifests.length} manifests and ${cards} skill cards all at ${version}\n`,
    );
    return 0;
  }

  if (missing.length > 0) {
    process.stderr.write(
      `\ncheck-versions: package.json files list omits required plugin entries:\n` +
        missing.map((file) => `  ${file}\n`).join(""),
    );
  }
  if (reports.length > 0) {
    process.stderr.write(
      `check-versions: package.json declares ${version}, but:\n` +
        reports.map((r) => `  ${r.path}${r.key ? ` (${r.key})` : ""}: ${r.found}\n`).join("") +
        `Run node scripts/check-versions.mjs --fix to sync.\n`,
    );
  }
  if (pins.length > 0) {
    process.stderr.write(
      `\ncheck-versions: these files pin a version or @latest:\n` +
        pins.map((p) => `  ${p}\n`).join(""),
    );
  }
  return 1;
}

if (resolve(process.argv[1] ?? "") === fileURLToPath(import.meta.url)) process.exit(main());
