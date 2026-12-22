#!/usr/bin/env node
/**
 * A stdio proxy that keeps Roblox's Studio MCP server usable from Antigravity. It answers the
 * `server/discover` probe, starts the executable without `mcp.bat`, and refuses the Open
 * Cloud calls an agent must never send.
 */

import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { readdirSync, statSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

import { ranAsScript } from "./lib/core/project.mjs";
import { decide } from "./lib/validators/open-cloud.mjs";

/** The method Antigravity probes with, which no MCP server implements. */
const PROBE = "server/discover";

/**
 * Where Studio keeps one directory per installed version, each with its own copy of the server.
 * An empty variable counts as unset, since it would make the path relative to wherever this runs.
 */
export function versionsRoot() {
  const local = process.env.LOCALAPPDATA || join(homedir(), "AppData", "Local");
  return join(local, "Roblox", "Versions");
}

/**
 * The most recently installed copy of StudioMCP.exe, or null when Studio is not installed. Studio
 * leaves older versions in place after an update, so the newest directory is the live one and a
 * hardcoded path goes stale on the next update.
 */
export function findStudioMcp(root = versionsRoot()) {
  if (process.platform === "darwin" && root === versionsRoot()) {
    const macBinary = "/Applications/RobloxStudio.app/Contents/MacOS/StudioMCP";
    if (existsSync(macBinary)) return macBinary;
  }
  if (!existsSync(root)) return null;

  const found = readdirSync(root)
    .map((name) => join(root, name, "StudioMCP.exe"))
    .map((path) => {
      try {
        return { path, at: statSync(path).mtimeMs };
      } catch {
        return null;
      }
    })
    .filter((copy) => copy !== null)
    .sort((a, b) => b.at - a.at);

  return found[0]?.path ?? null;
}

/**
 * The reply to send for a message, or null to forward it. The probe gets a legacy server's
 * error, which the spec reads as a cue to fall back to `initialize`; an empty result would
 * claim a modern server supporting no version.
 */
export function interception(line) {
  let message;
  try {
    message = JSON.parse(line);
  } catch {
    return null;
  }

  if (Array.isArray(message)) {
    return JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Batch requests are not supported" } });
  }

  if (message?.method === "tools/call" && message.params?.name === "open_cloud_invoke") {
    let verdict;
    try {
      verdict = decide(message.params.arguments, process.cwd());
    } catch {
      verdict = { decision: "deny", reason: "roblox-optimum: Open Cloud safety check failed; call blocked." };
    }
    if (verdict?.decision !== "deny") return null;
    return JSON.stringify({
      jsonrpc: "2.0",
      id: message.id,
      result: { content: [{ type: "text", text: verdict.reason }], isError: true },
    });
  }

  if (message?.method !== PROBE) return null;
  if (message.id === undefined) return "";

  return JSON.stringify({
    jsonrpc: "2.0",
    id: message.id,
    error: { code: -32601, message: `Method not found: ${PROBE}` },
  });
}

/**
 * Relays a session to the real server line by line, so its replies and the proxy's own never
 * interleave. Exits with the server's status, or 1 when there is no server to start.
 */
function run() {
  process.stdout.on("error", (err) => {
    if (err?.code === "EPIPE") process.exit(0);
  });
  const exe = findStudioMcp();
  if (exe === null) {
    process.stderr.write(
      "studio-mcp-antigravity: no StudioMCP.exe under " + versionsRoot() + ".\n" +
        "Install Roblox Studio, or start it once so it unpacks a version directory.\n",
    );
    process.exitCode = 1;
    return;
  }

  const child = spawn(exe, process.argv.slice(2), { stdio: ["pipe", "pipe", "inherit"] });
  const send = (line) => process.stdout.write(line + "\n");
  createInterface({ input: child.stdout, crlfDelay: Infinity }).on("line", send);
  child.on("close", (code) => {
    process.exitCode = code ?? 0;
    process.stdin.destroy();
  });
  child.on("error", (error) => {
    process.stderr.write(`studio-mcp-antigravity: cannot run ${exe}: ${error.message}\n`);
    process.exitCode = 1;
    process.stdin.destroy();
  });
  child.stdin.on("error", (error) => {
    process.stderr.write(`studio-mcp-antigravity: the server stopped reading: ${error.message}\n`);
  });

  createInterface({ input: process.stdin }).on("line", (line) => {
    const reply = interception(line);
    if (reply === null) child.stdin.write(line + "\n");
    else if (reply !== "") send(reply);
  });

  process.stdin.on("end", () => child.stdin.end());
}

if (ranAsScript(import.meta.url)) {
  run();
}
