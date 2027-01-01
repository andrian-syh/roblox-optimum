/**
 * Talks to the MCP server of Roblox Studio, and only works in one empty local place: the tasks
 * clear the place before each run, and an upload could never be taken back.
 */

import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { stop } from "../session.mjs";

const PLACE = readFileSync(new URL("./place.luau", import.meta.url), "utf8");

/** Turn and height of the camera in degrees. At -90 it looks from the spawn, like render.py from the front. */
const VIEWS = [
  [-90, 12],
  [-45, 28],
  [135, 28],
  [-60, 62],
];

/** How an MCP client starts the server that comes with Studio. */
export const STUDIO_SERVER =
  process.platform === "win32"
    ? { command: "cmd.exe", args: ["/c", "cd /d %LOCALAPPDATA%\\Roblox && .\\mcp.bat"] }
    : { command: "/Applications/RobloxStudio.app/Contents/MacOS/StudioMCP", args: [] };

/** What an agent may use in Studio: nothing that opens, closes, or saves a place, plays, uploads, or generates assets. */
export const STUDIO_TOOLS = [
  "list_roblox_studios",
  "get_studio_state",
  "execute_luau",
  "inspect_instance",
  "search_game_tree",
  "screen_capture",
  "get_console_output",
  "get_roblox_skill",
  "http_get",
].map((name) => `mcp__Roblox_Studio__${name}`);

/** Opens a connection whose `call` returns the content of one tool call and throws when the tool fails. */
export async function connect() {
  const child = spawn(STUDIO_SERVER.command, STUDIO_SERVER.args, { stdio: ["pipe", "pipe", "ignore"], windowsVerbatimArguments: true });
  const waiting = new Map();
  let buffer = "";
  let count = 0;
  child.stdout.on("data", (chunk) => {
    const lines = (buffer + chunk).split("\n");
    buffer = lines.pop();
    for (const line of lines.filter((text) => text.trim())) {
      const message = JSON.parse(line);
      waiting.get(message.id)?.(message);
      waiting.delete(message.id);
    }
  });

  function send(method, params) {
    return new Promise((done, fail) => {
      const id = ++count;
      const timer = setTimeout(() => fail(new Error(`Studio did not answer ${method}`)), 120_000);
      waiting.set(id, ({ result, error }) => {
        clearTimeout(timer);
        if (error) fail(new Error(error.message));
        else done(result);
      });
      child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
    });
  }

  await send("initialize", { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "roblox-optimum-evals", version: "1" } });
  child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })}\n`);
  return {
    async call(name, args = {}) {
      const { content, isError } = await send("tools/call", { name, arguments: args });
      if (isError) throw new Error(`${name}: ${content.map(({ text }) => text).join(" ").slice(0, 400)}`);
      return content;
    },
    close: () => stop(child),
  };
}

/** Returns the id of the one open Studio. Its place has to be local: Studio keeps the permission to upload per published game. */
export async function findTestPlace(studio) {
  const [{ text }] = await studio.call("list_roblox_studios");
  const { studios } = JSON.parse(text);
  if (studios.length !== 1) throw new Error(`${studios.length} places are open in Studio; open one empty Baseplate and nothing else`);
  const [{ id, name, mode, persistedToCloud }] = studios;
  if (persistedToCloud !== false) throw new Error(`${name} is saved to Roblox; open a new Baseplate instead`);
  if (mode !== "Edit") throw new Error("stop the playtest first");
  return id;
}

/** Runs place.luau in the test place with an action and its data, and returns what it answers. */
export async function inPlace(studio, action, data = null) {
  const studio_id = await findTestPlace(studio);
  const code = `local ACTION, DATA = "${action}", [==[${JSON.stringify(data)}]==]\n${PLACE}`;
  const [{ text }] = await studio.call("execute_luau", { studio_id, datamodel_type: "Edit", code });
  return JSON.parse(text);
}

/** Reads the whole place, which comes in pages because one answer is limited in length. */
export async function readPlace(studio) {
  const { pages, text } = await inPlace(studio, "read", 0);
  let whole = text;
  for (let page = 1; page < pages; page++) whole += (await inPlace(studio, "read", page)).text;
  return JSON.parse(whole);
}

/** Saves four pictures of what was built, with a figure of 5 studs beside it, and returns their files. Parts that were left far away stay out of the view. */
export async function photograph(studio, place, folder) {
  const built = place.parts.filter(({ path, frame }) => !["Workspace.Baseplate", "Workspace.SpawnLocation"].includes(path) && Math.hypot(...frame.slice(0, 3)) < 2000);
  const [x, y, z] = [0, 1, 2].map((axis) => built.map(({ frame, size }) => [frame[axis] - size[axis] / 2, frame[axis] + size[axis] / 2]).flat()).map((values) => ({ low: Math.min(...values), high: Math.max(...values) }));
  const middle = [x, y, z].map(({ low, high }) => (low + high) / 2);
  const reach = Math.hypot(...[x, y, z].map(({ low, high }) => high - low)) * 0.68;
  await inPlace(studio, "figure", [x.high + 2, y.low, z.low]);
  const files = [];
  for (const [index, [turn, height]] of VIEWS.entries()) {
    const [a, b] = [turn, height].map((degrees) => (degrees * Math.PI) / 180);
    const camera = [middle[0] + reach * Math.cos(a) * Math.cos(b), middle[1] + reach * Math.sin(b), middle[2] + reach * Math.sin(a) * Math.cos(b)];
    const studio_id = await findTestPlace(studio);
    const content = await studio.call("screen_capture", { studio_id, datamodel_type: "Edit", capture_id: `ScreenCapture_${index + 1}`, camera_position: camera, look_at_position: middle });
    const { data, mimeType } = content.find(({ type }) => type === "image");
    files.push(join(folder, `view-${index + 1}.${mimeType.split("/")[1]}`));
    writeFileSync(files.at(-1), Buffer.from(data, "base64"));
  }
  return files;
}
