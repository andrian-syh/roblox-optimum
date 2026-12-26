/**
 * Stand-in for the Roblox Studio MCP server in `codex-e2e.mjs`. It runs nothing and logs each
 * tool call it receives, so a test can tell which calls got past the hooks.
 */

import { appendFileSync } from "node:fs";
import { createInterface } from "node:readline";

const TOOLS = ["open_cloud_invoke", "multi_edit", "execute_luau"].map((name) => ({
  name,
  description: name,
  inputSchema: { type: "object", additionalProperties: true },
}));

function answer({ method, params }) {
  if (method === "initialize") {
    return { protocolVersion: params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: "fake-studio", version: "1" } };
  }
  if (method === "tools/list") return { tools: TOOLS };
  if (method === "tools/call") {
    appendFileSync(process.env.STUDIO_LOG, `${JSON.stringify({ name: params.name, arguments: params.arguments })}\n`);
    return { content: [{ type: "text", text: `ran ${params.name}` }] };
  }
  return {};
}

createInterface({ input: process.stdin }).on("line", (line) => {
  const message = JSON.parse(line);
  if (message.id === undefined) return;
  process.stdout.write(`${JSON.stringify({ jsonrpc: "2.0", id: message.id, result: answer(message) })}\n`);
});
