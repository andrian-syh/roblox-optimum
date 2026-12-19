/**
 * Production edge-case suite verifying all 12 runtime safeguards across currency sync,
 * parallel sessions, loop guards, Windows CRLF paths, non-Roblox silence, lexer, and pipes.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import antigravityAdapter from "../scripts/lib/adapters/antigravity.mjs";
import claudeAdapter from "../scripts/lib/adapters/claude-code.mjs";
import { attemptedRecently, releaseVersion, syncCurrency, writeAtomic } from "../scripts/lib/core/currency-sync.mjs";
import {
  cleanupStaleSessions,
  drainSessionPending,
  queueSessionReports,
  runHook,
  sessionQueuePath,
  targetsFromPayload,
} from "../scripts/lib/core/hooks-handler.mjs";
import { loadPacks } from "../scripts/lib/core/pack-loader.mjs";
import { canonicalPath, isRobloxProject, normalizePath, PACKAGE_ROOT } from "../scripts/lib/core/project.mjs";
import { checkBatch, checkFile, inspect, inspectHazardsOnly, MAX_SYNC_FILE_BYTES } from "../scripts/lib/validators/luau.mjs";
import { checkAssetSpec } from "../scripts/lib/validators/ugc-assets.mjs";
import { checkUiSpec } from "../scripts/lib/validators/ui-a11y.mjs";

test("Edge case 1: offline timeout and atomic currency sync fall back safely", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ro-ec1-"));
  try {
    const cachedOverlay = {
      engineVersion: "0.740.0.1",
      luauVersion: "0.690",
      syncedAt: "2026-12-01",
      deprecated: [],
    };
    writeAtomic(join(dir, "currency-overlay.json"), JSON.stringify(cachedOverlay));
    assert.equal(readdirSync(dir).length, 1);

    const res = await syncCurrency(dir, { timeoutMs: 1 });
    assert.equal(res.fallback, true);
    assert.equal(res.engineVersion, "0.740.0.1");
    assert.equal(releaseVersion("0.745.0.12"), "0.745.0.12");
    assert.equal(releaseVersion("bad<script>"), "unknown");
    assert.equal(attemptedRecently(dir), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("Edge case 2: parallel multi-session isolation and 24h TTL cleanup", () => {
  const sessionsDir = mkdtempSync(join(tmpdir(), "ro-ec2-"));
  try {
    const pA = { conversationId: "tab-alpha" };
    const pB = { conversationId: "tab-beta" };
    queueSessionReports(pA, ["src/A.luau"], [{ path: "src/A.luau", problems: ["Line 1: wait()"] }], sessionsDir);
    queueSessionReports(pB, ["src/B.luau"], [{ path: "src/B.luau", problems: ["Line 2: spawn()"] }], sessionsDir);

    const drainedA = drainSessionPending(pA, sessionsDir);
    assert.equal(drainedA.length, 1);
    assert.match(drainedA[0], /src\/A\.luau/);
    assert.equal(drainSessionPending(pB, sessionsDir).length, 1);

    const oldFile = sessionQueuePath({ conversationId: "expired-tab" }, sessionsDir);
    writeFileSync(oldFile, "{}");
    const past = new Date(Date.now() - 25 * 60 * 60 * 1000);
    utimesSync(oldFile, past, past);

    const removed = cleanupStaleSessions(sessionsDir);
    assert.equal(removed, 1);
    assert.equal(existsSync(oldFile), false);
    assert.equal(existsSync(sessionQueuePath(pA, sessionsDir)), true);
  } finally {
    rmSync(sessionsDir, { recursive: true, force: true });
  }
});

test("Edge case 3: SHA-256 deduplication and Antigravity Stop loop guards", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ro-ec3-"));
  const sessionsDir = mkdtempSync(join(tmpdir(), "ro-ec3-sess-"));
  try {
    writeFileSync(join(dir, "default.project.json"), "{}");
    const badFile = join(dir, "Loop.server.luau");
    writeFileSync(badFile, "wait(1)\n");

    const post = JSON.stringify({
      conversationId: "dedupe-tab",
      workspacePaths: [dir],
      hookEventName: "PostToolUse",
      toolCall: { name: "write_file", args: { Path: badFile } },
    });
    await runHook({ mode: "post-tool-use", adapter: antigravityAdapter, stdinText: post, sessionsDir });
    await runHook({ mode: "post-tool-use", adapter: antigravityAdapter, stdinText: post, sessionsDir });

    const pre = await runHook({
      mode: "post-tool-use",
      adapter: antigravityAdapter,
      stdinText: JSON.stringify({ conversationId: "dedupe-tab", workspacePaths: [dir], hookEventName: "PreInvocation" }),
      sessionsDir,
    });
    assert.equal(JSON.parse(pre.stdout).injectSteps.length, 1);

    const stopOtherReason = await runHook({
      mode: "post-tool-use",
      adapter: antigravityAdapter,
      stdinText: JSON.stringify({
        conversationId: "dedupe-tab",
        workspacePaths: [dir],
        hookEventName: "Stop",
        terminationReason: "MAX_TURNS",
        continuationActive: false,
      }),
      sessionsDir,
    });
    assert.equal(stopOtherReason.stdout, "{}");

    const stopCont = await runHook({
      mode: "post-tool-use",
      adapter: antigravityAdapter,
      stdinText: JSON.stringify({
        conversationId: "dedupe-tab",
        workspacePaths: [dir],
        hookEventName: "Stop",
        terminationReason: "NO_TOOL_CALL",
        continuationActive: true,
      }),
      sessionsDir,
    });
    assert.equal(stopCont.stdout, "{}");

    const stopFirst = await runHook({
      mode: "post-tool-use",
      adapter: antigravityAdapter,
      stdinText: JSON.stringify({
        conversationId: "dedupe-tab",
        workspacePaths: [dir],
        hookEventName: "Stop",
        terminationReason: "NO_TOOL_CALL",
        continuationActive: false,
      }),
      sessionsDir,
    });
    assert.equal(JSON.parse(stopFirst.stdout).decision, "continue");

    const stopSecond = await runHook({
      mode: "post-tool-use",
      adapter: antigravityAdapter,
      stdinText: JSON.stringify({
        conversationId: "dedupe-tab",
        workspacePaths: [dir],
        hookEventName: "Stop",
        terminationReason: "NO_TOOL_CALL",
        continuationActive: false,
      }),
      sessionsDir,
    });
    assert.equal(stopSecond.stdout, "{}");
  } finally {
    rmSync(dir, { recursive: true, force: true });
    rmSync(sessionsDir, { recursive: true, force: true });
  }
});

test("Edge case 4: Windows paths with spaces, backslash normalization, and CRLF line endings", () => {
  assert.equal(normalizePath("C:\\My Game\\src\\Shop Handler.server.luau\\"), "C:/My Game/src/Shop Handler.server.luau");
  assert.equal(canonicalPath(join(PACKAGE_ROOT, "scripts", "..", "package.json")), canonicalPath(join(PACKAGE_ROOT, "package.json")));

  const targets = targetsFromPayload({
    cwd: "C:\\My Game",
    tool_input: { file_path: "src\\Combat System\\Hit Handler.server.luau" },
  });
  assert.equal(targets.length, 1);
  assert.ok(targets[0].endsWith("Hit Handler.server.luau"));

  const crlfSource = "-- // VARIABLES // --\r\nlocal a = 1\r\n\r\n-- // INITIALIZATION // --\r\nwait(1)\r\n";
  const findings = inspect(crlfSource);
  assert.equal(findings.length, 1);
  assert.match(findings[0], /^Line 5:/);
});

test("Edge case 5: non-Roblox .lua repositories (Neovim, Love2D, Redis) stay completely silent", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ro-ec5-nonroblox-"));
  try {
    const nvim = join(dir, "init.lua");
    const love = join(dir, "main.lua");
    const redis = join(dir, "rate_limit.lua");
    writeFileSync(nvim, 'vim.keymap.set("n", "<leader>w", function() wait(1) end)\n');
    writeFileSync(love, "function love.draw()\n\twait(1)\nend\n");
    writeFileSync(redis, 'return redis.call("GET", KEYS[1])\n');

    assert.equal(isRobloxProject(dir), false);
    assert.equal(checkFile(nvim).status, "not-roblox");
    assert.equal(checkFile(love).status, "not-roblox");
    assert.equal(checkFile(redis).status, "not-roblox");

    for (const mode of ["session", "compact", "post-tool-use"]) {
      const reply = await runHook({
        mode,
        adapter: claudeAdapter,
        stdinText: JSON.stringify({ cwd: dir, tool_name: "Write", tool_input: { file_path: nvim } }),
      });
      assert.equal(reply.exitCode, 0);
      assert.equal(reply.stdout, "");
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("Edge case 6: absent optional connectors fall back cleanly with safe LSP config", () => {
  const lsp = JSON.parse(readFileSync(join(PACKAGE_ROOT, ".lsp.json"), "utf8"));
  assert.equal("enabled" in lsp.luau, false);
  assert.equal(lsp.luau.restartOnCrash, false);
  assert.equal(lsp.luau.maxRestarts, 0);

  const dir = mkdtempSync(join(tmpdir(), "ro-ec6-"));
  try {
    const file = join(dir, "Shop.server.luau");
    writeFileSync(file, "wait(1)\n");
    assert.equal(checkBatch([dir]).length, 1);
    assert.equal(checkAssetSpec({ kind: "accessory", triangles: 3200, scaleUnit: "stud", textureSize: 1024 }).clean, true);
    assert.equal(checkUiSpec({ platform: "mobile", width: 48, height: 48, contrastRatio: 4.5 }).clean, true);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("Edge case 7: execute_luau lenient hazard mode vs multi_edit strict layout mode", () => {
  const layoutOnlyIssue = "-- // FUNCTIONS // --\nlocal function f() end\n-- // VARIABLES // --\nlocal x = 1\n";
  assert.equal(inspectHazardsOnly(layoutOnlyIssue).length, 0);
  assert.ok(inspect(layoutOnlyIssue).some((p) => p.includes("Section order is wrong")));
  assert.ok(inspectHazardsOnly("wait(1)\nRemoteEvent:FireClient(p)").some((p) => p.includes("task.wait()")));
});

test("Edge case 8: long bracket comments, backtick interpolation, vendor trees, and >1 MiB skip", () => {
  const code = [
    "--[===[",
    "wait(1)",
    "spawn(function() end)",
    "]===]",
    "local msg = `literal wait(1) text`",
    'local cont = "abc\\z',
    '  wait(1)"',
    "print(`{wait(1)}`)",
  ].join("\n");
  const findings = inspect(code);
  assert.equal(findings.length, 1);
  assert.match(findings[0], /^Line 8:/);

  for (const vendor of ["Packages", "DevPackages", "ServerPackages", "_Index", "node_modules", "dist"]) {
    assert.equal(checkFile(join("proj", vendor, "Lib.luau")).status, "vendored");
  }

  const bigDir = mkdtempSync(join(tmpdir(), "ro-ec8-big-"));
  try {
    const bigFile = join(bigDir, "Generated.luau");
    writeFileSync(bigFile, "wait(1)\n".repeat(Math.ceil((MAX_SYNC_FILE_BYTES + 64) / 8)));
    assert.equal(checkFile(bigFile).status, "too-large");
  } finally {
    rmSync(bigDir, { recursive: true, force: true });
  }
});

test("Edge case 9: malformed stdin JSON fails open and EPIPE exits cleanly", async () => {
  for (const bad of ["{not json", "[]", "null", ""]) {
    const reply = await runHook({ mode: "post-tool-use", adapter: claudeAdapter, stdinText: bad });
    assert.equal(reply.exitCode, 0);
    assert.equal(reply.stdout, "");
  }

  const probeScript = [
    "import { guardStdoutPipe } from './scripts/lib/core/hooks-handler.mjs';",
    "guardStdoutPipe();",
    "const err = Object.assign(new Error('broken pipe'), { code: 'EPIPE' });",
    "process.stdout.emit('error', err);",
  ].join(" ");
  const child = spawnSync(process.execPath, ["--input-type=module", "-e", probeScript], {
    cwd: PACKAGE_ROOT,
    encoding: "utf8",
  });
  assert.equal(child.status, 0);
});

test("Edge case 10: Antigravity App vs IDE vs Claude Code payload adaptation", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ro-ec10-"));
  const sessionsDir = mkdtempSync(join(tmpdir(), "ro-ec10-sess-"));
  try {
    writeFileSync(join(dir, "default.project.json"), "{}");
    const target = join(dir, "Adapt.server.luau");
    writeFileSync(target, "wait(1)\n");

    await runHook({
      mode: "post-tool-use",
      adapter: antigravityAdapter,
      stdinText: JSON.stringify({
        conversationId: "app-vs-ide",
        workspacePaths: [dir],
        transcriptPath: `${dir}/.gemini/antigravity-ide/t.jsonl`,
        hookEventName: "PostToolUse",
        toolCall: { name: "replace_file_content", args: { TargetFile: target } },
      }),
      sessionsDir,
    });
    const agPre = await runHook({
      mode: "post-tool-use",
      adapter: antigravityAdapter,
      stdinText: JSON.stringify({ conversationId: "app-vs-ide", workspacePaths: [dir], hookEventName: "PreInvocation" }),
      sessionsDir,
    });
    assert.ok("systemMessage" in JSON.parse(agPre.stdout).injectSteps[0]);

    const ccPost = await runHook({
      mode: "post-tool-use",
      adapter: claudeAdapter,
      stdinText: JSON.stringify({ cwd: dir, tool_name: "Write", tool_input: { file_path: target } }),
    });
    assert.ok("additionalContext" in JSON.parse(ccPost.stdout).hookSpecificOutput);
  } finally {
    rmSync(dir, { recursive: true, force: true });
    rmSync(sessionsDir, { recursive: true, force: true });
  }
});

test("Edge case 11: multilingual trigger coverage and Connected skills cross-role routing", () => {
  const catalog = loadPacks(PACKAGE_ROOT);
  const uris = new Set(catalog.skills.map((s) => s.uri));
  const multilingual = /\b(?:cara|kenapa|buatkan|bagaimana|atur|tolong|pakai|gunakan)\b|[^\x00-\x7F]/i;

  for (const skill of catalog.skills) {
    assert.ok(skill.description.length <= 922, `${skill.name}: description exceeds 922 chars`);
    assert.ok(skill.body.includes("## Connected skills"), `${skill.name}: missing Connected skills`);
    const links = [...skill.body.matchAll(/skill:\/\/roblox-optimum\/[a-z0-9-]+\/[a-z0-9-]+/g)].map((m) => m[0]);
    assert.ok(links.length >= 2);
    for (const uri of links) assert.ok(uris.has(uri));

    const queries = JSON.parse(readFileSync(join(skill.dir, "evals", "trigger-queries.json"), "utf8"));
    assert.ok(
      queries.some((q) => q.should_trigger === true && multilingual.test(q.query)),
      `${skill.name}: missing multilingual positive trigger query`,
    );
  }
});

test("Edge case 12: five-ecosystem manifest isolation and pack exclusion boundaries", () => {
  const rootManifest = JSON.parse(readFileSync(join(PACKAGE_ROOT, "plugin.json"), "utf8"));
  const agyManifest = JSON.parse(readFileSync(join(PACKAGE_ROOT, ".antigravity-plugin", "plugin.json"), "utf8"));
  const ccManifest = JSON.parse(readFileSync(join(PACKAGE_ROOT, ".claude-plugin", "plugin.json"), "utf8"));
  const codexMarket = JSON.parse(readFileSync(join(PACKAGE_ROOT, ".agents", "plugins", "marketplace.json"), "utf8"));
  const codexHooks = JSON.parse(readFileSync(join(PACKAGE_ROOT, "hooks", "codex-hooks.json"), "utf8"));
  const pkg = JSON.parse(readFileSync(join(PACKAGE_ROOT, "package.json"), "utf8"));

  assert.equal(rootManifest.$schema, "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json");
  assert.equal("mcpServers" in rootManifest, false);
  assert.equal("userConfig" in rootManifest, false);
  assert.equal("suggestedPrompts" in rootManifest, false);
  assert.equal(rootManifest.extensions?.["com.openai"]?.hooks, "./hooks/codex-hooks.json");
  assert.equal(codexMarket.plugins[0].source.path, "./");
  assert.ok(Array.isArray(codexHooks.hooks.PostToolUse));

  assert.equal(agyManifest.$schema, "https://antigravity.google/schemas/v1/plugin.json");
  assert.equal("mcpServers" in agyManifest, false);
  assert.equal("userConfig" in agyManifest, false);
  assert.equal(agyManifest.license, "MIT");
  assert.ok(Array.isArray(agyManifest.keywords) && agyManifest.keywords.length > 0);

  const ccMcp = JSON.parse(readFileSync(join(PACKAGE_ROOT, ".mcp.json"), "utf8"));
  assert.equal("$schema" in ccManifest, false);
  assert.equal("suggestedPrompts" in ccManifest, false);
  assert.equal("mcpServers" in ccManifest, false);
  assert.ok("userConfig" in ccManifest && "network" in ccManifest);
  assert.ok("mcpServers" in ccMcp);

  assert.equal(existsSync(join(PACKAGE_ROOT, "bin")), false);
  assert.ok(pkg.files.includes("!skills/*/evals"));
  assert.ok(pkg.files.includes("!packs/*/skills/*/evals"));
  assert.ok(pkg.files.includes(".agents/"));
  assert.ok(pkg.files.includes("scripts/opencode-plugin.mjs"));
  assert.equal(pkg.exports["./server"], "./scripts/opencode-plugin.mjs");
  assert.equal(pkg.exports["."], "./scripts/roblox-optimum.mjs");
  assert.equal(existsSync(join(PACKAGE_ROOT, "scripts", "opencode-plugin.mjs")), true);
});
