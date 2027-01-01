/**
 * Contract tests for Claude Code surfaces (CLI, Desktop, VS Code, JetBrains), supervision
 * configuration, Open Cloud tiers, Studio MCP checks, and CLAUDE_PLUGIN_DATA resolution.
 */

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import claudeAdapter from "../../scripts/lib/adapters/claude-code.mjs";
import { cacheDir, overlayPath } from "../../scripts/lib/core/overlay.mjs";
import { readLiveCurrencyResource, triggerBackgroundSyncIfStale, writeAtomic } from "../../scripts/lib/core/currency-sync.mjs";
import { runHook, SKILL_GUIDE } from "../../scripts/lib/core/hooks-handler.mjs";
import { parseFrontmatter } from "../../scripts/lib/core/pack-loader.mjs";
import { PACKAGE_ROOT, pluginDataDir } from "../../scripts/lib/core/project.mjs";

function readRepoJson(relPath) {
  return JSON.parse(readFileSync(join(PACKAGE_ROOT, relPath), "utf8"));
}

test("Claude Code allows exactly the MCP tools an agent declares, under the plugin's server name", () => {
  const list = (value) => JSON.parse(value ?? "[]");
  for (const path of readRepoJson(".claude-plugin/plugin.json").agents) {
    const { fields } = parseFrontmatter(readFileSync(join(PACKAGE_ROOT, path), "utf8"));
    const allowed = list(fields.tools).filter((tool) => tool.startsWith("mcp__"));
    const declared = list(fields.mcpTools).map((tool) => `mcp__plugin_roblox-optimum_roblox-optimum__${tool}`);
    assert.deepEqual(allowed, declared, path);
  }
});

test("Claude Code manifests and hooks schema match v2.0.0 contract", () => {
  const plugin = readRepoJson(".claude-plugin/plugin.json");
  assert.equal(plugin.name, "roblox-optimum");
  assert.deepEqual(plugin.agents, ["./packs/core/agents/scout.md", "./packs/engineering/agents/auditor.md"]);
  assert.equal("mcpServers" in plugin, false);
  assert.deepEqual(plugin.network?.hosts, ["raw.githubusercontent.com", "api.github.com"]);

  assert.equal(plugin.userConfig?.supervision?.type, "string");
  assert.equal(plugin.userConfig?.supervision?.default, "bal");
  assert.deepEqual(plugin.userConfig?.supervision?.options, ["ask", "bal", "go"]);
  assert.equal("enum" in (plugin.userConfig?.supervision ?? {}), false);
  assert.match(plugin.userConfig?.supervision?.description ?? "", /\bask\b[\s\S]*\bbal\b[\s\S]*\bgo\b/);

  assert.equal(plugin.userConfig?.lintMode?.type, "string");
  assert.equal(plugin.userConfig?.lintMode?.default, "standard");
  assert.deepEqual(plugin.userConfig?.lintMode?.options, ["standard", "hazards-only", "off"]);

  assert.equal(plugin.userConfig?.offlineMode?.type, "boolean");
  assert.equal(plugin.userConfig?.offlineMode?.default, false);

  const mcp = readRepoJson(".mcp.json");
  assert.equal(mcp.mcpServers?.["roblox-optimum"]?.args?.[0], "${CLAUDE_PLUGIN_ROOT}/scripts/roblox-mcp.mjs");

  const market = readRepoJson(".claude-plugin/marketplace.json");
  assert.equal(market.plugins.length, 7);
  assert.equal(market.plugins[0].source, "./");
  assert.equal("version" in market.plugins[0], false);
  for (const entry of market.plugins) {
    assert.ok(entry.relevance?.topic && entry.relevance.topic.length <= 64);
    assert.ok(entry.relevance?.signals && Object.keys(entry.relevance.signals).length > 0);
  }
  for (const packEntry of market.plugins.slice(1)) {
    assert.ok(packEntry.source.startsWith("./packs/"));
  }

  const hooks = readRepoJson("hooks/hooks.json").hooks;
  assert.equal("UserPromptSubmit" in hooks, false);
  assert.equal(hooks.PreToolUse[0].matcher, "mcp__.*__open_cloud_invoke");
  assert.deepEqual(
    hooks.PostToolUse.map((h) => h.matcher),
    ["Write", "Edit", "mcp__.*__(multi_edit|execute_luau|check_build|check_screen)"],
  );
  assert.deepEqual(
    hooks.PostToolUse[0].hooks.map((h) => h.if),
    ["Write(**/*.luau)", "Write(**/*.lua)"],
  );
  assert.deepEqual(
    hooks.PostToolUse[1].hooks.map((h) => h.if),
    ["Edit(**/*.luau)", "Edit(**/*.lua)"],
  );
  assert.equal("async" in hooks.SessionStart[0].hooks[0], false, "a background hook answers after the first model call");
  assert.deepEqual(
    hooks.SessionStart.map((h) => h.matcher),
    ["startup|resume|clear", "compact"],
  );
});

