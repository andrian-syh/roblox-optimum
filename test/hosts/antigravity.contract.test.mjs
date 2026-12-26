/**
 * Contract tests for Google Antigravity surfaces (App 2.0, CLI agy, Panel/ACP Extensions,
 * Antigravity IDE), session queues, Stop guards, ROBLOX_OPTIMUM=off, manifests, and subagents.
 */

import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import antigravityAdapter from "../../scripts/lib/adapters/antigravity.mjs";
import { triggerBackgroundSyncIfStale } from "../../scripts/lib/core/currency-sync.mjs";
import { runHook, sessionQueuePath, SKILL_GUIDE } from "../../scripts/lib/core/hooks-handler.mjs";
import { loadPacks, parseFrontmatter } from "../../scripts/lib/core/pack-loader.mjs";
import { PACKAGE_ROOT } from "../../scripts/lib/core/project.mjs";

function readRepoJson(relPath) {
  return JSON.parse(readFileSync(join(PACKAGE_ROOT, relPath), "utf8"));
}

test("Antigravity manifests, short MCP key, hooks.json, rules, and agent schemas match v2.0.0 contract", () => {
  const manifest = readRepoJson(".antigravity-plugin/plugin.json");
  assert.equal(manifest.$schema, "https://antigravity.google/schemas/v1/plugin.json");
  assert.equal(manifest.name, "roblox-optimum");
  assert.equal(manifest.displayName, "Roblox Optimum");
  assert.equal(manifest.license, "MIT");
  assert.ok(Array.isArray(manifest.keywords) && manifest.keywords.length > 0);
  assert.ok(existsSync(join(PACKAGE_ROOT, manifest.logo)));
  assert.ok(Array.isArray(manifest.suggestedPrompts) && manifest.suggestedPrompts.length <= 3);

  const mcp = readRepoJson("mcp_config.json");
  assert.deepEqual(Object.keys(mcp.mcpServers), ["ro"]);
  assert.equal(mcp.mcpServers.ro.args[0], "${PLUGIN_ROOT}/scripts/roblox-mcp.mjs");
  assert.equal(mcp.mcpServers.ro.timeoutSeconds, 30);
  assert.equal(mcp.mcpServers.ro.tools?.check_luau?.eager, true);
  assert.equal(mcp.mcpServers.ro.env, undefined);

  const hooks = readRepoJson("hooks.json")["roblox-optimum"];
  assert.equal(hooks.enabled, true);
  for (const flat of ["SessionStart", "PreInvocation", "Stop"]) {
    assert.ok(Array.isArray(hooks[flat]));
    assert.ok(hooks[flat].every((h) => h.command.startsWith("node ./scripts/")));
  }
  const writeMatcher = hooks.PostToolUse[0].matcher;
  for (const tool of [
    "write_file",
    "edit_file",
    "write_to_file",
    "replace_file_content",
    "multi_replace_file_content",
    "call_mcp_tool",
    "multi_edit",
    "execute_luau",
  ]) {
    assert.ok(writeMatcher.includes(tool), `PostToolUse matcher must include ${tool}`);
  }

  for (const agentName of ["scout.md", "auditor.md"]) {
    const raw = readFileSync(join(PACKAGE_ROOT, "agents", agentName), "utf8");
    const { fields } = parseFrontmatter(raw);
    assert.equal(fields.commandExecutionPolicy, undefined);
    assert.equal(fields.subagent, "true");
    assert.equal(fields.mainAgent, "false");
    assert.equal(fields.inheritMcp, "false");
    assert.equal(fields.model, agentName === "scout.md" ? "flash" : "pro");
    assert.equal(fields.tools, '["read_file","grep_search","list_dir","find_by_name","send_message"]');
    assert.equal(/run_command|write_file|edit_file/.test(fields.tools), false, "read-only agents get no shell or edit tool");
    assert.equal(raw.includes("CLAUDE_PLUGIN_ROOT"), false);
  }

  assert.equal(existsSync(join(PACKAGE_ROOT, "rules", "AGENTS.md")), false);
  const ruleRaw = readFileSync(join(PACKAGE_ROOT, "rules", "roblox-luau.md"), "utf8");
  const { fields: ruleFields } = parseFrontmatter(ruleRaw);
  assert.equal(ruleFields.trigger, "glob");
  assert.ok(typeof ruleFields.globs === "string" && ruleFields.globs.includes("*.luau"));

  const compiled = new Map(
    antigravityAdapter.compile(loadPacks(PACKAGE_ROOT), PACKAGE_ROOT).map((a) => [a.path.replace(/\\/g, "/"), a.content]),
  );
  assert.equal([...compiled.keys()].some((path) => path.startsWith("dist/antigravity/")), false);
});

