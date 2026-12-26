/**
 * Contract tests for the OpenCode V2 adapter and zero-dependency ESM server plugin.
 */

import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, isAbsolute } from "node:path";
import test from "node:test";

import opencodeAdapter, {
  applyOpenCodeResult,
  transformAgentToOpenCode,
  openCodeAgentPermissions,
} from "../../scripts/lib/adapters/opencode.mjs";
import { ADAPTER_IDS, getAdapter } from "../../scripts/lib/adapters/registry.mjs";
import { COMPACT_POINTER, runHook, SKILL_GUIDE } from "../../scripts/lib/core/hooks-handler.mjs";
import { loadPacks } from "../../scripts/lib/core/pack-loader.mjs";
import { PACKAGE_ROOT } from "../../scripts/lib/core/project.mjs";
import defaultPlugin, { createOpenCodePlugin, registerContent } from "../../scripts/opencode-plugin.mjs";

function makeTempProject() {
  const dir = mkdtempSync(join(tmpdir(), "ro-opencode-test-"));
  writeFileSync(join(dir, "default.project.json"), JSON.stringify({ name: "TestGame" }));
  return dir;
}

function createMockCtx(directory) {
  const toolHooks = new Map();
  const permissionHooks = new Map();
  const sessionHooks = new Map();
  return {
    ctx: {
      location: { directory },
      tool: {
        hook: async (name, cb) => {
          toolHooks.set(name, cb);
        },
      },
      permission: {
        hook: async (name, cb) => {
          permissionHooks.set(name, cb);
        },
      },
      session: {
        hook: async (name, cb) => {
          sessionHooks.set(name, cb);
        },
      },
    },
    toolHooks,
    permissionHooks,
    sessionHooks,
  };
}

test("opencode adapter is auto-discovered and emits valid V2 dist/opencode artifacts", () => {
  assert.ok(ADAPTER_IDS.includes("opencode"));
  assert.equal(getAdapter("opencode"), opencodeAdapter);
  assert.deepEqual(opencodeAdapter.facets, {
    manifest: true,
    hook: true,
    subagent: true,
    mcp: true,
  });

  const artifacts = opencodeAdapter.compile(loadPacks(PACKAGE_ROOT), PACKAGE_ROOT);
  const byPath = new Map(artifacts.map((a) => [a.path.split("\\").join("/"), a.content]));

  const configRaw = byPath.get("dist/opencode/opencode.json");
  assert.ok(configRaw, "dist/opencode/opencode.json missing");
  const config = JSON.parse(configRaw);
  assert.equal(config.$schema, "https://opencode.ai/config.json");
  assert.deepEqual(config.plugins, ["roblox-optimum"]);
  assert.equal(config.mcp.servers.ro.type, "local");
  assert.equal(config.mcp.servers.ro.codemode, false);
  assert.deepEqual(config.mcp.servers.ro.command, [
    "npx",
    "-y",
    "-p",
    "roblox-optimum",
    "roblox-mcp",
  ]);
  assert.equal(/roblox-optimum@(?:latest|\d+\.\d+\.\d+)/.test(configRaw), false);

  for (const [name, expectedSteps] of [
    ["scout", 15],
    ["auditor", 30],
  ]) {
    const md = byPath.get(`dist/opencode/agents/${name}.md`);
    assert.ok(md, `dist/opencode/agents/${name}.md missing`);
    assert.ok(md.includes(`name: ${name}\n`));
    assert.ok(md.includes("mode: subagent\n"));
    assert.ok(md.includes(`steps: ${expectedSteps}\n`));
    assert.ok(md.includes("permissions:\n"));
    assert.ok(md.includes('permissions:\n  - action: "*"\n    resource: "*"\n    effect: deny\n'), "blanket deny must be the first rule");
    assert.equal(/action: "(?:edit|shell|\*_open_cloud_invoke)"\n[^\n]*\n    effect: allow/.test(md), false);
    assert.equal(/^tools:/m.test(md), false);
    assert.equal(/^permission:/m.test(md), false);
    assert.equal(/^maxSteps:/m.test(md), false);
    assert.equal(md.includes("CLAUDE_PLUGIN_ROOT"), false);
  }

  const transformed = transformAgentToOpenCode(
    "---\nname: scout\ndescription: Finds Luau\neffort: low\nmaxTurns: 15\n---\nUse ${CLAUDE_PLUGIN_ROOT}/skills/x roblox-optimum:code-review\n",
  );
  assert.ok(transformed.includes("eng-review"));
  assert.equal(transformed.includes("CLAUDE_PLUGIN_ROOT"), false);
});

