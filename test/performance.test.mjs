/**
 * Guards the checker against super-linear regex time on long lines, since hooks run under a
 * host timeout and the MCP check_luau tool accepts arbitrary source.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { DEPRECATED, HAZARDS } from "../scripts/lib/core/catalog.mjs";
import { inspect, inspectStyle } from "../scripts/lib/validators/luau.mjs";

const SIZE = 20_000;
const PATTERN_BUDGET_MS = 250;
const FILE_BUDGET_MS = 2_000;

const ADVERSARIAL = [
  `local ${"a".repeat(SIZE)} = 1`,
  `local x = ${"badgeservice".repeat(SIZE / 12)}`,
  `local x = ${"ContentProvider".repeat(SIZE / 15)}`,
  "GetService(".repeat(SIZE / 11),
  `while true do\n${"x".repeat(SIZE)}\nend`,
  `x = ${"a.b:".repeat(SIZE / 4)}`,
  `local function ${"a.".repeat(SIZE / 2)}(`,
  `local function f(${"a,".repeat(SIZE / 2)})\nend`,
  `local QUESTS: ${"x ".repeat(SIZE / 2)}= {`,
  `local QUESTS = {${"A = { },".repeat(SIZE / 8)}}\nfor id in QUESTS do\nend`,
  `-- [${"= ]".repeat(SIZE / 3)}`,
];

const elapsed = (fn) => {
  const start = performance.now();
  fn();
  return performance.now() - start;
};

test("every catalog pattern stays linear on long identifier lines", () => {
  for (const [pattern, name] of [...DEPRECATED, ...HAZARDS]) {
    for (const line of ADVERSARIAL) {
      const ms = elapsed(() => pattern.test(line));
      assert.ok(ms < PATTERN_BUDGET_MS, `${name} took ${ms.toFixed(0)} ms on a ${line.length}-char line`);
    }
  }
});

test("inspect finishes adversarial sources within the hook budget", () => {
  for (const source of ADVERSARIAL) {
    const ms = elapsed(() => [inspect(source), inspectStyle(source, { isNewScript: true })]);
    assert.ok(ms < FILE_BUDGET_MS, `inspect took ${ms.toFixed(0)} ms on a ${source.length}-char source`);
  }
});
