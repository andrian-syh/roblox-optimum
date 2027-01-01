/**
 * Runs the fixed, read-only build check in the open Studio, so that no agent has to copy it.
 * It talks to the MCP server that Roblox ships with Studio, and sends nothing else there.
 */

import { spawn } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";

import { VERSION } from "../core/project.mjs";

const SCRIPT = new URL("./check-build.luau", import.meta.url);
const TIMEOUT_MS = 60_000;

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

/** Opens a session with the Studio MCP server. `call` returns the text of a tool result and throws on an error. */
function openStudio(file, args) {
  const child = spawn(file, args, { stdio: ["pipe", "pipe", "ignore"] });
  const waiting = new Map();
  let ended;
  const failAll = (reason) => {
    ended ??= reason;
    for (const { fail } of waiting.values()) fail(new Error(reason));
    waiting.clear();
  };
  const timer = setTimeout(() => failAll("Studio did not answer within a minute, so check a smaller container"), TIMEOUT_MS);
  child.on("error", (error) => failAll(error.message));
  child.on("close", () => failAll("the Studio MCP server closed the connection"));
  child.stdin.on("error", () => {});
  createInterface({ input: child.stdout }).on("line", (line) => {
    let message;
    try {
      message = JSON.parse(line);
    } catch {
      return;
    }
    const pending = waiting.get(message?.id);
    if (!pending || message.method !== undefined) return;
    waiting.delete(message.id);
    if (message.error) pending.fail(new Error(message.error.message));
    else pending.done(message.result);
  });

  let count = 0;
  const write = (message) => child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
  const request = (method, params) =>
    new Promise((done, fail) => {
      if (ended) return fail(new Error(ended));
      waiting.set(++count, { done, fail });
      write({ id: count, method, params });
    });
  return {
    async start() {
      await request("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "roblox-optimum", version: VERSION } });
      write({ method: "notifications/initialized" });
    },
    async call(name, args) {
      const { content, isError } = await request("tools/call", { name, arguments: args });
      const body = content.map(({ text }) => text ?? "").join("\n");
      if (isError) throw new Error(body);
      return body;
    },
    close() {
      clearTimeout(timer);
      child.kill();
    },
  };
}

/** The check as Luau source. The name travels as byte escapes, so no name can add code. */
export function checkSource(container) {
  const bytes = [...Buffer.from(container, "utf8")].map((byte) => `\\${String(byte).padStart(3, "0")}`).join("");
  return readFileSync(SCRIPT, "utf8").replace('CONTAINER = "Workspace"', () => `CONTAINER = "${bytes}"`);
}

/** Checks what was built in a container of Workspace and returns the findings as text. Throws with what to do when Studio is not ready. */
export async function checkBuild({ container = "Workspace", studioId, file = findStudioMcp(), args = [] } = {}) {
  if (!file) throw new Error("Roblox Studio is not installed on this computer");
  const studio = openStudio(file, args);
  try {
    await studio.start();
    const { studios = [] } = JSON.parse(await studio.call("list_roblox_studios", {}));
    const open = studios.filter(({ id }) => studioId === undefined || id === studioId);
    if (open.length === 0) throw new Error(studioId === undefined ? "no place is open in Studio" : `no open Studio has the id ${studioId}`);
    if (open.length > 1) throw new Error(`several places are open, so pass studio_id: ${open.map(({ id, name }) => `${id} (${name})`).join(", ")}`);
    return await studio.call("execute_luau", { studio_id: open[0].id, datamodel_type: "Edit", code: checkSource(container) });
  } finally {
    studio.close();
  }
}
