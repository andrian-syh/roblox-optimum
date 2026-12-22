/**
 * Contract tests for OpenAI Codex (CLI, Desktop App, IDE Extensions, and Cloud), covering
 * manifests, marketplace, TOML subagents, hooks wire schema, Open Cloud strict policy, and MCP.
 */

import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import codexAdapter from "../../scripts/lib/adapters/codex.mjs";
import { runHook } from "../../scripts/lib/core/hooks-handler.mjs";
import { loadPacks } from "../../scripts/lib/core/pack-loader.mjs";
import { PACKAGE_ROOT } from "../../scripts/lib/core/project.mjs";
import { TOOLS } from "../../scripts/roblox-mcp.mjs";

function readRepoJson(relPath) {
  return JSON.parse(readFileSync(join(PACKAGE_ROOT, relPath), "utf8"));
}

test("Codex manifests, marketplace, hooks, dist bundle, and skill budgets match contract", () => {
  const root = readRepoJson("plugin.json");
  const openai = root.extensions?.["com.openai"];
  assert.ok(openai, "plugin.json must define extensions['com.openai']");
  assert.equal(openai.hooks, "./hooks/codex-hooks.json");
  assert.equal(openai.onboardingSkill, "./skills/studio-ops/SKILL.md");
  assert.equal(openai.requires_local_executor, true);
  assert.ok(openai.interface.displayName.length <= 30);
  assert.ok(openai.interface.shortDescription.length <= 30);
  assert.equal(openai.interface.defaultPrompt.length, 3);
  assert.ok(openai.interface.defaultPrompt.every((p) => p.length <= 128 && !p.includes("@")));
  assert.ok(existsSync(join(PACKAGE_ROOT, openai.interface.logo.slice(2))));

  const market = readRepoJson(join(".agents", "plugins", "marketplace.json"));
  assert.equal(market.name, "roblox-optimum");
  assert.equal(market.plugins[0].source.source, "local");
  assert.equal(market.plugins[0].source.path, "./");
  assert.equal(market.plugins[0].policy.installation, "AVAILABLE");
  assert.equal(market.plugins[0].policy.authentication, "ON_INSTALL");

  const hooks = readRepoJson(join("hooks", "codex-hooks.json")).hooks;
  assert.equal("UserPromptSubmit" in hooks, false);
  for (const eventName of ["SessionStart", "PreToolUse", "PostToolUse"]) {
    assert.ok(Array.isArray(hooks[eventName]) && hooks[eventName].length > 0);
    for (const group of hooks[eventName]) {
      for (const h of group.hooks) {
        assert.equal(h.type, "command");
        assert.equal("args" in h, false);
        assert.ok(h.command.includes("${PLUGIN_ROOT}") && h.command.includes("--hook codex"));
        assert.ok(h.commandWindows.includes("%PLUGIN_ROOT%") && h.commandWindows.includes("--hook codex"));
      }
    }
  }

  const catalog = loadPacks(PACKAGE_ROOT);
  const compiled = new Map(
    codexAdapter.compile(catalog, PACKAGE_ROOT).map((a) => [a.path.replace(/\\/g, "/"), a.content]),
  );
  const compat = JSON.parse(compiled.get("dist/codex/.codex-plugin/plugin.json"));
  assert.equal(compat.skills, "./skills/");
  assert.equal(compat.hooks, "./hooks/codex-hooks.json");
  assert.equal(compat.mcpServers, "./.mcp.json");
  const compatMcp = JSON.parse(compiled.get("dist/codex/.mcp.json"));
  assert.equal(compatMcp.mcpServers["roblox-optimum"].cwd, ".");
  assert.deepEqual(compatMcp.mcpServers["roblox-optimum"].args, ["scripts/roblox-mcp.mjs"]);

  for (const [agentName, effort] of [["scout", "low"], ["auditor", "high"]]) {
    const toml = compiled.get(`dist/codex/agents/${agentName}.toml`);
    assert.ok(toml, `missing dist/codex/agents/${agentName}.toml`);
    assert.ok(toml.includes(`name = "${agentName}"`));
    assert.ok(toml.includes(`model_reasoning_effort = "${effort}"`));
    assert.ok(toml.includes("[features]\nshell_tool = false\nrequest_permissions_tool = false"));
    assert.equal(toml.includes("CLAUDE_PLUGIN_ROOT"), false);
  }

  let catalogChars = 0;
  for (const skill of catalog.skills) {
    const nsName = `roblox-optimum:${skill.name}`;
    assert.ok(nsName.length <= 64, `${nsName} exceeds 64 chars`);
    catalogChars += nsName.length + skill.description.length;
  }
  assert.ok(catalogChars < 8000, `Codex skill catalog (${catalogChars}) must stay under 8000 chars`);
});

