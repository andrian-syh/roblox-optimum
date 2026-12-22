/**
 * Verifies that Studio MCP payloads in the shapes the live tools use reach the Luau checker,
 * and that a partial multi_edit is checked without whole-file layout rules.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { studioSourceFromPayload } from "../scripts/lib/core/hooks-handler.mjs";

const multiEdit = (edits) => ({
  tool_name: "mcp__Roblox_Studio__multi_edit",
  tool_input: { file_path: "game.ServerScriptService.Main", datamodel_type: "Edit", edits },
});

test("a multi_edit that creates a script is read as a whole file", () => {
  const studio = studioSourceFromPayload(multiEdit([{ old_string: "", new_string: "wait(1)\n" }]));
  assert.equal(studio.kind, "multi_edit");
  assert.equal(studio.source, "wait(1)\n");
  assert.equal(studio.fragment, false);
  assert.equal(studio.path, "game.ServerScriptService.Main");
});

test("a multi_edit that replaces text is read as fragments", () => {
  const studio = studioSourceFromPayload(
    multiEdit([
      { old_string: "a", new_string: "spawn(f)" },
      { old_string: "b", new_string: "tick()" },
    ]),
  );
  assert.equal(studio.source, "spawn(f)\ntick()");
  assert.equal(studio.fragment, true);
});

test("multi_edit edits without usable text are ignored", () => {
  assert.equal(studioSourceFromPayload(multiEdit([{ old_string: "a", new_string: "" }])), null);
  assert.equal(studioSourceFromPayload(multiEdit([{ old_string: "a" }, null, 5])), null);
  assert.equal(studioSourceFromPayload(multiEdit("not-an-array")), null);
});

test("execute_luau reads its code field and is never a fragment", () => {
  const studio = studioSourceFromPayload({
    tool_name: "mcp__Roblox_Studio__execute_luau",
    tool_input: { code: "print(1)", datamodel_type: "Edit" },
  });
  assert.equal(studio.kind, "execute_luau");
  assert.equal(studio.source, "print(1)");
  assert.equal(studio.fragment, false);
});

test("Open Cloud calls are found in every host shape, including wrapped and string arguments", async () => {
  const { openCloudInputFromPayload } = await import("../scripts/lib/core/hooks-handler.mjs");
  const call = { method: "DELETE", endpoint: "/cloud/v2/universes/1" };
  const shapes = [
    { tool_name: "mcp__Roblox_Studio__open_cloud_invoke", tool_input: call },
    { tool_name: "call_mcp_tool", tool_input: { ToolName: "open_cloud_invoke", Arguments: call } },
    { toolCall: { name: "call_mcp_tool", args: JSON.stringify({ ToolName: "open_cloud_invoke", Arguments: JSON.stringify(call) }) } },
  ];
  for (const payload of shapes) assert.deepEqual(openCloudInputFromPayload(payload), { matched: true, input: call }, JSON.stringify(payload));
  assert.equal(openCloudInputFromPayload({ toolCall: { name: "call_mcp_tool", args: { ToolName: "execute_luau", Arguments: {} } } }).matched, false);
  assert.equal(openCloudInputFromPayload({ tool_name: "Write", tool_input: {} }).matched, false);
});
