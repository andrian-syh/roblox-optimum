/**
 * The Studio MCP proxy's assertions: the probe it answers, and what it forwards.
 */

import assert from "node:assert/strict";
import { isAbsolute } from "node:path";
import { test } from "node:test";

import { findStudioMcp, interception, versionsRoot } from "../scripts/studio-mcp-antigravity.mjs";

test("studio-mcp-antigravity", async (t) => {
  const checks = [];
  const ok = (cond, label) => checks.push([label, Boolean(cond)]);

  const flush = JSON.parse(
    interception(JSON.stringify({ jsonrpc: "2.0", id: 7, method: "tools/call", params: { name: "open_cloud_invoke", arguments: { method: "POST", endpoint: "/cloud/v2/universes/1/memory-store:flush" } } })),
  );
  ok(flush.id === 7 && flush.result.isError === true, "a break-glass Open Cloud call is refused before it reaches Studio");
  ok(
    interception(JSON.stringify({ jsonrpc: "2.0", id: 8, method: "tools/call", params: { name: "open_cloud_invoke", arguments: { method: "POST", endpoint: "/cloud/v2/universes/1:publishMessage" } } })) === null,
    "any other Open Cloud call is forwarded",
  );

  const probe = interception('{"jsonrpc":"2.0","id":1,"method":"server/discover","params":{}}');
  ok(probe !== null, "the probe is answered rather than forwarded");
  ok(JSON.parse(probe).id === 1, "the answer carries the id it was asked with");
  ok(
    JSON.parse(probe).error?.code === -32601 && !("result" in JSON.parse(probe)),
    "the probe is refused as a legacy server refuses it, so the client falls back to initialize",
  );

  ok(
    interception('{"jsonrpc":"2.0","method":"server/discover"}') === "",
    "a probe with no id is dropped, since a notification takes no reply",
  );
  ok(
    interception('{"jsonrpc":"2.0","id":2,"method":"initialize","params":{}}') === null,
    "initialize is forwarded to the real server",
  );
  ok(interception("not json") === null, "an unparsable line is forwarded, not swallowed");
  ok(findStudioMcp("/no-such-directory") === null, "a missing Studio install reports null");
  ok(isAbsolute(versionsRoot()), "the versions directory never resolves against the working directory");

  for (const [label, passed] of checks) await t.test(label, () => assert.ok(passed));
});

test("the proxy refuses batches so no Open Cloud call slips past the deny gate inside one", () => {
  const flush = { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "open_cloud_invoke", arguments: { method: "POST", endpoint: "/cloud/v2/universes/1/memory-store:flush" } } };
  const reply = JSON.parse(interception(JSON.stringify([flush])));
  assert.equal(reply.error.code, -32600);
  assert.match(interception(JSON.stringify(flush)), /isError/);
});

test("the proxy forwards a read even when its scopes are not strings", () => {
  const read = { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "open_cloud_invoke", arguments: { method: "GET", endpoint: "/cloud/v2/universes/1", scopes: [{}, 5] } } };
  assert.equal(interception(JSON.stringify(read)), null);
});