test("Codex hooks handle SessionStart, compact, apply_patch, Studio MCP, and config switches", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ro-codex-hook-"));
  const plainDir = mkdtempSync(join(tmpdir(), "ro-codex-plain-"));
  const prevOff = process.env.ROBLOX_OPTIMUM;

  try {
    writeFileSync(join(dir, "default.project.json"), "{}");
    const badFile = join(dir, "Shop.server.luau");
    const cleanFile = join(dir, "Clean.server.luau");
    writeFileSync(badFile, "wait(1)\n");
    writeFileSync(cleanFile, "task.wait(1)\n");

    const session = await runHook({
      mode: "session",
      adapter: codexAdapter,
      stdinText: JSON.stringify({ hook_event_name: "SessionStart", source: "startup", cwd: dir }),
    });
    assert.equal(session.exitCode, 0);
    assert.equal(session.stdout, "");

    const compactNonRbx = await runHook({
      mode: "compact",
      adapter: codexAdapter,
      stdinText: JSON.stringify({ hook_event_name: "SessionStart", source: "compact", cwd: plainDir }),
    });
    assert.equal(compactNonRbx.stdout, "");

    const compactRbx = await runHook({
      mode: "compact",
      adapter: codexAdapter,
      stdinText: JSON.stringify({ hook_event_name: "SessionStart", source: "compact", cwd: dir }),
    });
    const compactJson = JSON.parse(compactRbx.stdout);
    assert.equal(compactJson.hookSpecificOutput.hookEventName, "SessionStart");
    assert.ok(compactJson.hookSpecificOutput.additionalContext.includes("check_luau"));

    const patchCmd = await runHook({
      mode: "post-tool-use",
      adapter: codexAdapter,
      stdinText: JSON.stringify({
        hook_event_name: "PostToolUse",
        tool_name: "apply_patch",
        cwd: dir,
        tool_input: { command: "*** Begin Patch\n*** Update File: Shop.server.luau\n*** End Patch" },
      }),
    });
    assert.equal(patchCmd.exitCode, 0);
    const patchOut = JSON.parse(patchCmd.stdout);
    assert.equal("reason" in patchOut, false);
    assert.equal(patchOut.hookSpecificOutput.hookEventName, "PostToolUse");
    assert.ok(patchOut.hookSpecificOutput.additionalContext.includes("wait()"));

    const patchField = await runHook({
      mode: "post-tool-use",
      adapter: codexAdapter,
      stdinText: JSON.stringify({
        hook_event_name: "PostToolUse",
        tool_name: "apply_patch",
        cwd: dir,
        tool_input: { patch: "*** Begin Patch\n*** Update File: Shop.server.luau\n*** End Patch" },
      }),
    });
    assert.ok(JSON.parse(patchField.stdout).hookSpecificOutput.additionalContext.includes("wait()"));

    const patchClean = await runHook({
      mode: "post-tool-use",
      adapter: codexAdapter,
      stdinText: JSON.stringify({
        hook_event_name: "PostToolUse",
        tool_name: "apply_patch",
        cwd: dir,
        tool_input: { command: "*** Begin Patch\n*** Update File: Clean.server.luau\n*** End Patch" },
      }),
    });
    assert.equal(patchClean.stdout, "");

    const multiEdit = await runHook({
      mode: "post-tool-use",
      adapter: codexAdapter,
      stdinText: JSON.stringify({
        hook_event_name: "PostToolUse",
        tool_name: "mcp__roblox-studio__multi_edit",
        cwd: dir,
        tool_input: { path: "ServerScriptService/Test.server.luau", edits: [{ old_string: "", new_string: "-- // FUNCTIONS // --\nlocal function f() end\n-- // VARIABLES // --\nlocal x = 1" }] },
      }),
    });
    assert.ok(JSON.parse(multiEdit.stdout).hookSpecificOutput.additionalContext.includes("Section order"));

    const execLuau = await runHook({
      mode: "post-tool-use",
      adapter: codexAdapter,
      stdinText: JSON.stringify({
        hook_event_name: "PostToolUse",
        tool_name: "mcp__roblox-studio__execute_luau",
        cwd: dir,
        tool_input: { code: "-- // FUNCTIONS // --\nlocal function f() end\n-- // VARIABLES // --\nlocal x = 1" },
      }),
    });
    assert.equal(execLuau.stdout, "");

    writeFileSync(join(dir, ".roblox-optimum.json"), JSON.stringify({ lintMode: "off" }));
    const paused = await runHook({
      mode: "post-tool-use",
      adapter: codexAdapter,
      stdinText: JSON.stringify({
        hook_event_name: "PostToolUse",
        tool_name: "apply_patch",
        cwd: dir,
        tool_input: { command: "*** Update File: Shop.server.luau" },
      }),
    });
    assert.equal(paused.stdout, "");

    const cloudStillActive = await runHook({
      mode: "open-cloud",
      adapter: codexAdapter,
      stdinText: JSON.stringify({
        hook_event_name: "PreToolUse",
        tool_name: "mcp__roblox-studio__open_cloud_invoke",
        cwd: dir,
        tool_input: { method: "POST", endpoint: "/cloud/v2/universes/1/memory-store:flush" },
      }),
    });
    assert.equal(JSON.parse(cloudStillActive.stdout).hookSpecificOutput.permissionDecision, "deny");

    process.env.ROBLOX_OPTIMUM = "off";
    const disabled = await runHook({
      mode: "open-cloud",
      adapter: codexAdapter,
      stdinText: JSON.stringify({
        hook_event_name: "PreToolUse",
        tool_name: "mcp__roblox-studio__open_cloud_invoke",
        cwd: dir,
        tool_input: { method: "POST", endpoint: "/cloud/v2/universes/1/memory-store:flush" },
      }),
    });
    assert.equal(disabled.exitCode, 0);
    assert.equal(disabled.stdout, "");
  } finally {
    if (prevOff === undefined) delete process.env.ROBLOX_OPTIMUM;
    else process.env.ROBLOX_OPTIMUM = prevOff;
    rmSync(dir, { recursive: true, force: true });
    rmSync(plainDir, { recursive: true, force: true });
  }
});

