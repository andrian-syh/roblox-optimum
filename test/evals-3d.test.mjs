/**
 * Runs the scorer of the 3D evaluation against models with one planted fault each and against
 * correct models that look like them. Without Blender the test is skipped.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { findBlender, runBlender } from "../evals/3d/blender.mjs";

const blender = findBlender();

test("the 3D scorer finds every planted fault and leaves correct models alone", { skip: blender ? false : "set BLENDER to the Blender executable" }, () => {
  const output = runBlender(blender, fileURLToPath(new URL("../evals/3d/selftest.py", import.meta.url)));
  const [, passed, cases] = /SELFTEST (\d+) of (\d+) cases as expected/.exec(output);
  assert.ok(Number(cases) > 50 && passed === cases, output);
});

test("the scorer for Studio finds every planted fault and leaves correct places alone", { skip: blender ? false : "set BLENDER to the Blender executable" }, () => {
  const output = runBlender(blender, fileURLToPath(new URL("../evals/3d/selftest_build.py", import.meta.url)));
  const [, passed, cases] = /SELFTEST (\d+) of (\d+) cases as expected/.exec(output);
  assert.ok(Number(cases) > 30 && passed === cases, output);
});
