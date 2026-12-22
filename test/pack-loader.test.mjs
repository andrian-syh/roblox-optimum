/**
 * Verifies that a malformed pack stops the build with the file that caused it, instead of
 * shipping a catalog with a skill silently missing or overwritten.
 */

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { loadPacks } from "../scripts/lib/core/pack-loader.mjs";

const SKILL = "---\nname: demo\ndescription: Use when testing.\n---\n\nBody.\n";

const withRoot = (build, run) => {
  const root = mkdtempSync(join(tmpdir(), "ro-packs-"));
  try {
    build(root);
    run(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
};

const skill = (root, pack, name, text = SKILL) => {
  mkdirSync(join(root, "packs", pack, "skills", name), { recursive: true });
  if (text !== null) writeFileSync(join(root, "packs", pack, "skills", name, "SKILL.md"), text);
};

test("a valid pack loads", () => {
  withRoot((root) => skill(root, "core", "demo"), (root) => assert.equal(loadPacks(root).skills.length, 1));
});

test("a missing packs directory, a bad pack.json, a skill without SKILL.md, and a duplicate skill all throw", () => {
  withRoot(() => {}, (root) => assert.throws(() => loadPacks(root), /no packs\/ directory/));
  withRoot(
    (root) => {
      skill(root, "core", "demo");
      writeFileSync(join(root, "packs", "core", "pack.json"), "{ not json");
    },
    (root) => assert.throws(() => loadPacks(root), /pack\.json is not valid JSON/),
  );
  withRoot((root) => skill(root, "core", "demo", null), (root) => assert.throws(() => loadPacks(root), /has no SKILL\.md/));
  withRoot(
    (root) => {
      skill(root, "core", "demo");
      skill(root, "engineering", "demo");
    },
    (root) => assert.throws(() => loadPacks(root), /defined in both packs\/core and packs\/engineering/),
  );
});
