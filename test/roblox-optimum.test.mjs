/**
 * Core kernel, Luau validator, currency sync, adapter registry, and hook lifecycle tests
 * verifying v2.0.0 standards checks, fault tolerance, and zero-token clean runs.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";

import { buildPacks } from "../scripts/build-packs.mjs";
import { syncRules } from "../scripts/sync-rules.mjs";
import antigravityAdapter, { transformAgent } from "../scripts/lib/adapters/antigravity.mjs";
import claudeAdapter from "../scripts/lib/adapters/claude-code.mjs";
import { ADAPTERS, ADAPTER_IDS, getAdapter } from "../scripts/lib/adapters/registry.mjs";
import { DEPRECATED, EXPLANATIONS } from "../scripts/lib/core/catalog.mjs";
import { applyOverlay } from "../scripts/lib/core/overlay.mjs";
import {
  attemptedRecently,
  extractUnambiguousDeprecations,
  releaseVersion,
  renderLiveCurrencyMarkdown,
  syncCurrency,
  writeAtomic,
} from "../scripts/lib/core/currency-sync.mjs";
import {
  cleanupStaleSessions,
  runHook,
  sessionQueuePath,
  SKILL_GUIDE,
  targetsFromPayload,
} from "../scripts/lib/core/hooks-handler.mjs";
import { loadPacks } from "../scripts/lib/core/pack-loader.mjs";
import { CLI_SCRIPT, isRobloxProject, PACKAGE_ROOT, PLUGIN, PROJECT_MARKER, ranAsScript } from "../scripts/lib/core/project.mjs";
import { checkBatch, checkFile, inspect, inspectHazardsOnly, MAX_SYNC_FILE_BYTES } from "../scripts/lib/validators/luau.mjs";

const ROOT_ABSENT = "/roblox-optimum-no-such-directory";

test("roblox-optimum v2.0 core and validators", async (t) => {
  const checks = [];
  const ok = (cond, label) => checks.push([label, Boolean(cond)]);

  const good = `-- // VARIABLES // --
local Players = game:GetService("Players")

-- // FUNCTIONS // --
local function greet(player)
\ttask.wait(1)
\tprint(player.Name)
end

-- // INITIALIZATION // --
Players.PlayerAdded:Connect(greet)
`;
  ok(inspect(good).length === 0, "clean file passes");
  ok(inspect(good.replace(/\n/g, "\r\n")).length === 0, "CRLF line endings pass cleanly");
  ok(inspect(good.replace("task.wait(1)", "wait(1)")).some((p) => p.includes("wait()")), "bare wait() is caught");

  ok(
    (() => {
      const lines = inspect(`-- // VARIABLES // --\nlocal a = 1\n-- // INITIALIZATION // --\nspawn(function()\n\twait(1)\nend)\nx:connect(f)`)
        .map((p) => Number(p.match(/^Line (\d+)/)?.[1]))
        .filter(Number.isFinite);
      return lines.length === 3 && lines.every((n, k) => k === 0 || n >= lines[k - 1]);
    })(),
    "findings are reported in line order",
  );

  ok(!inspect(good).some((p) => p.includes("wait()")), "task.wait() is not mistaken for wait()");
  ok(inspect(good.replace("Players.PlayerAdded:Connect(greet)", "model:GetPrimaryPartCFrame()")).some((p) => p.includes("GetPrimaryPartCFrame()")), "GetPrimaryPartCFrame() is caught");
  ok(inspect(good.replace("Players.PlayerAdded:Connect(greet)", "local c = camera.CoordinateFrame")).some((p) => p.includes("Camera.CoordinateFrame")), "Camera.CoordinateFrame is caught");
  ok(inspect(good.replace("Players.PlayerAdded:Connect(greet)", "player:GetRoleInGroupAsync(1)")).some((p) => p.includes("GetRoleInGroup()")), "GetRoleInGroupAsync is caught");
  ok(inspect(good.replace("Players.PlayerAdded:Connect(greet)", "player:GetRankInGroup(1)")).some((p) => p.includes("GetRankInGroup()")), "GetRankInGroup is caught");
  ok(!inspect(`-- never call wait() here\nlocal x = "spawn("\nreturn { a = 1 }`).some((p) => p.includes("deprecated")), "comments and strings are ignored");

  const frozen = `-- // INITIALIZATION // --\nwhile true do\n\tlocal n = 1 + 1\nend`;
  ok(inspect(frozen).some((p) => p.includes("freezes the thread")), "while true do without yield or exit is caught");
  ok(inspect(frozen.replace("local n = 1 + 1", "task.wait(1)")).length === 0, "loop with yield passes");
  ok(inspect(frozen.replace("local n = 1 + 1", "if done then break end")).length === 0, "loop with break passes");
  ok(inspect(frozen.replace("local n = 1 + 1", "local ok = store:GetAsync(key)")).length === 0, "yielding Async call passes");

  const freezes = (body) => inspect(`-- // INITIALIZATION // --\n${body}`).some((p) => p.includes("freezes the thread"));
  ok(freezes("while(true) do\n\tlocal n = 1\nend"), "while(true) do is caught");
  ok(freezes("while 1 do\n\tlocal n = 1\nend"), "while 1 do is caught");
  ok(freezes("repeat\n\tlocal n = 1\nuntil false"), "repeat until false is caught");
  ok(!freezes("repeat\n\tlocal n = 1\nuntil n > 0"), "repeat with condition passes");
  ok(freezes("while true do\n\tlocal cb = function() return 1 end\nend"), "return inside closure is not loop exit");
  ok(freezes("while true do\n\tx.error = 1\nend"), "field named error is not exit");
  ok(!freezes("while true do\n\tstepAndWait()\nend"), "unknown call is not flagged");
  ok(!freezes("while true do\n\theartbeat:wait()\nend"), "lowercase :wait yields");
  ok(freezes("while true do x = x + 1 end task.wait()"), "yield after loop is not inside it");

  const lint = (body, path) => inspect(`-- // INITIALIZATION // --\n${body}`, path);
  ok(lint("print(`wait(1)`)").length === 0, "interpolated string text is prose");
  ok(lint("local s = `it's`\nwait(1)").length === 1, "quote inside interpolated string hides no code");
  ok(lint("print(`{wait(1)}`)").length === 1, "code inside interpolation braces is checked");
  ok(lint('local s = "abc\\z\n   def wait(1)"\nlocal y = 1').length === 0, "\\z string continuation stays string");
  ok(lint("--[=========[\nwait(1)\n]=========]").length === 0, "deep long comment is ignored");
  ok(lint("local function wait() end\nwait()").length === 0, "shadowed local wait passes");
  ok(lint("wait(1)\nwait(2)").length === 2, "every deprecated call is reported");
  ok(lint("loader:Preload(list)\npromise:AwardBadge()").length === 0, "custom method sharing service method name passes");
  ok(lint('local CP = game:GetService("ContentProvider")\nContentProvider:Preload(ids)').length === 1, "ContentProvider:Preload is caught");
  ok(lint("local t: ServerStorage = nil\nlocal f = ReplicatedStorage.ServerStorage", "a.client.luau").length === 0, "type or folder named ServerStorage passes");
  ok(lint("local s = game.ServerStorage", "a.client.luau").length === 1, "game.ServerStorage on client is caught");
  ok(lint('local A = game:GetService("AnalyticsService")', "a.client.luau").length === 1, "AnalyticsService on client is caught");
  ok(lint('local A = game:GetService("AnalyticsService")', "a.server.luau").length === 0, "AnalyticsService on server passes");
  ok(lint('game:GetService("AnalyticsService"):FireCustomEvent(p, "x")').some((p) => p.includes("LogCustomEvent")), "FireCustomEvent is caught");
  ok(lint("print(info.AllowedExternalLinkReferences)").some((p) => p.includes("empty list")), "AllowedExternalLinkReferences is caught");
  ok(inspect(`-- // FUNCTIONS // --\nlocal function f() end\n-- // VARIABLES // --\nlocal a = 1\n-- // INITIALIZATION // --\nf()`).some((p) => p.includes("order is wrong")), "out-of-order sections are caught");
  ok(inspect(`-- // FUNCTIONS // --\nlocal function f() end\n-- // VARIABLES // --\nlocal a = 1`).some((p) => p.includes("order is wrong")), "full mode catches section order");
  ok(inspectHazardsOnly(`-- // FUNCTIONS // --\nlocal function f() end\n-- // VARIABLES // --\nlocal a = 1`).length === 0, "execute_luau lenient hazard mode skips section layout");
  ok(inspectHazardsOnly(`wait(1)`).some((p) => p.includes("task.wait()")), "execute_luau lenient mode still catches deprecated APIs and hazards");

  ok(
    [
      ['PhysicsService:CreateCollisionGroup("A")', "RegisterCollisionGroup"],
      ["local info = MarketplaceService:GetProductInfo(1)", "GetProductInfoAsync"],
      ["local p = Players:playerFromCharacter(char)", "GetPlayerFromCharacter"],
      ['local c = model:findFirstChild("A")', "FindFirstChild"],
      ["Debris:addItem(part, 5)", "AddItem"],
      ['local s = game:service("Players")', "GetService"],
      ["local parts = workspace:FindPartsInRegion3(region)", "GetPartBoundsInBox"],
      ["local cf = model:GetModelCFrame()", "GetPivot"],
      ["camera:Interpolate(a, b, 1)", "TweenService"],
      ["dataStore:OnUpdate(key, cb)", "MessagingService"],
      ["if workspace.FilteringEnabled then end", "always on"],
      ["rules.HitAndTouchDetectionMode = mode", "TouchAndQueryDetectionMode"],
      ["SocialService:PromptPhoneBook(player, tag)", "no replacement"],
    ].every(([line, hint]) => inspect(good.replace("print(player.Name)", line)).some((p) => p.includes(hint))),
    "built-in deprecated engine members are caught",
  );

  ok(
    inspect("store:UpdateAsync(key, function(old)\n\ttask.wait()\n\treturn old\nend)").some((p) =>
      p.includes("DataStore:UpdateAsync() callback is unsafe"),
    ) && inspect("store:UpdateAsync(key, function(old)\n\treturn (old or 0) + 1\nend)").length === 0,
    "UpdateAsync yield is caught while synchronous callback passes",
  );

  ok(targetsFromPayload({ tool_input: { file_path: "/tmp/a.luau" } }).join() === "/tmp/a.luau", "targetsFromPayload reads direct file_path");
  ok(targetsFromPayload({ cwd: "/proj", tool_input: { command: "*** Begin Patch\n*** Update File: src/a.luau\n*** Add File: src/b.luau\n*** End Patch" } }).length === 2, "targetsFromPayload reads apply_patch files");
  ok(targetsFromPayload({ workspacePaths: ["/ag"], toolCall: { name: "write_file", args: { Path: "src/b.luau" } } })[0] === resolve("/ag", "src/b.luau"), "targetsFromPayload resolves Antigravity workspacePaths");

  ok(ranAsScript(pathToFileURL(process.argv[1]).href), "ranAsScript identifies main script");
  ok(!ranAsScript(pathToFileURL(join(ROOT_ABSENT, "other.mjs")).href), "ranAsScript rejects other modules");

  const bare = mkdtempSync(join(tmpdir(), "roblox-optimum-detect-"));
  ok(!isRobloxProject(bare), "empty dir is not a Roblox project");
  mkdirSync(join(bare, "src", "server"), { recursive: true });
  writeFileSync(join(bare, "src", "server", "Shop.server.luau"), "");
  ok(isRobloxProject(bare), "Luau file marks Roblox project");
  rmSync(bare, { recursive: true, force: true });
  ok(PROJECT_MARKER.test("game.project.json") && !PROJECT_MARKER.test("package.json"), "PROJECT_MARKER distinguishes Rojo vs package.json");

  const largeDir = mkdtempSync(join(tmpdir(), "roblox-optimum-big-"));
  const bigFile = join(largeDir, "generated.luau");
  writeFileSync(bigFile, "wait(1)\n".repeat(Math.ceil((MAX_SYNC_FILE_BYTES + 100) / 8)));
  ok(checkFile(bigFile).status === "too-large", "files over 1 MiB are skipped during sync checks");
  rmSync(largeDir, { recursive: true, force: true });

  ok(checkFile("notes.txt").status === "not-luau", "non-Luau file is skipped");
  ok(checkFile(join("proj", "Packages", "Cmdr.luau")).status === "vendored", "Packages/ is skipped");
  ok(checkFile(join("proj", "dist", "Cmdr.luau")).status === "vendored", "dist/ is skipped");

  const nonRbxDir = mkdtempSync(join(tmpdir(), "roblox-optimum-lua-"));
  const plainLua = join(nonRbxDir, "init.lua");
  writeFileSync(plainLua, "wait(1)\n");
  ok(checkFile(plainLua).status === "not-roblox", "non-Roblox .lua file emits 0 warnings");
  const sessionSkip = await runHook({
    mode: "session",
    adapter: claudeAdapter,
    stdinText: JSON.stringify({ cwd: nonRbxDir }),
  });
  ok(sessionSkip.exitCode === 0 && sessionSkip.stdout === "", "SessionStart emits 0 tokens in non-Roblox repo");
  rmSync(nonRbxDir, { recursive: true, force: true });

  const malformed = await runHook({ mode: "post-tool-use", adapter: claudeAdapter, stdinText: "{bad json" });
  ok(malformed.exitCode === 0 && malformed.stdout === "", "malformed stdin fails open with exit 0");

  const rbxDir = mkdtempSync(join(tmpdir(), "roblox-optimum-hooks-"));
  const sessionsDir = mkdtempSync(join(tmpdir(), "roblox-optimum-sessions-"));
  writeFileSync(join(rbxDir, "default.project.json"), "{}");
  const badFile = join(rbxDir, "Main.server.luau");
  writeFileSync(badFile, "wait(1)\n");

  const claudeSess = await runHook({
    mode: "session",
    adapter: claudeAdapter,
    stdinText: JSON.stringify({ cwd: rbxDir }),
  });
  const { skills } = loadPacks(PACKAGE_ROOT);
  ok(skills.every((skill) => SKILL_GUIDE.includes(skill.name)), "the session guide names every skill");
  ok(Buffer.byteLength(SKILL_GUIDE) <= 800, "the session guide stays under about 200 tokens");
  ok(claudeSess.exitCode === 0 && claudeSess.stdout.includes("eng-luau"), "SessionStart names the skills in a Roblox project");

  const claudeCompact = await runHook({
    mode: "compact",
    adapter: claudeAdapter,
    stdinText: JSON.stringify({ cwd: rbxDir }),
  });
  ok(JSON.parse(claudeCompact.stdout).hookSpecificOutput.additionalContext.includes("check_luau"), "Claude compact emits 2-line reload pointer");

  const claudePost = await runHook({
    mode: "post-tool-use",
    adapter: claudeAdapter,
    stdinText: JSON.stringify({ cwd: rbxDir, tool_name: "Write", tool_input: { file_path: badFile } }),
  });
  ok(
    claudePost.exitCode === 0 &&
      JSON.parse(claudePost.stdout).hookSpecificOutput.hookEventName === "PostToolUse" &&
      JSON.parse(claudePost.stdout).hookSpecificOutput.additionalContext.includes("wait()"),
    "Claude PostToolUse emits structured JSON additionalContext",
  );

  const claudeStudioExec = await runHook({
    mode: "post-tool-use",
    adapter: claudeAdapter,
    stdinText: JSON.stringify({
      cwd: rbxDir,
      tool_name: "mcp__Roblox_Studio__execute_luau",
      tool_input: { source: "-- // FUNCTIONS // --\nlocal function f() end\n-- // VARIABLES // --\nlocal x = 1" },
    }),
  });
  ok(claudeStudioExec.exitCode === 0 && claudeStudioExec.stdout === "", "Studio execute_luau probe passes when layout-only differs");

  const agPayload1 = { conversationId: "tab-A", workspacePaths: [rbxDir], toolCall: { name: "write_file", args: { Path: badFile } } };
  await runHook({ mode: "post-tool-use", adapter: antigravityAdapter, stdinText: JSON.stringify(agPayload1), sessionsDir });
  await runHook({ mode: "post-tool-use", adapter: antigravityAdapter, stdinText: JSON.stringify(agPayload1), sessionsDir });

  const agPre1 = await runHook({
    mode: "post-tool-use",
    adapter: antigravityAdapter,
    stdinText: JSON.stringify({ conversationId: "tab-A", workspacePaths: [rbxDir], invocationNum: 1 }),
    sessionsDir,
  });
  const agPre2 = await runHook({
    mode: "post-tool-use",
    adapter: antigravityAdapter,
    stdinText: JSON.stringify({ conversationId: "tab-A", workspacePaths: [rbxDir], invocationNum: 2 }),
    sessionsDir,
  });
  ok(
    JSON.parse(agPre1.stdout).injectSteps.length === 1 && agPre2.stdout === "{}",
    "Antigravity deduplicates identical findings by SHA-256 and drains once",
  );

  const agIde = await runHook({
    mode: "compact",
    adapter: antigravityAdapter,
    stdinText: JSON.stringify({ workspacePaths: [rbxDir], transcriptPath: `${rbxDir}/.gemini/antigravity-ide/t.jsonl` }),
    sessionsDir,
  });
  ok("systemMessage" in JSON.parse(agIde.stdout).injectSteps[0], "Antigravity emits non-deprecated systemMessage on IDE and App");

  const prevDisable = process.env.ROBLOX_OPTIMUM;
  process.env.ROBLOX_OPTIMUM = "off";
  const agPostDisabled = await runHook({
    mode: "post-tool-use",
    adapter: antigravityAdapter,
    stdinText: JSON.stringify({ conversationId: "tab-A", workspacePaths: [rbxDir], hookEventName: "PostToolUse", toolCall: { name: "write_file", args: { Path: badFile } } }),
    sessionsDir,
  });
  const agPreDisabled = await runHook({
    mode: "open-cloud",
    adapter: antigravityAdapter,
    stdinText: JSON.stringify({ conversationId: "tab-A", workspacePaths: [rbxDir], hookEventName: "PreToolUse", toolCall: { name: "call_mcp_tool", args: { ToolName: "open_cloud_invoke", Arguments: {} } } }),
    sessionsDir,
  });
  if (prevDisable === undefined) delete process.env.ROBLOX_OPTIMUM;
  else process.env.ROBLOX_OPTIMUM = prevDisable;
  ok(agPostDisabled.stdout === "{}" && JSON.parse(agPreDisabled.stdout).decision === "allow", "Antigravity disabled PostToolUse returns {} while PreToolUse returns allow");

  const stopWithoutReason = await runHook({
    mode: "post-tool-use",
    adapter: antigravityAdapter,
    stdinText: JSON.stringify({ conversationId: "tab-A", workspacePaths: [rbxDir], hookEventName: "Stop" }),
    sessionsDir,
  });
  ok(stopWithoutReason.stdout === "{}", "Antigravity Stop without terminationReason never falls through to PreInvocation");

  const studioNativeDir = mkdtempSync(join(tmpdir(), "roblox-optimum-studio-native-"));
  const studioNativeExec = await runHook({
    mode: "post-tool-use",
    adapter: claudeAdapter,
    stdinText: JSON.stringify({
      cwd: studioNativeDir,
      tool_name: "mcp__Roblox_Studio__execute_luau",
      tool_input: { source: "wait(1)" },
    }),
  });
  rmSync(studioNativeDir, { recursive: true, force: true });
  ok(JSON.parse(studioNativeExec.stdout).hookSpecificOutput.additionalContext.includes("task.wait()"), "Studio-native workspace without disk Luau files still checks execute_luau");

  const stopCont = await runHook({
    mode: "post-tool-use",
    adapter: antigravityAdapter,
    stdinText: JSON.stringify({ conversationId: "tab-A", workspacePaths: [rbxDir], terminationReason: "NO_TOOL_CALL", continuationActive: true }),
    sessionsDir,
  });
  ok(stopCont.stdout === "{}", "Antigravity Stop loop guard aborts when continuationActive is true");

  const stopFirst = await runHook({
    mode: "post-tool-use",
    adapter: antigravityAdapter,
    stdinText: JSON.stringify({ conversationId: "tab-A", workspacePaths: [rbxDir], terminationReason: "NO_TOOL_CALL", continuationActive: false }),
    sessionsDir,
  });
  const stopSecond = await runHook({
    mode: "post-tool-use",
    adapter: antigravityAdapter,
    stdinText: JSON.stringify({ conversationId: "tab-A", workspacePaths: [rbxDir], terminationReason: "NO_TOOL_CALL", continuationActive: false }),
    sessionsDir,
  });
  ok(
    JSON.parse(stopFirst.stdout).decision === "continue" && stopSecond.stdout === "{}",
    "Antigravity Stop continues once for unstopped findings then stops",
  );

  const staleFile = sessionQueuePath({ conversationId: "stale-tab" }, sessionsDir);
  writeFileSync(staleFile, "{}");
  const twoDaysAgo = new Date(Date.now() - 48 * 60 * 60 * 1000);
  utimesSync(staleFile, twoDaysAgo, twoDaysAgo);
  ok(cleanupStaleSessions(sessionsDir) >= 1, "24h stale session cleanup removes expired session files");

  rmSync(rbxDir, { recursive: true, force: true });
  rmSync(sessionsDir, { recursive: true, force: true });

  ok(
    ADAPTER_IDS.includes("claude-code") &&
      ADAPTER_IDS.includes("antigravity") &&
      ADAPTER_IDS.includes("codex") &&
      ADAPTER_IDS.includes("opencode") &&
      ADAPTER_IDS.includes("portable") &&
      ADAPTERS.every((a) => typeof a.compile === "function") &&
      getAdapter("antigravity") === antigravityAdapter,
    "adapter registry auto-discovers all five Tier-1/Tier-2 adapters",
  );
  ok(buildPacks({ check: true }).drifted.length === 0, "build-packs artifacts are up to date");
  ok(syncRules({ check: true }).drifted.length === 0, "sync-rules files are up to date");

  const agAgent = transformAgent(readFileSync(join(PACKAGE_ROOT, "packs", "engineering", "agents", "auditor.md"), "utf8"));
  ok(
    agAgent.includes("model: pro") &&
      agAgent.includes("inheritMcp: false") &&
      !agAgent.includes("run_command") &&
      !agAgent.includes("CLAUDE_PLUGIN_ROOT"),
    "Antigravity subagent transform keeps read-only tools and no inherited MCP servers",
  );

  const fallbackDir = mkdtempSync(join(tmpdir(), "roblox-optimum-sync-"));
  const offlineRes = await syncCurrency(fallbackDir);
  ok(offlineRes.fallback === true && offlineRes.engineVersion === "builtin", "currency sync falls back cleanly when offline");
  rmSync(fallbackDir, { recursive: true, force: true });

  const mockDump = {
    Classes: [
      {
        Name: "CustomService",
        Tags: ["Service"],
        Members: [
          { MemberType: "Function", Name: "FetchLegacyWidgetAsync", Tags: ["Deprecated", { PreferredDescriptorName: "FetchModernWidgetAsync" }] },
          { MemberType: "Function", Name: "FetchModernWidgetAsync" },
        ],
      },
    ],
  };
  const extracted = extractUnambiguousDeprecations(mockDump);
  ok(extracted.length === 1 && extracted[0].name === "CustomService:FetchLegacyWidgetAsync()", "extractUnambiguousDeprecations parses API dump cleanly");

  const prevLen = DEPRECATED.length;
  const addedOverlay = applyOverlay({ deprecated: extracted });
  const caughtDynamic = inspect("CustomService:FetchLegacyWidgetAsync()").some((p) => p.includes("CustomService:FetchModernWidgetAsync()"));
  DEPRECATED.length = prevLen;
  delete EXPLANATIONS["CustomService:FetchLegacyWidgetAsync()"];
  ok(addedOverlay === 1 && caughtDynamic, "applyOverlay merges dynamic deprecations safely");

  ok(releaseVersion("0.743.0.7431133") === "0.743.0.7431133" && releaseVersion("bad text") === "unknown", "releaseVersion sanitizes third-party strings");
  const atomicDir = mkdtempSync(join(tmpdir(), "roblox-optimum-atomic-"));
  const atomicFile = join(atomicDir, "overlay.json");
  writeAtomic(atomicFile, "second\n");
  ok(readFileSync(atomicFile, "utf8") === "second\n" && readdirSync(atomicDir).length === 1, "writeAtomic replaces cleanly without temp residue");
  ok(!attemptedRecently(atomicDir), "fresh cache allows background sync");
  rmSync(atomicDir, { recursive: true, force: true });

  const batchDir = mkdtempSync(join(tmpdir(), "roblox-optimum-batch-"));
  writeFileSync(join(batchDir, "a.server.luau"), 'local M = game:GetService("MarketplaceService")\nM.ProcessReceipt = function() end\n');
  writeFileSync(join(batchDir, "b.server.luau"), 'local M = game:GetService("MarketplaceService")\nM.ProcessReceipt = function() end\n');
  const batchRes = checkBatch([batchDir]);
  rmSync(batchDir, { recursive: true, force: true });
  ok(batchRes.length === 2 && batchRes.every((r) => r.problems.some((p) => p.includes("ProcessReceipt"))), "checkBatch catches duplicate ProcessReceipt");

  const cliHelp = spawnSync(process.execPath, [CLI_SCRIPT, "--help"], { encoding: "utf8" });
  ok(cliHelp.status === 0 && cliHelp.stdout.includes("roblox-optimum --check"), "CLI --help exits 0");

  for (const [label, passed] of checks) await t.test(label, () => assert.ok(passed));
});
