/**
 * Tests for Dual-Era MCP v2 features: anthropic/alwaysLoad tool pinning, SEP-2640
 * io.modelcontextprotocol/skills extension, SEP-1865 ui:// inspector App, and asset/UI tools.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { INSPECTOR_MIME_TYPE, INSPECTOR_UI_URI } from "../scripts/lib/mcp/inspector-app.mjs";
import { handle, runTool, TOOLS } from "../scripts/roblox-mcp.mjs";

test("tools/list marks only check_luau alwaysLoad and equips get_standards with aux_pane UI", () => {
  const tools = handle({ jsonrpc: "2.0", id: 1, method: "tools/list" }).result.tools;
  const checkLuau = tools.find((t) => t.name === "check_luau");
  assert.equal(checkLuau._meta["anthropic/alwaysLoad"], true);

  for (const deferred of tools.filter((t) => t.name !== "check_luau")) {
    assert.equal(deferred._meta?.["anthropic/alwaysLoad"], undefined);
  }

  const getStandards = tools.find((t) => t.name === "get_standards");
  assert.equal(getStandards._meta.ui.resourceUri, INSPECTOR_UI_URI);
  assert.deepEqual(
    getStandards._meta["com.google.antigravity/ui"].entrypoints.map((e) => e.type),
    ["aux_pane", "global"],
  );
});

test("get_standards handles empty arguments and returns content plus structuredContent", () => {
  const res = handle({
    jsonrpc: "2.0",
    id: 2,
    method: "tools/call",
    params: { name: "get_standards", arguments: {} },
  }).result;
  assert.equal(res.isError, false);
  assert.ok(res.content[0].text.includes("ROBLOX LUAU SKILL - INVARIANT CARD"));
  assert.ok(typeof res.structuredContent.card === "string");
  assert.ok(Array.isArray(res.structuredContent.packs));
  assert.ok(res.structuredContent.packs.some((p) => p.name === "core"));
});

test("SEP-2640 skills/list, skills/get, and skill:// resource reads work and block traversal", () => {
  const disc = handle({ jsonrpc: "2.0", id: 3, method: "server/discover" }).result;
  assert.ok(disc.capabilities.experimental["io.modelcontextprotocol/skills"]);

  const listed = handle({ jsonrpc: "2.0", id: 4, method: "skills/list", params: {} }).result;
  assert.ok(listed.skills.length >= 4);
  const eng = listed.skills.find((s) => s.name === "eng-luau");
  assert.ok(eng);
  assert.equal(eng.uri, "skill://roblox-optimum/engineering/eng-luau");
  assert.match(eng.digest, /^[0-9a-f]{64}$/);
  assert.ok(Array.isArray(eng.tags) && eng.tags.includes("engineering"));

  const fetched = handle({
    jsonrpc: "2.0",
    id: 5,
    method: "skills/get",
    params: { uri: "skill://roblox-optimum/engineering/eng-luau" },
  }).result;
  assert.equal(fetched.skill.name, "eng-luau");
  assert.ok(fetched.skill.content.includes("ROBLOX LUAU SKILL - INVARIANT CARD"));
  assert.ok(fetched.skill.references.some((u) => u.endsWith("references/currency/luau-runtime-task.md")));

  const readSkill = handle({
    jsonrpc: "2.0",
    id: 6,
    method: "resources/read",
    params: { uri: "skill://roblox-optimum/core/studio-ops" },
  }).result;
  assert.ok(readSkill.contents[0].text.includes("ROBLOX STUDIO OPS - INVARIANT CARD"));

  const traversal = handle({
    jsonrpc: "2.0",
    id: 7,
    method: "resources/read",
    params: { uri: "skill://roblox-optimum/core/studio-ops/../../../package.json" },
  });
  assert.equal(traversal.error.code, -32602);
});

test("SEP-1865 inspector UI resource returns self-contained MCP App HTML", () => {
  const res = handle({
    jsonrpc: "2.0",
    id: 8,
    method: "resources/read",
    params: { uri: INSPECTOR_UI_URI },
  }).result;
  const content = res.contents[0];
  assert.equal(content.mimeType, INSPECTOR_MIME_TYPE);
  assert.equal(content._meta.ui.prefersBorder, false);
  assert.ok(content.text.includes("ui/initialize"));
  assert.ok(content.text.includes("ui/notifications/initialized"));
  assert.ok(content.text.includes("ui/notifications/tool-input"));
  assert.ok(content.text.includes("--color-background-primary"));
  assert.ok(content.text.includes("--color-text-primary"));
  assert.ok(content.text.includes("ui/notifications/size-changed"));
  assert.ok(content.text.includes("hostCapabilities.serverTools"));
  assert.doesNotMatch(content.text, /<script[^>]+src=|<link[^>]+href=/i);
});

test("every field the spec tools advertise is one their validator reads", () => {
  for (const name of ["check_asset_spec", "check_ui_spec"]) {
    const fields = Object.keys(TOOLS.find((tool) => tool.name === name).inputSchema.properties);
    const { findings } = runTool(name, Object.fromEntries(fields.map((field) => [field, "probe"]))).structuredContent;
    assert.deepEqual(findings.filter((f) => ["unknown-field", "nothing-to-check"].includes(f.code)), [], name);
  }
});

test("check_asset_spec and check_ui_spec MCP tools return content and structuredContent", () => {
  const assetRes = handle({
    jsonrpc: "2.0",
    id: 9,
    method: "tools/call",
    params: {
      name: "check_asset_spec",
      arguments: { kind: "accessory", triangles: 5200, scaleUnit: "meter", textureSize: 2048 },
    },
  }).result;
  assert.equal(assetRes.isError, false);
  assert.equal(assetRes.structuredContent.clean, false);
  assert.ok(assetRes.structuredContent.count >= 3);
  assert.match(assetRes.content[0].text, /4000/);

  const uiRes = handle({
    jsonrpc: "2.0",
    id: 10,
    method: "tools/call",
    params: {
      name: "check_ui_spec",
      arguments: { platform: "mobile", textScaled: true, width: 32, height: 32, foreground: "#888888", background: "#999999" },
    },
  }).result;
  assert.equal(uiRes.isError, false);
  assert.equal(uiRes.structuredContent.clean, false);
  assert.ok(uiRes.structuredContent.count >= 3);
  assert.match(uiRes.content[0].text, /44px touch floor/);
});

test("all 6 role packs and 15 skills expose valid MCP entries and connected skill URIs", () => {
  const expectedPacks = ["art-3d-ugc", "core", "design-economy", "engineering", "growth-pm", "ui-2d"];
  const expectedSkills = [
    "art-2d",
    "art-world",
    "build-game",
    "data-analytics",
    "design-systems",
    "economy-monetization",
    "eng-debug",
    "eng-luau",
    "eng-review",
    "growth-publishing",
    "pm-production",
    "studio-ops",
    "ugc-3d",
    "ui-ux-design",
    "ui-ux-systems",
  ];

  const standards = handle({
    jsonrpc: "2.0",
    id: 11,
    method: "tools/call",
    params: { name: "get_standards", arguments: {} },
  }).result;
  assert.deepEqual(
    standards.structuredContent.packs.map((p) => p.name).sort(),
    expectedPacks,
  );

  const listed = handle({ jsonrpc: "2.0", id: 12, method: "skills/list", params: {} }).result;
  assert.deepEqual(
    listed.skills.map((s) => s.name).sort(),
    expectedSkills,
  );

  const uiFiltered = handle({ jsonrpc: "2.0", id: 13, method: "skills/list", params: { pack: "ui-2d" } }).result;
  assert.deepEqual(
    uiFiltered.skills.map((s) => s.name).sort(),
    ["art-2d", "ui-ux-design", "ui-ux-systems"],
  );

  const validUris = new Set(listed.skills.map((s) => s.uri));
  for (const skill of listed.skills) {
    const fetched = handle({
      jsonrpc: "2.0",
      id: 14,
      method: "skills/get",
      params: { uri: skill.uri },
    }).result;
    assert.equal(fetched.skill.name, skill.name);
    if (!["build-game", "eng-debug", "eng-review"].includes(skill.name)) {
      assert.ok(fetched.skill.references.length >= 1, `${skill.name} should ship at least one local reference`);
    }

    const refsInBody = [...fetched.skill.content.matchAll(/skill:\/\/roblox-optimum\/[a-z0-9-]+\/[a-z0-9-]+/g)].map(
      (m) => m[0],
    );
    assert.ok(refsInBody.length >= 2, `${skill.name} should connect to at least two neighbor skills`);
    for (const uri of refsInBody) {
      assert.ok(validUris.has(uri), `${skill.name} references unknown skill URI ${uri}`);
    }
  }

  const unknown = handle({
    jsonrpc: "2.0",
    id: 15,
    method: "skills/get",
    params: { uri: "skill://roblox-optimum/missing/nope" },
  });
  assert.equal(unknown.error.code, -32602);
});

test("skill resources serve listed references only, never evals or other files", async () => {
  const { readSkillResource } = await import("../scripts/lib/mcp/skills-extension.mjs");
  const base = "skill://roblox-optimum/core/studio-ops/";
  assert.ok(readSkillResource(undefined, `${base}references/open-cloud.md`));
  for (const rel of ["evals/trigger-queries.json", "references/../SKILL.md", "SKILL.md"]) {
    assert.equal(readSkillResource(undefined, base + rel), null, rel);
  }
});

test("the inspector declares its own CSP and only listens to its host frame", async () => {
  const { renderInspectorHtml } = await import("../scripts/lib/mcp/inspector-app.mjs");
  const html = renderInspectorHtml("0.0.0");
  assert.match(html, /Content-Security-Policy" content="default-src 'none'/);
  assert.match(html, /event\.source !== window\.parent/);
});
