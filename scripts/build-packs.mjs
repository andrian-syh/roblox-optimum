#!/usr/bin/env node
/**
 * Compiles role packs across all auto-discovered harness adapters into root manifests and
 * `dist/`, or verifies zero drift in `--check` mode.
 */

import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { parseArgs } from "node:util";

import { ADAPTERS, getAdapter } from "./lib/adapters/registry.mjs";
import { loadPacks } from "./lib/core/pack-loader.mjs";
import { PACKAGE_ROOT, ranAsScript } from "./lib/core/project.mjs";

/** Directories every file of which a full build generates, so a file the build no longer makes is stale. */
const OWNED_DIRS = ["agents", "dist", join(".codex", "agents")];

function listFiles(dir, found = []) {
  if (!existsSync(dir)) return found;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) listFiles(full, found);
    else found.push(full);
  }
  return found;
}

/**
 * Compiles all packs for the selected adapters (or all registered adapters) and writes or checks files.
 */
export function buildPacks({ root = PACKAGE_ROOT, outRoot = root, target = null, check = false, adapters = ADAPTERS } = {}) {
  const catalog = loadPacks(root);
  const selected = target ? [adapters.find((a) => a.id === target) ?? getAdapter(target)].filter(Boolean) : adapters;
  if (target && selected.length === 0) {
    throw new Error(`Unknown build target "${target}". Available: ${adapters.map((a) => a.id).join(", ")}`);
  }

  const drifted = [];
  const stale = [];
  const hasDist = existsSync(join(outRoot, "dist"));
  const generated = new Set();
  let written = 0;

  for (const adapter of selected) {
    const artifacts = adapter.compile(catalog, outRoot);
    for (const { path: relPath, content } of artifacts) {
      const posixPath = relPath.split("\\").join("/");
      generated.add(posixPath);
      const full = join(outRoot, relPath);
      const normalized = content.replace(/\r\n/g, "\n");
      if (check) {
        if (!hasDist && (relPath.startsWith("dist/") || relPath.startsWith("dist\\"))) continue;
        const current = existsSync(full) ? readFileSync(full, "utf8").replace(/\r\n/g, "\n") : null;
        if (current !== normalized) drifted.push(posixPath);
        continue;
      }
      mkdirSync(dirname(full), { recursive: true });
      writeFileSync(full, normalized);
      written++;
    }
  }

  if (!target) {
    for (const dir of OWNED_DIRS) {
      for (const file of listFiles(join(outRoot, dir))) {
        const rel = relative(outRoot, file).split("\\").join("/");
        if (generated.has(rel)) continue;
        stale.push(rel);
        if (!check) rmSync(file);
      }
    }
  }

  return { drifted: check ? [...drifted, ...stale] : drifted, stale, written, targets: selected.map((a) => a.id) };
}

if (ranAsScript(import.meta.url)) {
  const { values } = parseArgs({
    options: {
      target: { type: "string" },
      check: { type: "boolean", default: false },
      help: { type: "boolean", default: false },
    },
    allowPositionals: false,
  });

  if (values.help) {
    process.stdout.write("Usage: build-packs.mjs [--target <adapter>] [--check]\n");
    process.exit(0);
  }

  try {
    const { drifted, stale, written, targets } = buildPacks({ target: values.target ?? null, check: values.check });
    if (values.check) {
      if (drifted.length > 0) {
        process.stderr.write(
          `build-packs: ${drifted.length} artifact(s) out of date:\n` +
            drifted.map((p) => `  - ${p}\n`).join("") +
            `Run: node scripts/build-packs.mjs\n`,
        );
        process.exit(1);
      }
      process.stdout.write(`build-packs: all artifacts current for ${targets.join(", ")}\n`);
    } else {
      const removed = stale.length > 0 ? `, removed ${stale.length} stale file(s)` : "";
      process.stdout.write(`build-packs: wrote ${written} artifact(s)${removed} for ${targets.join(", ")}\n`);
    }
  } catch (err) {
    process.stderr.write(`build-packs: ${err.message}\n`);
    process.exit(2);
  }
}
