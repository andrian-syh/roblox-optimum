/**
 * Open Cloud validator tests: endpoint tiering (including Analytics Query, Experience Events,
 * and Creator Store), devUniverse scoping, and Claude Code / Antigravity hook outputs.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { ADAPTERS } from "../scripts/lib/adapters/registry.mjs";
import { blocksCall, runHook } from "../scripts/lib/core/hooks-handler.mjs";

import { CLI_SCRIPT } from "../scripts/lib/core/project.mjs";
import { classify, decide, devUniverses, universeOf } from "../scripts/lib/validators/open-cloud.mjs";

const TIERS = [
  ["GET", "/cloud/v2/universes/1/data-stores", "R"],
  ["POST", "/analytics-query-api/v1/universes/1/metrics", "R"],
  ["POST", "/analytics-query-api/v1/universes/1/dimension-values", "R"],
  ["POST", "/cloud/v2/universes/1/analytics-metrics:query", "R"],
  ["POST", "/analytics-benchmark/v1/universes/1/benchmarks", "R"],
  ["POST", "/creator-configs-public-api/v1/experimentation/universes/1/experiments:calculateMde", "R"],
  ["GET", "/cloud/v2/universes/1/experience-events", "R"],
  ["POST", "/cloud/v2/universes/1/experience-events", "W"],
  ["PATCH", "/cloud/v2/universes/1/experience-events/ev-1", "W"],
  ["POST", "/cloud/v2/universes/1/experience-events/ev-1:publish", "X"],
  ["GET", "/cloud/v2/creator-store-products/123", "R"],
  ["PATCH", "/cloud/v2/creator-store-products/123", "X"],
  ["POST", "/server-management/v1/universes/1/restarts", "X"],
  ["POST", "/matchmaking-api/v1/game-instances/shutdown", "X"],
  ["POST", "/creator-configs-public-api/v1/configs/universes/1/repositories/r/publish", "X"],
  ["POST", "/creator-configs-public-api/v1/configs/universes/1/repositories/JourneysConfig/publish", "W"],
  ["POST", "/creator-configs-public-api/v1/experimentation/universes/1/experiments/e:start", "X"],
  ["GET", "/cloud/v2/universes/1/memory-store/queues/q/items:read", "W"],
  ["POST", "/cloud/v2/universes/1/memory-store/queues/q/items:discard", "X"],
  ["POST", "/cloud/v2/universes/1/memory-store/queues/q/items", "W"],
  ["POST", "/cloud/v2/groups/7/memberships/m:assignRole", "deny"],
  ["POST", "/service-efficiency-api/v1/payments/users", "deny"],
  ["POST", "/cloud/v2/universes/1/data-stores/d/entries?id=user:searchLog", "W"],
  ["POST", "/cloud/v2/universes/1/data-stores/d/entries/x:query/y", "W"],
  ["POST", "/datastores/v1/universes/1/standard-datastores/datastore/entries/entry", "W"],
  ["POST", "/cloud/v2/universes/1/memory-stores/sorted-maps/m/items/flush-x", "W"],
  ["PATCH", "/cloud/v2/universes/1/memory-store/hash-maps/h/items/k", "W"],
  ["POST", "/cloud/v2/universes/1/memory-store/hash-maps/h/items:batchGet", "R"],
  ["DELETE", "/cloud/v2/universes/1/memory-store/hash-maps/h/items/k", "X"],
  ["POST", "/cloud/v2/users/5/notifications", "X"],
  ["POST", "/messaging-service/v1/universes/1/topics/t", "X"],
  ["POST", "/cloud/v2/universes/1/places/2/instances/root/operations/x", "W"],
  ["POST", "/assets/v1/assets", "X"],
  ["POST", "/assets/v1/assets:multipartUpload", "X"],
  ["POST", "/assets/v1/assets/1:multipartUpload", "W"],
  ["GET", "/game-runtime/v1/universes/1/places/2/game-servers/j/tasks/t/logs", "R"],
  ["POST", "/game-runtime/v1/universes/1/places/2/game-servers/j/tasks", "X"],
  ["PATCH", "/assets/v1/assets/1", "W"],
  ["POST", "/toolbox-service/v1/saves:bulkDelete", "X"],
  ["POST", "/toolbox-service/v1/saves", "X"],
  ["POST", "/toolbox-service/v2/assets:search", "R"],
  ["POST", "/toolbox-service/../assets/v1/assets", "X"],
  ["POST", "/ads-management/v1/campaigns", "deny"],
  ["PATCH", "/ads-management/v1/campaigns/1", "deny"],
  ["POST", "/v2/sponsored-campaigns/create", "deny"],
  ["POST", "/v2/sponsored-games/create", "deny"],
  ["GET", "/v2/sponsored-games", "R"],
  ["POST", "/universe-session-metadata-service/v1/universes/1/play-sessions/query", "R"],
  ["POST", "/universe-analytics-insights/v2/universes/1/insights/metrics-summary", "R"],
  ["POST", "/ads-management/v1/performance-estimates", "R"],
  ["POST", "/ads-management/v1/campaigns:validate", "R"],
  ["POST", "/creator-asset-tooling-api/v1/dependencies", "R"],
  ["POST", "/creator-asset-tooling-api/v1/deep-copy", "X"],
  ["POST", "/legacy-localization-tables/v1/localization-table/tables/t/entries/translation-history", "R"],
  ["POST", "/legacy-game-internationalization/v1/name-description/games/translation-history", "R"],
  ["PATCH", "/legacy-localization-tables/v1/localization-table/tables/t", "W"],
  ["PUT", "/log-attribute-http-service/v1/universe-regexes/5/reorder", "W"],
  ["DELETE", "/log-attribute-http-service/v1/universe-regexes/5", "X"],
  ["POST", "/analytics-custom-dashboards/v1/universes/1/custom-dashboards", "W"],
  ["POST", "/analytics-custom-dashboards/v1/universes/1/custom-dashboards/d/delete", "X"],
  ["POST", "/creator-configs-public-api/v1/experimentation/universes/1/experiments", "W"],
  ["PATCH", "/legacy-badges/v1/badges/9", "W"],
  ["POST", "/legacy-badges/v1/universes/1/badges", "X"],
  ["POST", "/cloud/v2/universes/1/data-stores:snapshot", "W"],
  ["POST", "/place-version-history-api/v1/2/version/3/notes", "W"],
  ["POST", "/core-content/v1/transaction/1", "deny"],
  ["PUT", "/service-efficiency-api/v1/accounts/users/5", "deny"],
  ["DELETE", "/service-efficiency-api/v1/payment_profiles/users/5", "deny"],
  ["GET", "/service-efficiency-api/v1/bills/users/5", "R"],
  ["POST", "/ownership-transfer/v1/transfers/cancel", "deny"],
  ["POST", "/ads-management/v1/campaigns:batchGetStatus", "R"],
  ["POST", "/cloud/v2/universes/1/memory-store%3Aflush", "deny"],
  ["POST", "/cloud/v2/universes/1/memory-store:flush/", "deny"],
  ["POST", "/cloud/v2/universes/1/memory-store:flush#x", "deny"],
  ["POST", "https://apis.roblox.com/cloud/v2/universes/1:publishMessage", "X"],
  ["GET", "//evil.example/x", "X"],
  ["GET", "/a%zz", "X"],
  ["PATCH", "/cloud/v2/universes/1/data-stores/S/entries/k", "W"],
  ["POST", "/cloud/v2/universes/1:publishMessage", "X"],
  ["POST", "/cloud/v2/universes/1/user-restrictions/9", "X"],
  ["PATCH", "/developer-products/v2/universes/1/developer-products/3", "X"],
  ["DELETE", "/cloud/v2/universes/1/data-stores/S/entries/k", "X"],
  ["POST", "/cloud/v2/universes/1/some-new-thing", "X"],
  ["POST", "/cloud/v2/universes/1/memory-store:flush", "deny"],
  ["PATCH", "/cloud/v2/universes/1/secrets/s", "deny"],
];

test("each call lands in its tier, and an unknown write fails closed", () => {
  for (const [method, path, tier] of TIERS) {
    assert.equal(classify(method, path).tier, tier, `${method} ${path}`);
  }
  const files = [{ name: "fileContent", path: "a.fbx" }];
  assert.equal(classify("PATCH", "/assets/v1/assets/1", { files }).tier, "X");
  assert.equal(classify("GET", "/assets/v1/assets/1", { files }).tier, "X");
  assert.equal(classify("PATCH", "/assets/v1/assets/1", { files: { a: "x.png" } }).tier, "X");
  assert.equal(classify("GET", "/cloud/v2/universes/1", { scopes: "universe:write" }).tier, "X");
  assert.equal(classify("GET", "/cloud/v2/universes/1", { scopes: ["memory-store.queue:dequeue"] }).tier, "W");
  assert.equal(classify("POST", "/x:search", { scopes: ["universe:write"] }).tier, "X");
  for (const scope of ["game-pass:read", "developer-product:read", "ad.campaign:read", "universe.secret:read", "universe.place.luau-execution-session:read"]) {
    assert.equal(classify("GET", "/cloud/v2/universes/1", { scopes: [scope] }).tier, "R", scope);
  }
  assert.equal(classify("GET", "/cloud/v2/universes/1", { scopes: ["game-pass:write"] }).tier, "X");
  for (const joined of ["game-pass:write game-pass:read", "universe:write,universe:read", "game-pass:read-write"]) {
    assert.equal(classify("GET", "/cloud/v2/universes/1", { scopes: [joined] }).tier, "X", joined);
  }
  assert.equal(classify("GET", "/cloud/v2/universes/1", { scopes: ["memory-store.queue:dequeue universe:read"] }).tier, "W");
  for (const unknown of ["/assets/v1/assets:bulkCreate", "/assets/v1/assetsx"]) assert.equal(classify("POST", unknown).tier, "X", unknown);
  for (const update of ["/assets/v1/assets/1", "/assets/v1/assets/1/versions:rollback", "/assets/v1/assets/1:archive"]) {
    assert.equal(classify("POST", update).tier, "W", update);
  }
  assert.match(classify("PATCH", "/cloud/v2/creator-store-products/1").reason, /Creator Store/);
  assert.equal(classify("PATCH", "/legacy-badges/v1/badges/9", { scopes: ["legacy-universe.badge:manage-and-spend-robux"] }).tier, "X");
  assert.match(classify("POST", "/matchmaking-api/v1/game-instances/shutdown").reason, /shuts down/);
  assert.equal(classify("POST", "/x:search", { scopes: ["universe:publish"] }).tier, "X");
  assert.match(classify("POST", "/game-runtime/v1/universes/1/places/2/versions/3/game-servers").reason, /Team Test/);
  assert.equal(classify("POST", "/cloud/v2/universes/1:publishMessage", { scopes: ["universe:read"] }).tier, "X");
  assert.doesNotMatch(classify("POST", "/legacy-badges/v1/badges/1").reason, /never grants/);
  assert.match(classify("POST", "/analytics-alert-control-plane/v1/alerts").reason, /never grants/);
  assert.match(classify("POST", "/cloud/v2/universes/1/made-up-thing").reason, /openapi\.json/);
  assert.match(classify("PATCH", "/cloud/v2/universes/1/data-stores/S/entries/k").reason, /execute_luau/);
  assert.equal(universeOf("/CLOUD/V2/UNIVERSES/123/x"), "123");
});

test("a documented call names its effect instead of being called unknown", () => {
  for (const [method, path, effect] of [
    ["POST", "/legacy-badges/v1/universes/1/badges", /charge/],
    ["POST", "/game-passes/v1/game-passes/4:revokeOwnership", /away from a player/],
    ["POST", "/legacy-develop/v1/universes/1/deactivate", /opens or closes/],
    ["POST", "/webhook-configuration/v1/universes/1/webhooks", /outside URL/],
    ["POST", "/virtual-events/v3/universes/1/game-events", /event players can see/],
    ["PATCH", "/cloud/v2/universes/1", /live game/],
    ["POST", "/legacy-localization-tables/v1/autolocalization/games/1/autolocalizationtable", /creates it/],
    ["PATCH", "/cloud/v2/universes/1/places/2", /live game/],
    ["PATCH", "/legacy-game-internationalization/v1/name-description/games/1", /game page/],
    ["POST", "/assets/v1/operations/o:multipartUploadComplete", /permanent/],
  ]) {
    const { tier, reason } = classify(method, path);
    assert.equal(tier, "X", path);
    assert.match(reason, effect, path);
  }
});

test("a universe counts as dev only when the project lists it", () => {
  const root = mkdtempSync(join(tmpdir(), "ro-oc-"));
  try {
    const input = { method: "POST", endpoint: "/cloud/v2/universes/42:publishMessage" };
    assert.match(decide(input, root).reason, /treated as production/);

    writeFileSync(join(root, ".roblox-optimum.json"), JSON.stringify({ openCloud: { devUniverses: [42] } }));
    assert.match(decide(input, root).reason, /dev universe 42/);
    assert.equal(decide({ method: "GET", endpoint: "/cloud/v2/universes/42" }, root), undefined);
    assert.match(decide(undefined, root).reason, /no readable method/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("the hook asks before a write, denies break-glass, and stays silent on a read", () => {
  const runClaude = (tool_input) =>
    spawnSync(process.execPath, [CLI_SCRIPT, "--open-cloud", "--hook", "claude-code"], {
      input: JSON.stringify({ cwd: tmpdir(), tool_input }),
      encoding: "utf8",
    });

  const read = runClaude({ method: "GET", endpoint: "/cloud/v2/universes/1" });
  assert.equal(read.status, 0);
  assert.equal(read.stdout, "");

  const ask = JSON.parse(runClaude({ method: "POST", endpoint: "/cloud/v2/universes/1:publishMessage" }).stdout);
  assert.equal(ask.hookSpecificOutput.permissionDecision, "ask");

  const deny = JSON.parse(runClaude({ method: "POST", endpoint: "/cloud/v2/universes/1/memory-store:flush" }).stdout);
  assert.equal(deny.hookSpecificOutput.permissionDecision, "deny");

  const runAg = (ToolName, Arguments) =>
    JSON.parse(
      spawnSync(process.execPath, [CLI_SCRIPT, "--open-cloud", "--hook", "antigravity"], {
        input: JSON.stringify({ workspacePaths: [tmpdir()], toolCall: { name: "call_mcp_tool", args: { ToolName, Arguments } } }),
        encoding: "utf8",
      }).stdout,
    );

  assert.equal(runAg("check_luau", {}).decision, "allow");
  assert.equal(runAg("send_message", { to: "someone" }).decision, "allow", "defer to Antigravity's own checks, never auto_approve");
  assert.equal(runAg("open_cloud_invoke", { method: "GET", endpoint: "/cloud/v2/universes/1" }).decision, "allow");
  assert.equal(runAg("open_cloud_invoke", { method: "PATCH", endpoint: "/cloud/v2/universes/1/data-stores/S/entries/k" }).decision, "force_ask");
  assert.equal(runAg("open_cloud_invoke", { method: "POST", endpoint: "/cloud/v2/universes/1:publishMessage" }).decision, "force_ask");
  assert.equal(runAg("open_cloud_invoke", { method: "POST", endpoint: "/cloud/v2/universes/1/memory-store:flush" }).decision, "deny");

  const runAgEager = (name, args) =>
    JSON.parse(
      spawnSync(process.execPath, [CLI_SCRIPT, "--open-cloud", "--hook", "antigravity"], {
        input: JSON.stringify({ workspacePaths: [tmpdir()], toolCall: { name, args } }),
        encoding: "utf8",
      }).stdout,
    );
  assert.equal(runAgEager("mcp_Roblox_Studio_open_cloud_invoke", { method: "POST", endpoint: "/cloud/v2/universes/1:publishMessage" }).decision, "force_ask");
  assert.equal(runAgEager("mcp_Roblox_Studio_open_cloud_invoke", { method: "GET", endpoint: "/cloud/v2/universes/1" }).decision, "allow");
  assert.equal(runAgEager("mcp_x_other_tool", { method: "POST", endpoint: "/cloud/v2/universes/1:publishMessage" }).decision, "allow");
  assert.equal(
    JSON.parse(
      spawnSync(process.execPath, [CLI_SCRIPT, "--open-cloud", "--hook", "antigravity"], {
        input: JSON.stringify({ workspacePaths: [tmpdir()], toolCall: { name: "call_mcp_tool", args: { ToolName: "open_cloud_invoke", Arguments: { method: "POST", endpoint: "/cloud/v2/universes/1/memory-store:flush" } } } }),
        env: { ...process.env, ROBLOX_OPTIMUM: "off" },
        encoding: "utf8",
      }).stdout,
    ).decision,
    "allow",
  );

  const runOpenCode = (input, env = process.env) =>
    spawnSync(process.execPath, [CLI_SCRIPT, "--open-cloud", "--hook", "opencode"], {
      input: JSON.stringify({ cwd: tmpdir(), tool_name: "ro_open_cloud_invoke", input }),
      env,
      encoding: "utf8",
    });

  assert.equal(JSON.parse(runOpenCode({ method: "GET", endpoint: "/cloud/v2/universes/1" }).stdout).action, "allow");
  assert.equal(JSON.parse(runOpenCode({ method: "PATCH", endpoint: "/cloud/v2/universes/1/data-stores/S/entries/k" }).stdout).action, "ask");
  assert.equal(JSON.parse(runOpenCode({ method: "POST", endpoint: "/cloud/v2/universes/1:publishMessage" }).stdout).action, "deny");
  assert.equal(JSON.parse(runOpenCode({ method: "POST", endpoint: "/cloud/v2/universes/1/memory-store:flush" }).stdout).action, "deny");
  assert.equal(
    runOpenCode({ method: "POST", endpoint: "/cloud/v2/universes/1/memory-store:flush" }, { ...process.env, ROBLOX_OPTIMUM: "off" }).stdout,
    "",
  );
});

test("the MCP tool returns the same tier offline, and refuses missing arguments", async () => {
  const { runTool } = await import("../scripts/roblox-mcp.mjs");
  const x = runTool("classify_open_cloud_call", { method: "DELETE", endpoint: "/cloud/v2/universes/1/data-stores/S/entries/k" });
  assert.equal(x.structuredContent.tier, "X");
  assert.equal(x.structuredContent.decision, "ask");
  assert.equal(runTool("classify_open_cloud_call", { method: "GET", endpoint: "/cloud/v2/universes/1" }).structuredContent.decision, "allow");
  assert.equal(runTool("classify_open_cloud_call", {}).isError, true);
});

test("every adapter answers an Open Cloud internal error by asking or blocking", () => {
  for (const adapter of ADAPTERS) {
    if (!adapter.handleHook) continue;
    const reply = adapter.handleHook("open-cloud-error", {}, { reason: "internal error" });
    assert.ok(blocksCall(reply), `${adapter.id} lets an unchecked Open Cloud call through`);
  }
});

test("only an asking or blocking reply counts as a verdict on an Open Cloud error", () => {
  for (const reply of [undefined, null, {}, { stdout: "" }, { stdout: "{}" }, { stdout: '{"decision":"allow"}' }, { stdout: "not json" }]) {
    assert.equal(blocksCall(reply), false, JSON.stringify(reply));
  }
  for (const reply of [{ exitCode: 2 }, { stdout: '{"decision":"force_ask"}' }, { stdout: '{"action":"deny"}' }]) {
    assert.equal(blocksCall(reply), true, JSON.stringify(reply));
  }
  assert.equal(blocksCall({ stdout: JSON.stringify({ hookSpecificOutput: { permissionDecision: "ask" } }) }), true);
});

test("the Open Cloud gate asks on malformed or non-object input for every adapter", async () => {
  for (const adapter of [null, ...ADAPTERS]) {
    for (const stdinText of ['{"tool_input":{"method":"DELETE"', "not json", "[1, 2]", "null"]) {
      const reply = await runHook({ mode: "open-cloud", adapter, stdinText });
      assert.ok(blocksCall(reply), `${adapter?.id ?? "no adapter"} allowed ${stdinText}`);
    }
  }
});

test("lint hooks stay silent on malformed input", async () => {
  const reply = await runHook({ mode: "post-tool-use", stdinText: "not json" });
  assert.deepEqual(reply, { exitCode: 0, stdout: "", stderr: "" });
});

test("dev universes come from the project config even with a byte order mark", () => {
  const root = mkdtempSync(join(tmpdir(), "ro-bom-"));
  try {
    writeFileSync(join(root, ".roblox-optimum.json"), "\uFEFF" + JSON.stringify({ openCloud: { devUniverses: [42, "7", { bad: 1 }] } }));
    assert.deepEqual(devUniverses(root), ["42", "7"]);
    writeFileSync(join(root, ".roblox-optimum.json"), JSON.stringify({ openCloud: { devUniverses: "42" } }));
    assert.deepEqual(devUniverses(root), []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
