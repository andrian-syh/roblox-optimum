/**
 * Verifies that a malformed pack stops the build with the file that caused it, instead of
 * shipping a catalog with a skill silently missing or overwritten.
 */

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { loadPacks } from "../scripts/lib/core/pack-loader.mjs";
import { PACKAGE_ROOT } from "../scripts/lib/core/project.mjs";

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

test("an agent skill must be bare and reachable from its pack install", () => {
  const agent = (root, pack, skills) => {
    mkdirSync(join(root, "packs", pack, "agents"), { recursive: true });
    writeFileSync(join(root, "packs", pack, "agents", "a.md"), `---\nname: a\ndescription: d\nskills: ${skills}\n---\n\nBody.\n`);
  };
  const deps = (root, pack, list) => {
    mkdirSync(join(root, "packs", pack), { recursive: true });
    writeFileSync(join(root, "packs", pack, "pack.json"), JSON.stringify({ name: pack, dependencies: list }));
  };
  withRoot((root) => { skill(root, "engineering", "demo"); agent(root, "engineering", '["demo"]'); }, (root) => assert.equal(loadPacks(root).agents.length, 1));
  withRoot((root) => { skill(root, "core", "demo"); deps(root, "engineering", ["core"]); agent(root, "engineering", '["demo"]'); }, (root) => assert.equal(loadPacks(root).agents.length, 1));
  withRoot((root) => { skill(root, "engineering", "demo"); agent(root, "engineering", '["roblox-optimum:demo"]'); }, (root) => assert.throws(() => loadPacks(root), /must be a bare skill name/));
  withRoot((root) => { skill(root, "ui-2d", "demo"); agent(root, "engineering", '["demo"]'); }, (root) => assert.throws(() => loadPacks(root), /not in packs\/engineering or its dependencies/));
  withRoot((root) => { agent(root, "engineering", '["missing"]'); }, (root) => assert.throws(() => loadPacks(root), /not in packs\/engineering/));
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

test("no skill asks for tools, because Claude Code then asks before it opens the skill", () => {
  for (const skill of loadPacks(PACKAGE_ROOT).skills) {
    assert.doesNotMatch(readFileSync(skill.file, "utf8"), /^allowed-tools:/m, skill.name);
  }
});
