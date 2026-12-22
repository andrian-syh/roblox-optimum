/**
 * Verifies `--check` exit codes, so a typo in a file name or flag fails CI instead of passing.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { CLI_SCRIPT } from "../scripts/lib/core/project.mjs";

const run = (args) => spawnSync(process.execPath, [CLI_SCRIPT, "--check", ...args], { encoding: "utf8" }).status;

test("--check exits 0 clean, 1 on findings, and 2 on usage errors or unreadable files", () => {
  const dir = mkdtempSync(join(tmpdir(), "ro-cli-"));
  try {
    const clean = join(dir, "Clean.luau");
    const dirty = join(dir, "Dirty.luau");
    writeFileSync(clean, "task.wait(1)\n");
    writeFileSync(dirty, "wait(1)\n");
    assert.equal(run([clean]), 0);
    assert.equal(run([dirty]), 1);
    assert.equal(run(["--format=json", clean]), 0);
    assert.equal(run(["--format", "json", dirty]), 1);
    assert.equal(run([join(dir, "Missing.luau")]), 2);
    assert.equal(run([dirty, join(dir, "Missing.luau")]), 2);
    assert.equal(run(["--bogus", clean]), 2);
    assert.equal(run(["--format", "xml", clean]), 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