test("Claude Code surfaces handle SessionStart, compact, PreToolUse, PostToolUse, and supervision", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ro-cc-contract-"));
  try {
    writeFileSync(join(dir, "default.project.json"), "{}");
    mkdirSync(join(dir, "src"), { recursive: true });
    const badPath = join(dir, "src", "Shop Handler.server.luau");
    const cleanPath = join(dir, "src", "Clean.server.luau");
    writeFileSync(badPath, "wait(1)\n");
    writeFileSync(
      cleanPath,
      "-- // VARIABLES // --\nlocal Players = game:GetService(\"Players\")\n\n-- // INITIALIZATION // --\nprint(Players)\n",
    );

    const cliSession = await runHook({
      mode: "session",
      adapter: claudeAdapter,
      stdinText: JSON.stringify({
        session_id: "cli-1",
        cwd: dir,
        hook_event_name: "SessionStart",
        source: "startup",
      }),
    });
    assert.equal(cliSession.exitCode, 0);
    assert.equal(JSON.parse(cliSession.stdout).hookSpecificOutput.additionalContext, SKILL_GUIDE);

    const resumed = await runHook({
      mode: "session",
      adapter: claudeAdapter,
      stdinText: JSON.stringify({ session_id: "cli-1", cwd: dir, hook_event_name: "SessionStart", source: "resume" }),
    });
    assert.equal(resumed.stdout, "", "a resumed session still holds the guide");

    const desktopCompact = await runHook({
      mode: "compact",
      adapter: claudeAdapter,
      stdinText: JSON.stringify({
        session_id: "desktop-1",
        cwd: dir,
        transcript_path: "/Users/dev/Library/Application Support/Claude/sessions/t.jsonl",
        hook_event_name: "SessionStart",
        source: "compact",
      }),
    });
    const compactOut = JSON.parse(desktopCompact.stdout);
    assert.equal(compactOut.hookSpecificOutput.hookEventName, "SessionStart");
    assert.ok(compactOut.hookSpecificOutput.additionalContext.endsWith(SKILL_GUIDE));
    assert.match(compactOut.hookSpecificOutput.additionalContext, /check_luau/);

    const jetbrainsRead = await runHook({
      mode: "open-cloud",
      adapter: claudeAdapter,
      stdinText: JSON.stringify({
        session_id: "jb-1",
        cwd: dir,
        hook_event_name: "PreToolUse",
        tool_name: "mcp__Roblox_Studio__open_cloud_invoke",
        tool_input: { method: "GET", endpoint: "/cloud/v2/universes/1/data-stores" },
      }),
    });
    assert.equal(jetbrainsRead.stdout, "");

    const jetbrainsWrite = await runHook({
      mode: "open-cloud",
      adapter: claudeAdapter,
      stdinText: JSON.stringify({
        session_id: "jb-1",
        cwd: dir,
        hook_event_name: "PreToolUse",
        tool_name: "mcp__Roblox_Studio__open_cloud_invoke",
        tool_input: { method: "PATCH", endpoint: "/cloud/v2/universes/1/data-stores/S/entries/k" },
      }),
    });
    assert.equal(JSON.parse(jetbrainsWrite.stdout).hookSpecificOutput.permissionDecision, "ask");

    const jetbrainsIrreversible = await runHook({
      mode: "open-cloud",
      adapter: claudeAdapter,
      stdinText: JSON.stringify({
        session_id: "jb-1",
        cwd: dir,
        hook_event_name: "PreToolUse",
        tool_name: "mcp__Roblox_Studio__open_cloud_invoke",
        tool_input: { method: "POST", endpoint: "/cloud/v2/universes/1:publishMessage" },
      }),
    });
    const irrOut = JSON.parse(jetbrainsIrreversible.stdout).hookSpecificOutput;
    assert.equal(irrOut.permissionDecision, "ask");
    assert.match(irrOut.permissionDecisionReason, /cannot be undone/);

    const jetbrainsDeny = await runHook({
      mode: "open-cloud",
      adapter: claudeAdapter,
      stdinText: JSON.stringify({
        session_id: "jb-1",
        cwd: dir,
        hook_event_name: "PreToolUse",
        tool_name: "mcp__Roblox_Studio__open_cloud_invoke",
        tool_input: { method: "POST", endpoint: "/cloud/v2/universes/1/memory-store:flush" },
      }),
    });
    assert.equal(JSON.parse(jetbrainsDeny.stdout).hookSpecificOutput.permissionDecision, "deny");

    const prevSup = process.env.CLAUDE_PLUGIN_OPTION_SUPERVISION;
    try {
      for (const level of ["ask", "bal", "go"]) {
        process.env.CLAUDE_PLUGIN_OPTION_SUPERVISION = level;
        for (const toolName of ["Write", "Edit", "MultiEdit"]) {
          const postBad = await runHook({
            mode: "post-tool-use",
            adapter: claudeAdapter,
            stdinText: JSON.stringify({
              session_id: `vscode-${level}`,
              cwd: dir,
              hook_event_name: "PostToolUse",
              tool_name: toolName,
              tool_input: { file_path: badPath },
            }),
          });
          const parsed = JSON.parse(postBad.stdout);
          assert.equal(parsed.hookSpecificOutput.hookEventName, "PostToolUse");
          assert.match(parsed.hookSpecificOutput.additionalContext, /task\.wait\(\)/);

          const postClean = await runHook({
            mode: "post-tool-use",
            adapter: claudeAdapter,
            stdinText: JSON.stringify({
              session_id: `vscode-${level}`,
              cwd: dir,
              hook_event_name: "PostToolUse",
              tool_name: toolName,
              tool_input: { file_path: cleanPath },
            }),
          });
          assert.equal(postClean.stdout, "");
        }
      }
    } finally {
      if (prevSup === undefined) delete process.env.CLAUDE_PLUGIN_OPTION_SUPERVISION;
      else process.env.CLAUDE_PLUGIN_OPTION_SUPERVISION = prevSup;
    }

    const studioMultiEdit = await runHook({
      mode: "post-tool-use",
      adapter: claudeAdapter,
      stdinText: JSON.stringify({
        session_id: "jb-studio",
        cwd: dir,
        hook_event_name: "PostToolUse",
        tool_name: "mcp__Roblox_Studio__multi_edit",
        tool_input: {
          path: "ServerScriptService/Main",
          edits: [{ old_string: "", new_string: "-- // FUNCTIONS // --\nlocal function f() end\n-- // VARIABLES // --\nlocal x = 1\n" }],
        },
      }),
    });
    assert.match(JSON.parse(studioMultiEdit.stdout).hookSpecificOutput.additionalContext, /Section order is wrong/);

    const studioExecLayoutOnly = await runHook({
      mode: "post-tool-use",
      adapter: claudeAdapter,
      stdinText: JSON.stringify({
        session_id: "jb-studio",
        cwd: dir,
        hook_event_name: "PostToolUse",
        tool_name: "mcp__Roblox_Studio__execute_luau",
        tool_input: {
          source: "-- // FUNCTIONS // --\nlocal function f() end\n-- // VARIABLES // --\nlocal x = 1\n",
        },
      }),
    });
    assert.equal(studioExecLayoutOnly.stdout, "");

    const studioExecHazard = await runHook({
      mode: "post-tool-use",
      adapter: claudeAdapter,
      stdinText: JSON.stringify({
        session_id: "jb-studio",
        cwd: dir,
        hook_event_name: "PostToolUse",
        tool_name: "mcp__Roblox_Studio__execute_luau",
        tool_input: { source: "wait(1)" },
      }),
    });
    assert.match(JSON.parse(studioExecHazard.stdout).hookSpecificOutput.additionalContext, /task\.wait\(\)/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("CLAUDE_PLUGIN_DATA resolves session queues and currency cache directory", () => {
  const dataDir = mkdtempSync(join(tmpdir(), "ro-claude-data-"));
  const prevPluginData = process.env.PLUGIN_DATA;
  const prevClaudeData = process.env.CLAUDE_PLUGIN_DATA;
  const prevCacheEnv = process.env.ROBLOX_OPTIMUM_CACHE_DIR;

  try {
    delete process.env.ROBLOX_OPTIMUM_CACHE_DIR;
    process.env.PLUGIN_DATA = mkdtempSync(join(tmpdir(), "ro-plugin-data-"));
    process.env.CLAUDE_PLUGIN_DATA = dataDir;

    assert.equal(pluginDataDir("sessions"), join(dataDir, "sessions"));
    assert.equal(cacheDir(), join(dataDir, "cache"));
    const overlayFile = overlayPath();
    assert.equal(overlayFile, join(dataDir, "cache", "currency-overlay.json"));

    mkdirSync(join(dataDir, "cache"), { recursive: true });
    writeAtomic(
      overlayFile,
      JSON.stringify({
        engineVersion: "0.750.0.1",
        luauVersion: "0.700",
        syncedAt: "2026-12-16",
        deprecated: [],
      }),
    );
    const md = readLiveCurrencyResource();
    assert.match(md, /0\.750\.0\.1/);
  } finally {
    rmSync(process.env.PLUGIN_DATA, { recursive: true, force: true });
    if (prevPluginData === undefined) delete process.env.PLUGIN_DATA;
    else process.env.PLUGIN_DATA = prevPluginData;
    if (prevClaudeData === undefined) delete process.env.CLAUDE_PLUGIN_DATA;
    else process.env.CLAUDE_PLUGIN_DATA = prevClaudeData;
    if (prevCacheEnv === undefined) delete process.env.ROBLOX_OPTIMUM_CACHE_DIR;
    else process.env.ROBLOX_OPTIMUM_CACHE_DIR = prevCacheEnv;
    rmSync(dataDir, { recursive: true, force: true });
  }
});

test("CLAUDE_PLUGIN_OPTION_LINTMODE and OFFLINEMODE govern hooks while keeping Open Cloud active", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ro-cc-opts-"));
  const prevLint = process.env.CLAUDE_PLUGIN_OPTION_LINTMODE;
  const prevOfflineOption = process.env.CLAUDE_PLUGIN_OPTION_OFFLINEMODE;
  const prevOfflineEnv = process.env.ROBLOX_OPTIMUM_OFFLINE;

  try {
    writeFileSync(join(dir, "default.project.json"), "{}");
    const layoutAndHazard = join(dir, "LayoutHazard.server.luau");
    const layoutOnly = join(dir, "LayoutOnly.server.luau");
    writeFileSync(layoutAndHazard, "-- // FUNCTIONS // --\nwait(1)\n-- // VARIABLES // --\nlocal x = 1\n");
    writeFileSync(layoutOnly, "-- // FUNCTIONS // --\nlocal function f() end\n-- // VARIABLES // --\nlocal x = 1\n");

    process.env.CLAUDE_PLUGIN_OPTION_LINTMODE = "hazards-only";
    const hazardsLayoutOnly = await runHook({
      mode: "post-tool-use",
      adapter: claudeAdapter,
      stdinText: JSON.stringify({ cwd: dir, tool_name: "Write", tool_input: { file_path: layoutOnly } }),
    });
    assert.equal(hazardsLayoutOnly.stdout, "");

    const hazardsCaught = await runHook({
      mode: "post-tool-use",
      adapter: claudeAdapter,
      stdinText: JSON.stringify({ cwd: dir, tool_name: "Write", tool_input: { file_path: layoutAndHazard } }),
    });
    assert.match(JSON.parse(hazardsCaught.stdout).hookSpecificOutput.additionalContext, /task\.wait\(\)/);

    process.env.CLAUDE_PLUGIN_OPTION_LINTMODE = "off";
    const offLint = await runHook({
      mode: "post-tool-use",
      adapter: claudeAdapter,
      stdinText: JSON.stringify({ cwd: dir, tool_name: "Write", tool_input: { file_path: layoutAndHazard } }),
    });
    assert.equal(offLint.stdout, "");

    const openCloudStillBlocks = await runHook({
      mode: "open-cloud",
      adapter: claudeAdapter,
      stdinText: JSON.stringify({
        cwd: dir,
        tool_name: "mcp__Roblox_Studio__open_cloud_invoke",
        tool_input: { method: "POST", endpoint: "/cloud/v2/universes/1/memory-store:flush" },
      }),
    });
    assert.equal(JSON.parse(openCloudStillBlocks.stdout).hookSpecificOutput.permissionDecision, "deny");

    delete process.env.ROBLOX_OPTIMUM_OFFLINE;
    const noopScript = join(dir, "noop.mjs");
    writeFileSync(noopScript, "// noop\n");

    const cacheA = join(dir, "cache-a");
    process.env.CLAUDE_PLUGIN_OPTION_OFFLINEMODE = "true";
    assert.equal(triggerBackgroundSyncIfStale(noopScript, cacheA), false);

    const cacheB = join(dir, "cache-b");
    process.env.CLAUDE_PLUGIN_OPTION_OFFLINEMODE = "false";
    assert.equal(triggerBackgroundSyncIfStale(noopScript, cacheB), true);
  } finally {
    if (prevLint === undefined) delete process.env.CLAUDE_PLUGIN_OPTION_LINTMODE;
    else process.env.CLAUDE_PLUGIN_OPTION_LINTMODE = prevLint;
    if (prevOfflineOption === undefined) delete process.env.CLAUDE_PLUGIN_OPTION_OFFLINEMODE;
    else process.env.CLAUDE_PLUGIN_OPTION_OFFLINEMODE = prevOfflineOption;
    if (prevOfflineEnv === undefined) delete process.env.ROBLOX_OPTIMUM_OFFLINE;
    else process.env.ROBLOX_OPTIMUM_OFFLINE = prevOfflineEnv;
    rmSync(dir, { recursive: true, force: true });
  }
});