test("Antigravity App 2.0, CLI, Panel/ACP, and IDE surfaces follow session queue and Stop guards", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ro-ag-contract-"));
  const dataDir = mkdtempSync(join(tmpdir(), "ro-ag-data-"));
  const sessionsDir = join(dataDir, "sessions");
  const prevPluginData = process.env.PLUGIN_DATA;

  try {
    process.env.PLUGIN_DATA = dataDir;
    writeFileSync(join(dir, "default.project.json"), "{}");
    const fileA = join(dir, "AppShop.server.luau");
    const fileB = join(dir, "IdeCombat.server.luau");
    writeFileSync(fileA, "wait(1)\n");
    writeFileSync(fileB, "spawn(function() end)\n");

    const sess = await runHook({
      mode: "session",
      adapter: antigravityAdapter,
      stdinText: JSON.stringify({ conversationId: "ag-app-1", workspacePaths: [dir], hookEventName: "SessionStart" }),
      sessionsDir,
    });
    assert.deepEqual(JSON.parse(sess.stdout).injectSteps, [{ systemMessage: { systemMessage: SKILL_GUIDE } }]);

    for (const [invocationNum, reminds] of [[0, false], [49, false], [50, true], [100, true]]) {
      const call = await runHook({
        mode: "post-tool-use",
        adapter: antigravityAdapter,
        stdinText: JSON.stringify({ conversationId: "ag-long", workspacePaths: [dir], hookEventName: "PreInvocation", invocationNum }),
        sessionsDir,
      });
      assert.equal(call.stdout.includes("eng-luau"), reminds, `model call ${invocationNum}`);
    }

    for (const toolName of ["write_file", "edit_file"]) {
      const postApp = await runHook({
        mode: "post-tool-use",
        adapter: antigravityAdapter,
        stdinText: JSON.stringify({
          conversationId: "ag-app-1",
          workspacePaths: [dir],
          hookEventName: "PostToolUse",
          toolCall: { name: toolName, args: { file_path: fileA } },
        }),
        sessionsDir,
      });
      assert.equal(postApp.stdout, "{}");
    }

    assert.ok(existsSync(sessionQueuePath({ conversationId: "ag-app-1" }, sessionsDir)));

    const preApp = await runHook({
      mode: "post-tool-use",
      adapter: antigravityAdapter,
      stdinText: JSON.stringify({
        conversationId: "ag-app-1",
        workspacePaths: [dir],
        hookEventName: "PreInvocation",
      }),
      sessionsDir,
    });
    const preAppJson = JSON.parse(preApp.stdout);
    assert.equal(preAppJson.injectSteps.length, 1);
    assert.match(preAppJson.injectSteps[0].systemMessage.systemMessage, /task\.wait\(\)/);

    const preAppSecond = await runHook({
      mode: "post-tool-use",
      adapter: antigravityAdapter,
      stdinText: JSON.stringify({
        conversationId: "ag-app-1",
        workspacePaths: [dir],
        hookEventName: "PreInvocation",
      }),
      sessionsDir,
    });
    assert.equal(preAppSecond.stdout, "{}");

    for (const ideTool of ["write_to_file", "replace_file_content", "multi_replace_file_content"]) {
      const postIde = await runHook({
        mode: "post-tool-use",
        adapter: antigravityAdapter,
        stdinText: JSON.stringify({
          conversationId: "ag-ide-2",
          workspacePaths: [dir],
          transcriptPath: `${dir}/.gemini/antigravity-ide/t.jsonl`,
          hookEventName: "PostToolUse",
          toolCall: { name: ideTool, args: { TargetFile: fileB } },
        }),
        sessionsDir,
      });
      assert.equal(postIde.stdout, "{}");
    }

    const preIde = await runHook({
      mode: "post-tool-use",
      adapter: antigravityAdapter,
      stdinText: JSON.stringify({
        conversationId: "ag-ide-2",
        workspacePaths: [dir],
        transcriptPath: `${dir}/.gemini/antigravity-ide/t.jsonl`,
        hookEventName: "PreInvocation",
      }),
      sessionsDir,
    });
    assert.match(JSON.parse(preIde.stdout).injectSteps[0].systemMessage.systemMessage, /task\.spawn\(\)/);

    const stopCont = await runHook({
      mode: "post-tool-use",
      adapter: antigravityAdapter,
      stdinText: JSON.stringify({
        conversationId: "ag-ide-2",
        workspacePaths: [dir],
        hookEventName: "Stop",
        terminationReason: "NO_TOOL_CALL",
        continuationActive: true,
      }),
      sessionsDir,
    });
    assert.equal(stopCont.stdout, "{}");

    const stopOnce = await runHook({
      mode: "post-tool-use",
      adapter: antigravityAdapter,
      stdinText: JSON.stringify({
        conversationId: "ag-ide-2",
        workspacePaths: [dir],
        hookEventName: "Stop",
        terminationReason: "NO_TOOL_CALL",
        continuationActive: false,
      }),
      sessionsDir,
    });
    const stopOnceJson = JSON.parse(stopOnce.stdout);
    assert.equal(stopOnceJson.decision, "continue");
    assert.match(stopOnceJson.reason, /task\.spawn\(\)/);

    const stopTwice = await runHook({
      mode: "post-tool-use",
      adapter: antigravityAdapter,
      stdinText: JSON.stringify({
        conversationId: "ag-ide-2",
        workspacePaths: [dir],
        hookEventName: "Stop",
        terminationReason: "NO_TOOL_CALL",
        continuationActive: false,
      }),
      sessionsDir,
    });
    assert.equal(stopTwice.stdout, "{}");

    const acpMultiEdit = await runHook({
      mode: "post-tool-use",
      adapter: antigravityAdapter,
      stdinText: JSON.stringify({
        conversationId: "ag-acp-3",
        workspacePaths: [dir],
        hookEventName: "PostToolUse",
        toolCall: {
          name: "call_mcp_tool",
          args: {
            ServerName: "Roblox Studio",
            ToolName: "multi_edit",
            Arguments: {
              path: "ServerScriptService/Test",
              edits: [{ old_string: "", new_string: "-- // FUNCTIONS // --\nlocal function f() end\n-- // VARIABLES // --\nlocal a = 1\n" }],
            },
          },
        },
      }),
      sessionsDir,
    });
    assert.equal(acpMultiEdit.stdout, "{}");

    const acpPre = await runHook({
      mode: "post-tool-use",
      adapter: antigravityAdapter,
      stdinText: JSON.stringify({ conversationId: "ag-acp-3", workspacePaths: [dir], hookEventName: "PreInvocation" }),
      sessionsDir,
    });
    assert.match(JSON.parse(acpPre.stdout).injectSteps[0].systemMessage.systemMessage, /Section order is wrong/);

    const acpExecClean = await runHook({
      mode: "post-tool-use",
      adapter: antigravityAdapter,
      stdinText: JSON.stringify({
        conversationId: "ag-acp-4",
        workspacePaths: [dir],
        hookEventName: "PostToolUse",
        toolCall: {
          name: "mcp_Roblox_Studio_execute_luau",
          args: { source: "-- // FUNCTIONS // --\nlocal function f() end\n-- // VARIABLES // --\nlocal a = 1\n" },
        },
      }),
      sessionsDir,
    });
    assert.equal(acpExecClean.stdout, "{}");
    const acpExecDrain = await runHook({
      mode: "post-tool-use",
      adapter: antigravityAdapter,
      stdinText: JSON.stringify({ conversationId: "ag-acp-4", workspacePaths: [dir], hookEventName: "PreInvocation" }),
      sessionsDir,
    });
    assert.equal(acpExecDrain.stdout, "{}");

    const prevOff = process.env.ROBLOX_OPTIMUM;
    try {
      process.env.ROBLOX_OPTIMUM = "off";
      const offPost = await runHook({
        mode: "post-tool-use",
        adapter: antigravityAdapter,
        stdinText: JSON.stringify({
          conversationId: "ag-off",
          workspacePaths: [dir],
          hookEventName: "PostToolUse",
          toolCall: { name: "write_file", args: { Path: fileA } },
        }),
        sessionsDir,
      });
      const offPre = await runHook({
        mode: "open-cloud",
        adapter: antigravityAdapter,
        stdinText: JSON.stringify({
          conversationId: "ag-off",
          workspacePaths: [dir],
          hookEventName: "PreToolUse",
          toolCall: { name: "call_mcp_tool", args: { ToolName: "open_cloud_invoke", Arguments: { method: "POST", endpoint: "/cloud/v2/universes/1/memory-store:flush" } } },
        }),
        sessionsDir,
      });
      assert.equal(offPost.stdout, "{}");
      assert.equal(offPre.stdout, '{"decision":"allow"}');
    } finally {
      if (prevOff === undefined) delete process.env.ROBLOX_OPTIMUM;
      else process.env.ROBLOX_OPTIMUM = prevOff;
    }

    const tierW = await runHook({
      mode: "open-cloud",
      adapter: antigravityAdapter,
      stdinText: JSON.stringify({
        conversationId: "ag-oc-w",
        workspacePaths: [dir],
        hookEventName: "PreToolUse",
        toolCall: { name: "call_mcp_tool", args: { ToolName: "open_cloud_invoke", Arguments: { method: "PATCH", endpoint: "/cloud/v2/universes/1/data-stores/S/entries/k" } } },
      }),
      sessionsDir,
    });
    assert.equal(JSON.parse(tierW.stdout).decision, "force_ask", "a write prompts even after Always Allow");

    const tierX = await runHook({
      mode: "open-cloud",
      adapter: antigravityAdapter,
      stdinText: JSON.stringify({
        conversationId: "ag-oc-x",
        workspacePaths: [dir],
        hookEventName: "PreToolUse",
        toolCall: { name: "call_mcp_tool", args: { ToolName: "open_cloud_invoke", Arguments: { method: "POST", endpoint: "/cloud/v2/universes/1:publishMessage" } } },
      }),
      sessionsDir,
    });
    assert.equal(JSON.parse(tierX.stdout).decision, "force_ask");

    const failedEdit = await runHook({
      mode: "post-tool-use",
      adapter: antigravityAdapter,
      stdinText: JSON.stringify({
        conversationId: "ag-err",
        workspacePaths: [dir],
        hookEventName: "PostToolUse",
        error: "Permission denied",
        toolCall: { name: "write_file", args: { file_path: fileA } },
      }),
      sessionsDir,
    });
    assert.equal(failedEdit.stdout, "{}");
    const failedDrain = await runHook({
      mode: "post-tool-use",
      adapter: antigravityAdapter,
      stdinText: JSON.stringify({ conversationId: "ag-err", workspacePaths: [dir], hookEventName: "PreInvocation" }),
      sessionsDir,
    });
    assert.equal(failedDrain.stdout, "{}");

    const prevLint = process.env.CLAUDE_PLUGIN_OPTION_LINTMODE;
    const prevOfflineEnv = process.env.ROBLOX_OPTIMUM_OFFLINE;
    const prevOfflineOpt = process.env.CLAUDE_PLUGIN_OPTION_OFFLINEMODE;
    try {
      delete process.env.CLAUDE_PLUGIN_OPTION_LINTMODE;
      delete process.env.ROBLOX_OPTIMUM_OFFLINE;
      delete process.env.CLAUDE_PLUGIN_OPTION_OFFLINEMODE;

      const layoutFile = join(dir, "LayoutOnly.server.luau");
      writeFileSync(layoutFile, "-- // FUNCTIONS // --\nlocal function f() end\n-- // VARIABLES // --\nlocal a = 1\n");
      writeFileSync(join(dir, ".roblox-optimum.json"), JSON.stringify({ lintMode: "hazards-only", offlineMode: true }));

      await runHook({
        mode: "post-tool-use",
        adapter: antigravityAdapter,
        stdinText: JSON.stringify({
          conversationId: "ag-proj-haz",
          workspacePaths: [dir],
          hookEventName: "PostToolUse",
          toolCall: { name: "write_file", args: { file_path: layoutFile } },
        }),
        sessionsDir,
      });
      const drainHaz = await runHook({
        mode: "post-tool-use",
        adapter: antigravityAdapter,
        stdinText: JSON.stringify({ conversationId: "ag-proj-haz", workspacePaths: [dir], hookEventName: "PreInvocation" }),
        sessionsDir,
      });
      assert.equal(drainHaz.stdout, "{}");

      writeFileSync(join(dir, ".roblox-optimum.json"), JSON.stringify({ lintMode: "off", offlineMode: true }));
      await runHook({
        mode: "post-tool-use",
        adapter: antigravityAdapter,
        stdinText: JSON.stringify({
          conversationId: "ag-proj-off",
          workspacePaths: [dir],
          hookEventName: "PostToolUse",
          toolCall: { name: "write_file", args: { file_path: fileA } },
        }),
        sessionsDir,
      });
      const drainOff = await runHook({
        mode: "post-tool-use",
        adapter: antigravityAdapter,
        stdinText: JSON.stringify({ conversationId: "ag-proj-off", workspacePaths: [dir], hookEventName: "PreInvocation" }),
        sessionsDir,
      });
      assert.equal(drainOff.stdout, "{}");

      const stillGuards = await runHook({
        mode: "open-cloud",
        adapter: antigravityAdapter,
        stdinText: JSON.stringify({
          conversationId: "ag-proj-off",
          workspacePaths: [dir],
          hookEventName: "PreToolUse",
          toolCall: { name: "call_mcp_tool", args: { ToolName: "open_cloud_invoke", Arguments: { method: "POST", endpoint: "/cloud/v2/universes/1/memory-store:flush" } } },
        }),
        sessionsDir,
      });
      assert.equal(JSON.parse(stillGuards.stdout).decision, "deny");

      const noopScript = join(dir, "noop.mjs");
      writeFileSync(noopScript, "// noop\n");
      assert.equal(triggerBackgroundSyncIfStale(noopScript, join(dir, "sync-cache"), dir), false);
    } finally {
      if (prevLint !== undefined) process.env.CLAUDE_PLUGIN_OPTION_LINTMODE = prevLint;
      if (prevOfflineEnv !== undefined) process.env.ROBLOX_OPTIMUM_OFFLINE = prevOfflineEnv;
      if (prevOfflineOpt !== undefined) process.env.CLAUDE_PLUGIN_OPTION_OFFLINEMODE = prevOfflineOpt;
    }
  } finally {
    if (prevPluginData === undefined) delete process.env.PLUGIN_DATA;
    else process.env.PLUGIN_DATA = prevPluginData;
    rmSync(dir, { recursive: true, force: true });
    rmSync(dataDir, { recursive: true, force: true });
  }
});
