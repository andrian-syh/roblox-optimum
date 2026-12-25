/**
 * Verifies that the build and sync checks report a changed or leftover generated file, so a
 * checker that always says "current" cannot pass.
 */

import assert from "node:assert/strict";
import { cpSync, existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { buildPacks } from "../scripts/build-packs.mjs";
import { PACKAGE_ROOT } from "../scripts/lib/core/project.mjs";
import { syncRules } from "../scripts/sync-rules.mjs";

test("build-packs reports an edited artifact and a stale one, and a build clears both", () => {
  const out = mkdtempSync(join(tmpdir(), "ro-build-"));
  try {
    buildPacks({ outRoot: out });
    assert.deepEqual(buildPacks({ outRoot: out, check: true }).drifted, []);

    writeFileSync(join(out, "agents", "scout.md"), "edited by hand\n");
    writeFileSync(join(out, "agents", "retired.md"), "left behind\n");
    const { drifted } = buildPacks({ outRoot: out, check: true });
    assert.ok(drifted.includes("agents/scout.md"), "an edited artifact is reported");
    assert.ok(drifted.includes("agents/retired.md"), "a file the build no longer makes is reported");

    buildPacks({ outRoot: out });
    assert.deepEqual(buildPacks({ outRoot: out, check: true }).drifted, []);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test("sync-rules reports an edited synced file", () => {
  const root = mkdtempSync(join(tmpdir(), "ro-sync-"));
  try {
    for (const entry of ["packs", "skills", "rules", ".github", "AGENTS.md", "package.json"]) {
      cpSync(join(PACKAGE_ROOT, entry), join(root, entry), { recursive: true });
    }
    assert.deepEqual(syncRules({ root, check: true }).drifted, []);
    writeFileSync(join(root, "rules", "roblox-luau.md"), "edited by hand\n");
    writeFileSync(join(root, ".github", "copilot-instructions.md"), "edited by hand\n");
    writeFileSync(join(root, ".github", "agents", "roblox-scout.agent.md"), "edited by hand\n");
    assert.deepEqual(syncRules({ root, check: true }).drifted.sort(), [
      ".github/agents/roblox-scout.agent.md",
      ".github/copilot-instructions.md",
      "rules/roblox-luau.md",
    ]);

    rmSync(join(root, ".github"), { recursive: true });
    syncRules({ root });
    assert.equal(existsSync(join(root, ".github")), false, "an installed package gains no .github folder");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