test("applyOpenCodeResult handles every V2 Tool.Result shape without inventing title", () => {
  const report = "roblox-optimum: warning";

  const strRes = applyOpenCodeResult({ content: "ok", metadata: { a: 1 } }, report, 1);
  assert.equal(strRes.content, `ok\n\n${report}`);
  assert.deepEqual(strRes.metadata, { a: 1, robloxOptimumFindings: 1 });
  assert.equal("title" in strRes, false);

  const arrRes = applyOpenCodeResult({ content: [{ type: "text", text: "ok" }] }, report, 2);
  assert.deepEqual(arrRes.content, [
    { type: "text", text: "ok" },
    { type: "text", text: report },
  ]);
  assert.equal(arrRes.metadata.robloxOptimumFindings, 2);
  assert.equal("title" in arrRes, false);

  const outRes = applyOpenCodeResult({ output: "wrote file" }, report, 1);
  assert.equal(outRes.output, `wrote file\n\n${report}`);
  assert.equal("title" in outRes, false);

  const emptyRes = applyOpenCodeResult(undefined, report, 3);
  assert.equal(emptyRes.content, report);
  assert.equal(emptyRes.metadata.robloxOptimumFindings, 3);
  assert.equal("title" in emptyRes, false);
});

test("handleHook supports disabled, session, compact, open-cloud, error, and post-tool-use", async () => {
  const dir = makeTempProject();
  const luauFile = join(dir, "Test.luau");
  writeFileSync(luauFile, "wait(1)\n");
  try {
    const prev = process.env.ROBLOX_OPTIMUM;
    process.env.ROBLOX_OPTIMUM = "off";
    const disabled = await runHook({
      mode: "post-tool-use",
      adapter: opencodeAdapter,
      stdinText: JSON.stringify({ cwd: dir, tool_name: "write", tool_input: { filePath: luauFile } }),
    });
    assert.equal(disabled.exitCode, 0);
    assert.equal(disabled.stdout, "");
    if (prev === undefined) delete process.env.ROBLOX_OPTIMUM;
    else process.env.ROBLOX_OPTIMUM = prev;

    const session = await runHook({
      mode: "session",
      adapter: opencodeAdapter,
      stdinText: JSON.stringify({ cwd: dir }),
    });
    assert.equal(session.stdout, "");

    const compact = await runHook({
      mode: "compact",
      adapter: opencodeAdapter,
      stdinText: JSON.stringify({ cwd: dir }),
    });
    assert.deepEqual(JSON.parse(compact.stdout), { action: "system", text: COMPACT_POINTER });

    const tierR = await runHook({
      mode: "open-cloud",
      adapter: opencodeAdapter,
      stdinText: JSON.stringify({
        cwd: dir,
        tool_name: "ro_open_cloud_invoke",
        input: { method: "GET", endpoint: "/cloud/v2/universes/1" },
      }),
    });
    assert.equal(JSON.parse(tierR.stdout).action, "allow");

    const tierW = await runHook({
      mode: "open-cloud",
      adapter: opencodeAdapter,
      stdinText: JSON.stringify({
        cwd: dir,
        tool_name: "ro_open_cloud_invoke",
        input: { method: "PATCH", endpoint: "/cloud/v2/universes/1/data-stores/S/entries/k" },
      }),
    });
    assert.equal(JSON.parse(tierW.stdout).action, "ask");

    const tierX = await runHook({
      mode: "open-cloud",
      adapter: opencodeAdapter,
      stdinText: JSON.stringify({
        cwd: dir,
        tool_name: "ro_open_cloud_invoke",
        input: { method: "POST", endpoint: "/cloud/v2/universes/1:publishMessage" },
      }),
    });
    assert.equal(JSON.parse(tierX.stdout).action, "deny");

    const errReply = opencodeAdapter.handleHook("open-cloud-error", {}, { reason: "boom" });
    assert.deepEqual(JSON.parse(errReply.stdout), { action: "deny", reason: "boom" });

    const diskPost = await runHook({
      mode: "post-tool-use",
      adapter: opencodeAdapter,
      stdinText: JSON.stringify({ cwd: dir, tool_name: "edit", tool_input: { filePath: luauFile } }),
    });
    const diskJson = JSON.parse(diskPost.stdout);
    assert.equal(diskJson.action, "append");
    assert.ok(diskJson.text.includes("wait"));

    const patchPost = await runHook({
      mode: "post-tool-use",
      adapter: opencodeAdapter,
      stdinText: JSON.stringify({
        cwd: dir,
        tool_name: "patch",
        tool_input: { patchText: "*** Begin Patch\n*** Update File: Test.luau\n*** End Patch" },
      }),
    });
    assert.equal(JSON.parse(patchPost.stdout).action, "append");

    const studioPost = await runHook({
      mode: "post-tool-use",
      adapter: opencodeAdapter,
      stdinText: JSON.stringify({
        cwd: dir,
        tool_name: "Roblox_Studio_multi_edit",
        tool_input: { path: "ServerScriptService/Test.luau", edits: [{ old_string: "", new_string: "wait(1)\n" }] },
      }),
    });
    assert.equal(JSON.parse(studioPost.stdout).action, "append");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("opencode-plugin default export satisfies V2 schema and enforces hooks in-process", async () => {
  assert.equal(defaultPlugin.id, "roblox-optimum");
  assert.equal(typeof defaultPlugin.setup, "function");

  const dir = makeTempProject();
  const luauFile = join(dir, "Script.luau");
  writeFileSync(luauFile, "wait(1)\n");
  try {
    const { ctx, toolHooks, permissionHooks, sessionHooks } = createMockCtx(dir);
    await createOpenCodePlugin().setup(ctx);

    const before = toolHooks.get("execute.before");
    const after = toolHooks.get("execute.after");
    const evaluate = permissionHooks.get("evaluate");
    const compaction = sessionHooks.get("compaction");
    const context = sessionHooks.get("context");
    assert.ok(before && after && evaluate && compaction && context);

    const mainCall = { agent: "build", system: [{ type: "text", text: "base" }] };
    context(mainCall);
    assert.equal(mainCall.system.length, 2);
    assert.equal(mainCall.system[1].text, SKILL_GUIDE);
    const scoutCall = { agent: "scout", system: [] };
    context(scoutCall);
    assert.deepEqual(scoutCall.system, []);

    assert.doesNotThrow(() =>
      before({ tool: "ro_open_cloud_invoke", input: { method: "GET", endpoint: "/cloud/v2/universes/1" } }),
    );
    assert.doesNotThrow(() =>
      before({
        tool: "ro_open_cloud_invoke",
        input: { method: "PATCH", endpoint: "/cloud/v2/universes/1/data-stores/S/entries/k" },
      }),
    );
    assert.throws(() =>
      before({
        tool: "ro_open_cloud_invoke",
        input: { method: "POST", endpoint: "/cloud/v2/universes/1:publishMessage" },
      }),
    );
    assert.throws(() =>
      before({
        tool: "ro_open_cloud_invoke",
        input: { method: "POST", endpoint: "/cloud/v2/universes/1/memory-store:flush" },
      }),
    );
    assert.throws(() => before({ tool: "ro_open_cloud_invoke", input: null }));

    const permW = {
      action: "ro_open_cloud_invoke",
      effect: "allow",
      metadata: { method: "PATCH", endpoint: "/cloud/v2/universes/1/data-stores/S/entries/k" },
    };
    evaluate(permW);
    assert.equal(permW.effect, "ask");
    assert.ok(permW.message);

    const permDeny = {
      action: "ro_open_cloud_invoke",
      effect: "allow",
      metadata: { method: "POST", endpoint: "/cloud/v2/universes/1/memory-store:flush" },
    };
    evaluate(permDeny);
    assert.equal(permDeny.effect, "deny");

    const permOther = { action: "read", effect: "allow", metadata: { method: "DELETE" } };
    evaluate(permOther);
    assert.equal(permOther.effect, "allow");

    const editEvent = {
      tool: "edit",
      status: "completed",
      input: { filePath: luauFile },
      result: { content: "edited" },
    };
    after(editEvent);
    assert.ok(editEvent.result.content.includes("wait"));
    assert.equal(editEvent.result.metadata.robloxOptimumFindings, 1);

    const patchEvent = {
      tool: "patch",
      status: "completed",
      input: { patchText: "*** Update File: Script.luau\n" },
      result: { output: "patched" },
    };
    after(patchEvent);
    assert.ok(patchEvent.result.output.includes("wait"));

    const studioEvent = {
      tool: "Roblox_Studio_multi_edit",
      status: "completed",
      input: { path: "ServerScriptService/Main.luau", edits: [{ old_string: "", new_string: "wait(1)\n" }] },
      result: { content: [{ type: "text", text: "updated" }] },
    };
    after(studioEvent);
    assert.equal(studioEvent.result.content.length, 2);

    const errEvent = {
      tool: "edit",
      status: "error",
      input: { filePath: luauFile },
      result: { content: "failed" },
    };
    after(errEvent);
    assert.equal(errEvent.result.content, "failed");

    const nonWriteEvent = {
      tool: "read",
      status: "completed",
      input: { filePath: luauFile },
      result: { content: "wait(1)" },
    };
    after(nonWriteEvent);
    assert.equal(nonWriteEvent.result.content, "wait(1)");

    writeFileSync(join(dir, ".roblox-optimum.json"), JSON.stringify({ lintMode: "off" }));
    const offLintEvent = {
      tool: "edit",
      status: "completed",
      input: { filePath: luauFile },
      result: { content: "clean" },
    };
    after(offLintEvent);
    assert.equal(offLintEvent.result.content, "clean");
    rmSync(join(dir, ".roblox-optimum.json"));

    const compactEvent = { system: [] };
    compaction(compactEvent);
    assert.deepEqual(compactEvent.system, [{ type: "text", text: COMPACT_POINTER }]);
    compaction(compactEvent);
    assert.equal(compactEvent.system.length, 1);

    const nonRobloxDir = mkdtempSync(join(tmpdir(), "ro-opencode-nonrbx-"));
    try {
      const nonRbx = createMockCtx(nonRobloxDir);
      await createOpenCodePlugin().setup(nonRbx.ctx);
      const nonRbxCompact = { system: [] };
      nonRbx.sessionHooks.get("compaction")(nonRbxCompact);
      assert.equal(nonRbxCompact.system.length, 0);
    } finally {
      rmSync(nonRobloxDir, { recursive: true, force: true });
    }

    const prev = process.env.ROBLOX_OPTIMUM;
    process.env.ROBLOX_OPTIMUM = "off";
    try {
      const offMock = createMockCtx(dir);
      await createOpenCodePlugin().setup(offMock.ctx);
      assert.equal(offMock.toolHooks.size, 0);
      assert.equal(offMock.permissionHooks.size, 0);
      assert.equal(offMock.sessionHooks.size, 0);
    } finally {
      if (prev === undefined) delete process.env.ROBLOX_OPTIMUM;
      else process.env.ROBLOX_OPTIMUM = prev;
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

const lastMatch = (rules, action, resource) => {
  const glob = (value, pattern) => new RegExp(`^${pattern.split("*").map((p) => p.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*")}$`).test(value);
  return rules.findLast((r) => glob(action, r.action) && glob(resource, r.resource))?.effect;
};

test("agent rulesets stay read-only under OpenCode's last-match rule", () => {
  const rules = openCodeAgentPermissions({ skills: '["eng-review"]', mcpTools: '["check_luau"]' });
  assert.equal(lastMatch(rules, "read", "src/a.luau"), "allow");
  assert.equal(lastMatch(rules, "read", ".env"), "ask");
  assert.equal(lastMatch(rules, "read", "x.env.example"), "allow");
  assert.equal(lastMatch(rules, "edit", "src/a.luau"), "deny");
  assert.equal(lastMatch(rules, "shell", "rm -rf ."), "deny");
  assert.equal(lastMatch(rules, "ro_check_luau", "*"), "allow");
  assert.equal(lastMatch(rules, "ro_open_cloud_invoke", "*"), "deny");
  assert.equal(lastMatch(rules, "skill", "eng-review"), "allow");
  assert.equal(lastMatch(rules, "skill", "eng-luau"), "deny");
  assert.equal(lastMatch(openCodeAgentPermissions({ skills: "not json" }), "skill", "eng-review"), "deny");
});

const editor = (seed = []) => {
  const items = new Map(seed.map((item) => [item.id, item]));
  return {
    items,
    get: (id) => items.get(id),
    add: (item) => items.set(item.id, item),
    update: (id, fn) => {
      const item = items.get(id) ?? { id };
      fn(item);
      items.set(id, item);
    },
  };
};

test("the plugin registers every bundled skill and agent without replacing the user's", async () => {
  const skills = editor([{ id: "eng-luau", content: "mine" }]);
  const agents = editor();
  const ctx = {
    skill: { transform: async (fn) => fn(skills) },
    agent: { transform: async (fn) => fn(agents) },
  };
  const catalog = loadPacks(PACKAGE_ROOT);
  assert.deepEqual(await registerContent(ctx, catalog), []);
  assert.equal(skills.items.size, catalog.skills.length);
  assert.equal(skills.get("eng-luau").content, "mine");
  for (const skill of catalog.skills.filter((s) => s.name !== "eng-luau")) {
    const added = skills.get(skill.name);
    assert.ok(isAbsolute(added.path) && added.path.endsWith("SKILL.md"));
    assert.equal(added.content, skill.body);
  }
  const auditor = agents.get("auditor");
  assert.equal(auditor.mode, "subagent");
  assert.equal(auditor.steps, 30);
  assert.equal(auditor.system.includes("CLAUDE_PLUGIN_ROOT"), false);
  assert.ok(auditor.system.includes(`${PACKAGE_ROOT.split("\\").join("/")}/skills/eng-luau/references/false-positives.md`));
  assert.equal(lastMatch(auditor.permissions, "edit", "a.luau"), "deny");
  assert.ok(agents.get("scout"));
});

test("one broken entry does not stop the other registrations", async () => {
  const skills = editor();
  const ctx = { skill: { transform: async (fn) => fn(skills) }, agent: { transform: async (fn) => fn(editor()) } };
  const catalog = loadPacks(PACKAGE_ROOT);
  const broken = { ...catalog, skills: [{ name: "bad", get file() { throw new Error("boom"); } }, ...catalog.skills] };
  const failed = await registerContent(ctx, broken);
  assert.equal(failed.length, 1);
  assert.equal(skills.items.size, catalog.skills.length);
  assert.deepEqual(await registerContent({}, catalog), []);
});
