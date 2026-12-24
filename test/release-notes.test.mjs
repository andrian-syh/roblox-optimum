/**
 * Verifies that release notes come from the version's own CHANGELOG section and that a missing
 * or empty section stops a release instead of publishing blank notes.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { test } from "node:test";

import { PACKAGE_ROOT, VERSION } from "../scripts/lib/core/project.mjs";
import { releaseNotes } from "../scripts/release-notes.mjs";

const COMPARE = "https://github.com/andrian-syh/roblox-optimum/compare/v1.1.0...v1.2.0";
const SAMPLE = [
  "# Changelog", "", "## [Unreleased]", "", "## [1.2.0] - 2026-01-02", "", "Second.", "", "### Added", "", "- Two.", "",
  "## [1.1.0] - 2026-01-01", "", "First.", "", "## [1.0.0] - 2025-12-31", "", `[1.2.0]: ${COMPARE}`, "",
].join("\n");

test("release notes hold only the requested section and its compare link", () => {
  const notes = releaseNotes(SAMPLE, "1.2.0");
  assert.equal(notes, `Second.\n\n### Added\n\n- Two.\n\n**Full changelog:** ${COMPARE}\n`);
  assert.equal(releaseNotes(SAMPLE.replaceAll("\n", "\r\n"), "1.2.0"), notes);
  assert.equal(releaseNotes(SAMPLE, "1.1.0"), "First.\n");
});

test("a missing, empty, or partial version has no release notes", () => {
  for (const version of ["9.9.9", "1.0.0", "1.2", "1x2x0", ""]) {
    assert.throws(() => releaseNotes(SAMPLE, version), /no notes/, version);
  }
});

test("the command prints notes for the package version and fails for an unknown one", () => {
  const run = (...args) => spawnSync(process.execPath, [join(PACKAGE_ROOT, "scripts", "release-notes.mjs"), ...args], { encoding: "utf8" });
  const current = run(VERSION);
  assert.equal(current.status, 0);
  assert.match(current.stdout, /### /);
  assert.equal(run("9.9.9").status, 1);
  assert.equal(run().status, 1);
});
