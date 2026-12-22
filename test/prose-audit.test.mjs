/**
 * Unit tests for the deterministic prose linter verifying frontmatter/code stripping and detection
 * of dashes, decorative symbols, stock AI phrases, meta-narration, title-case headings, and banned terms.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { auditProse, stripCodeAndMeta } from "../scripts/lib/prose/prose-audit.mjs";

test("clean prose with code blocks, inline code, URLs, and proper nouns passes", () => {
  const doc = `---
name: eng-luau
description: "Luau gameplay standards for Roblox."
---

# Roblox Luau standards

Use \`-- // VARIABLES // --\` and \`task.wait()\` in Studio.
See [Architecture](https://example.com/a--b) for details.

\`\`\`luau
-- inside code: — not prose -- here
local x = "crucial"
\`\`\`

| Rule | Status |
| :--- | :--- |
| Server authority | Active |
`;
  assert.deepEqual(auditProse(doc, "test.md"), []);
});

test("flags em dash, en dash, and double-hyphen dash in prose", () => {
  const hits = auditProse("Line one — break.\nLine two – break.\nLine three -- break.\n");
  assert.deepEqual(
    hits.map((h) => h.rule),
    ["no-em-dash", "no-en-dash", "no-double-hyphen"],
  );
});

test("flags emojis and decorative arrows in prose", () => {
  const hits = auditProse("Ship fast 🚀\nNext → step\n");
  assert.deepEqual(
    hits.map((h) => h.rule),
    ["no-emoji", "no-arrow-symbol"],
  );
});

test("flags stock AI phrases and meta-narration", () => {
  const hits = auditProse(
    "Let's dive into a pivotal tapestry.\nThe table below compares two engines.\n",
  );
  assert.ok(hits.some((h) => h.rule === "no-ai-phrases"));
  assert.ok(hits.some((h) => h.rule === "no-meta-narration"));
});

test("flags non-sentence-case headings while allowing proper nouns and acronyms", () => {
  const bad = auditProse("## Strategic Negotiations And Global Partnerships\n");
  assert.ok(bad.some((h) => h.rule === "sentence-case-heading"));

  const good = auditProse("## Roblox Studio MCP and Open Cloud\n");
  assert.deepEqual(good, []);
});

test("flags informal banned terms everywhere including code blocks", () => {
  const hits = auditProse("```\nbiji kopi\n```\nAturan Baku applies here.\n");
  assert.equal(hits.filter((h) => h.rule === "forbidden-term").length, 2);
});

test("fences of any length or tilde style hide their code, and later prose is still checked", () => {
  const nested = stripCodeAndMeta("before\n````md\n```lua\nlocal delve = 1\n```\n````\nafter");
  assert.doesNotMatch(nested, /delve/);
  assert.match(nested, /after/);
  assert.doesNotMatch(stripCodeAndMeta("a\n~~~\nhidden\n~~~\nb"), /hidden/);
});

test("a long run of brackets is stripped in linear time", () => {
  const start = performance.now();
  stripCodeAndMeta("[".repeat(100_000));
  assert.ok(performance.now() - start < 500);
});
