/**
 * Contract tests for OpenAI Codex (CLI, Desktop App, IDE Extensions, and Cloud), covering
 * manifests, marketplace, TOML subagents, hooks wire schema, Open Cloud strict policy, and MCP.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import codexAdapter from "../../scripts/lib/adapters/codex.mjs";
import { runHook, SKILL_GUIDE } from "../../scripts/lib/core/hooks-handler.mjs";
import { loadPacks } from "../../scripts/lib/core/pack-loader.mjs";
import { CLI_SCRIPT, PACKAGE_ROOT } from "../../scripts/lib/core/project.mjs";
import { answer, runTool, TOOLS } from "../../scripts/roblox-mcp.mjs";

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
        assert.equal("commandWindows" in h, false);
      }
    }
  }

  assert.ok(hooks.SessionStart[0].matcher.split("|").includes("fork"));
  assert.ok(hooks.PreToolUse.every((group) => group.hooks.every((hook) => hook.onFailure === "block")));

  const catalog = loadPacks(PACKAGE_ROOT);
  const compiled = new Map(
    codexAdapter.compile(catalog, PACKAGE_ROOT).map((a) => [a.path.replace(/\\/g, "/"), a.content]),
  );
  for (const [agentName, effort] of [["scout", "low"], ["auditor", "high"]]) {
    const toml = compiled.get(`.codex/agents/${agentName}.toml`);
    assert.ok(toml, `missing .codex/agents/${agentName}.toml`);
    assert.ok(toml.includes(`name = "${agentName}"`));
    assert.ok(toml.includes(`model_reasoning_effort = "${effort}"`));
    assert.equal(toml.includes("shell_tool"), false, "a role without the shell cannot read files");
    assert.ok(toml.includes("[features]\nrequest_permissions_tool = false"));
    assert.ok(toml.includes("Never call `apply_patch`"));
    assert.equal(toml.includes("You have no write tools"), false);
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

test("Codex starts the plugin hooks and the MCP server from the plugin folder", () => {
  const fill = (text) => text.replaceAll("${PLUGIN_ROOT}", PACKAGE_ROOT);
  const shells = process.platform === "win32" ? ["powershell.exe", "cmd.exe"] : ["/bin/sh"];
  const hooks = readRepoJson(join("hooks", "codex-hooks.json")).hooks;
  const irreversible = JSON.stringify({
    hook_event_name: "PreToolUse",
    tool_name: "mcp__roblox-studio__open_cloud_invoke",
    cwd: tmpdir(),
    tool_input: { method: "POST", endpoint: "/cloud/v2/universes/1:restartServers" },
  });
  const hook = hooks.PreToolUse[0].hooks[0];
  const command = fill((process.platform === "win32" && hook.commandWindows) || hook.command);
  for (const shell of shells) {
    const run = spawnSync(command, { shell, cwd: tmpdir(), input: irreversible, encoding: "utf8" });
    assert.equal(run.status, 0, `${shell}: ${run.stderr}`);
    assert.equal(JSON.parse(run.stdout).hookSpecificOutput.permissionDecision, "deny", shell);
  }

  const server = readRepoJson("mcp.json").mcpServers["roblox-optimum"];
  const start = spawnSync(server.command, server.args.map(fill), {
    cwd: PACKAGE_ROOT,
    input: `${JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } },
    })}\n`,
    encoding: "utf8",
    timeout: 20_000,
  });
  assert.equal(start.error, undefined);
  assert.equal(JSON.parse(start.stdout.split("\n")[0]).result.serverInfo.name, "roblox-optimum");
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
    assert.equal(JSON.parse(session.stdout).hookSpecificOutput.additionalContext, SKILL_GUIDE);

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
    assert.ok(compactJson.hookSpecificOutput.additionalContext.includes(`node "${CLI_SCRIPT}" --check`), "npx needs a network the sandbox blocks");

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

    for (const tool_input of [null, {}, "junk", { method: "POST", path: "/cloud/v2/universes/1:restartServers" }]) {
      const unreadable = await runHook({
        mode: "open-cloud",
        adapter: codexAdapter,
        stdinText: JSON.stringify({ hook_event_name: "PreToolUse", tool_name: "mcp__roblox-studio__open_cloud_invoke", cwd: dir, tool_input }),
      });
      assert.equal(JSON.parse(unreadable.stdout).hookSpecificOutput.permissionDecision, "deny", JSON.stringify(tool_input));
    }

    const errReply = codexAdapter.handleHook("open-cloud-error", {}, { reason: "internal failure" });
    const errJson = JSON.parse(errReply.stdout);
    assert.equal(errJson.hookSpecificOutput.permissionDecision, "deny");
    assert.equal(errJson.hookSpecificOutput.permissionDecisionReason, "internal failure");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("Codex started in a subfolder uses the settings of the project it belongs to", async () => {
  const workspace = mkdtempSync(join(tmpdir(), "ro-codex-sub-"));
  const project = join(workspace, "game");
  const deep = join(project, "src", "deep");
  const patch = (cwd, file) =>
    runHook({
      mode: "post-tool-use",
      adapter: codexAdapter,
      stdinText: JSON.stringify({
        hook_event_name: "PostToolUse",
        tool_name: "apply_patch",
        cwd,
        tool_input: { command: `*** Begin Patch\n*** Add File: ${file}\n+wait(1)\n*** End Patch` },
      }),
    });
  const devWrite = { method: "PATCH", endpoint: "/cloud/v2/universes/77/configs" };
  const openCloud = (cwd) =>
    runHook({
      mode: "open-cloud",
      adapter: codexAdapter,
      stdinText: JSON.stringify({ hook_event_name: "PreToolUse", tool_name: "mcp__Roblox_Studio__open_cloud_invoke", cwd, tool_input: devWrite }),
    });
  const compact = (cwd) =>
    runHook({ mode: "compact", adapter: codexAdapter, stdinText: JSON.stringify({ hook_event_name: "SessionStart", source: "compact", cwd }) });

  try {
    mkdirSync(deep, { recursive: true });
    writeFileSync(join(project, "default.project.json"), "{}");
    writeFileSync(join(project, ".roblox-optimum.json"), JSON.stringify({ lintMode: "off", openCloud: { devUniverses: ["77"] } }));

    assert.ok((await openCloud(deep)).stdout.includes("treated as production"), "outside a repository a parent folder has no say");
    assert.equal((await compact(deep)).stdout, "");

    mkdirSync(join(project, ".git"));
    writeFileSync(join(deep, "Shop.server.luau"), "wait(1)\n");
    assert.ok((await openCloud(deep)).stdout.includes("on dev universe 77"));
    assert.ok((await compact(deep)).stdout.includes("check_luau"));
    assert.equal((await patch(deep, "Shop.server.luau")).stdout, "");
    assert.equal((await patch(workspace, "game/src/deep/Shop.server.luau")).stdout, "", "the project of the file decides, not the workspace");

    assert.ok(runTool("classify_open_cloud_call", devWrite).content[0].text.includes("treated as production"));
    assert.ok(runTool("classify_open_cloud_call", { ...devWrite, project_dir: deep }).content[0].text.includes("on dev universe 77"));
  } finally {
    rmSync(workspace, { recursive: true, force: true });
  }
});

test("the server instructions fit what Codex shows the model", () => {
  const { instructions } = answer({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } }).result;
  assert.ok(Buffer.byteLength(instructions) <= 1000, "Codex cuts the instructions of a plugin server at 1,000 bytes");
  const preview = instructions.slice(0, 240);
  for (const name of ["eng-luau", "studio-ops", "get_standards", "check_luau", "classify_open_cloud_call"]) {
    assert.ok(preview.includes(name), `${name} must be in the part shown in the tool list`);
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