test("Codex Open Cloud PreToolUse enforces strict policy and never emits ask", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ro-codex-oc-"));
  try {
    writeFileSync(join(dir, "default.project.json"), "{}");

    const readCall = await runHook({
      mode: "open-cloud",
      adapter: codexAdapter,
      stdinText: JSON.stringify({
        hook_event_name: "PreToolUse",
        tool_name: "mcp__roblox-studio__open_cloud_invoke",
        cwd: dir,
        tool_input: { method: "GET", endpoint: "/cloud/v2/universes/1/data-stores" },
      }),
    });
    assert.equal(readCall.stdout, "");

    const writeCall = await runHook({
      mode: "open-cloud",
      adapter: codexAdapter,
      stdinText: JSON.stringify({
        hook_event_name: "PreToolUse",
        tool_name: "mcp__roblox-studio__open_cloud_invoke",
        cwd: dir,
        tool_input: { method: "PATCH", endpoint: "/cloud/v2/universes/1/data-stores/Store/entries/Key" },
      }),
    });
    const writeJson = JSON.parse(writeCall.stdout);
    assert.equal(writeJson.hookSpecificOutput.permissionDecision, undefined);
    assert.ok(writeJson.systemMessage.length > 0);
    assert.ok(writeJson.hookSpecificOutput.additionalContext.length > 0);

    const irrevCall = await runHook({
      mode: "open-cloud",
      adapter: codexAdapter,
      stdinText: JSON.stringify({
        hook_event_name: "PreToolUse",
        tool_name: "mcp__roblox-studio__open_cloud_invoke",
        cwd: dir,
        tool_input: { method: "POST", endpoint: "/cloud/v2/universes/1:restartServers" },
      }),
    });
    const irrevJson = JSON.parse(irrevCall.stdout);
    assert.equal(irrevJson.hookSpecificOutput.permissionDecision, "deny");
    assert.ok(irrevJson.hookSpecificOutput.permissionDecisionReason.length > 0);

    const denyCall = await runHook({
      mode: "open-cloud",
      adapter: codexAdapter,
      stdinText: JSON.stringify({
        hook_event_name: "PreToolUse",
        tool_name: "mcp__roblox-studio__open_cloud_invoke",
        cwd: dir,
        tool_input: { method: "POST", endpoint: "/cloud/v2/universes/1/memory-store:flush" },
      }),
    });
    const denyJson = JSON.parse(denyCall.stdout);
    assert.equal(denyJson.hookSpecificOutput.permissionDecision, "deny");
    assert.ok(denyJson.hookSpecificOutput.permissionDecisionReason.length > 0);

    const errReply = codexAdapter.handleHook("open-cloud-error", {}, { reason: "internal failure" });
    const errJson = JSON.parse(errReply.stdout);
    assert.equal(errJson.hookSpecificOutput.permissionDecision, "deny");
    assert.equal(errJson.hookSpecificOutput.permissionDecisionReason, "internal failure");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("MCP tools expose OpenAI outputTemplate and required annotations for Codex", () => {
  const standards = TOOLS.find((t) => t.name === "get_standards");
  assert.equal(standards?._meta?.["openai/outputTemplate"], "ui://roblox-optimum/inspector.html");
  for (const tool of TOOLS) {
    assert.equal(typeof tool.annotations?.readOnlyHint, "boolean");
    assert.equal(typeof tool.annotations?.destructiveHint, "boolean");
    assert.equal(typeof tool.annotations?.openWorldHint, "boolean");
  }
});
