/**
 * Verifies block pairing and section detection on Luau syntax that once fooled the checker:
 * if-expressions, unclosed loops, and comments that merely mention a section.
 */

import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { queueSessionReports } from "../scripts/lib/core/hooks-handler.mjs";
import { inspect } from "../scripts/lib/validators/luau.mjs";

const HEADER = "-- // INITIALIZATION // --\n";
const freezes = (body) => inspect(HEADER + body).some((p) => p.includes("freezes the thread"));

test("an if-expression inside a loop does not hide a frozen loop", () => {
  assert.equal(freezes("while true do\n\tlocal y = if a then 1 else 2\nend"), true);
  assert.equal(freezes("while true do\n\tlocal y = if a then 1 elseif b then 2 else 3\nend"), true);
  assert.equal(freezes("while true do\n\tprint(if a then 1 else 2)\nend"), true);
  assert.equal(freezes("while true do\n\tlocal y = if a then 1 else 2\n\ttask.wait()\nend"), false);
  assert.equal(freezes("while true do\n\tif a then\n\t\ttask.wait(1)\n\tend\nend"), false);
});

test("an if-expression inside an UpdateAsync callback does not hide a yield", () => {
  const source = "store:UpdateAsync(key, function(old)\n\tlocal n = if old then old + 1 else 1\n\ttask.wait(1)\n\treturn n\nend)";
  assert.ok(inspect(source).some((p) => p.includes("UpdateAsync")));
});

test("many unclosed loops are scanned in linear time", () => {
  const source = HEADER + "while true do\n\tx = 1\n".repeat(20_000);
  const start = performance.now();
  inspect(source);
  assert.ok(performance.now() - start < 2_000);
});

test("a comment that mentions a section is not taken for its header", () => {
  const layout = (source) => inspect(source).some((p) => p.includes("Section order"));
  assert.equal(layout("-- // VARIABLES // --\nlocal a = 1\n-- see the INITIALIZATION below\n-- // FUNCTIONS // --\nlocal function f() end\n-- // INITIALIZATION // --\nf()"), false);
  assert.equal(layout("-- // FUNCTIONS // --\nlocal function f() end\n-- // VARIABLES // --\nlocal x = 1"), true);
});

test("a finding fixed and later reintroduced in a session is queued again", () => {
  const dir = mkdtempSync(join(tmpdir(), "ro-session-"));
  try {
    const payload = { session_id: "lexer-test" };
    const path = join(dir, "A.luau");
    const reports = [{ path, status: "problems", problems: ["Line 1: wait() is deprecated. Use task.wait()."] }];
    assert.equal(queueSessionReports(payload, [path], reports, dir).added, 1);
    assert.equal(queueSessionReports(payload, [path], reports, dir).added, 0);
    queueSessionReports(payload, [path], [], dir);
    assert.equal(queueSessionReports(payload, [path], reports, dir).added, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("strings and nested templates inside an interpolation are not read as code", () => {
  const waits = (line) => inspect(line).some((p) => p.includes("wait() is deprecated"));
  for (const line of ['local s = `{"wait()"}`', 'local s = `{f("}")} wait()`', "local s = `a {`wait()`} b`", "local s = `\\z\n   wait()`"]) {
    assert.equal(waits(line), false, line);
  }
  assert.equal(waits("print(`{name}`) wait(1)"), true);
});
