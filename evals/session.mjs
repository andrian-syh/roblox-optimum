/**
 * Runs Claude Code for an evaluation: without the settings, plugins, and memory of the user, and
 * with the whole plugin when a side asks for it.
 */

import { spawn, spawnSync } from "node:child_process";
import { resolve } from "node:path";

const SERVER = "roblox-optimum";
const ISOLATED = ["--setting-sources", "project", "--strict-mcp-config", "--no-session-persistence"];

/** The permission that lets a session call every tool of the plugin. */
export const PLUGIN_TOOLS = `mcp__${SERVER}`;

/** Gives a session an MCP server that does not belong to the plugin. */
export function serverArguments(name, server) {
  return ["--mcp-config", JSON.stringify({ mcpServers: { [name]: server } })];
}

/** Loads the plugin in a folder. --strict-mcp-config also drops the server that --plugin-dir brings, so it is named again. */
export function pluginArguments(folder) {
  const server = { command: process.execPath, args: [resolve(folder, "scripts", "roblox-mcp.mjs")] };
  return ["--plugin-dir", folder, ...serverArguments(SERVER, server)];
}

/** Tells from the events of a session whether a tool was there from the start. */
export function hasTool(events, name) {
  return events.some(({ subtype, tools }) => subtype === "init" && tools.includes(name));
}

/** Tells whether the tools of the plugin arrived. Without them, a run does not measure the plugin. */
export const hasPluginTools = (events) => hasTool(events, `${PLUGIN_TOOLS}__check_asset_spec`);

/** Ends a process together with the processes it started. */
export function stop(child) {
  if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(child.pid), "/t", "/f"], { stdio: "ignore" });
  else child.kill();
}

/** Sends one request and returns the result event with all `events` of the session. */
export function runClaude(args, { cwd, input, minutes, env = {} }) {
  return new Promise((done, fail) => {
    const child = spawn("claude", ["-p", ...ISOLATED, "--output-format", "json", "--verbose", ...args], {
      cwd,
      stdio: ["pipe", "pipe", "ignore"],
      env: { ...process.env, CLAUDE_CODE_DISABLE_CLAUDE_MDS: "1", ...env },
    });
    let output = "";
    let late = false;
    const timer = setTimeout(() => {
      late = true;
      stop(child);
    }, minutes * 60_000);
    child.stdout.on("data", (chunk) => (output += chunk));
    child.on("error", fail);
    child.on("close", () => {
      clearTimeout(timer);
      try {
        const events = JSON.parse(output);
        done({ ...events.find(({ type }) => type === "result"), events });
      } catch {
        done({ is_error: true, result: late ? "timeout" : output.slice(0, 200), events: [] });
      }
    });
    child.stdin.end(input);
  });
}
