/**
 * Shared package metadata, path normalization, stdin reading, and Roblox project detection
 * used across CLI commands, validators, MCP server, and adapters.
 */

import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const PACKAGE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
export const CLI_SCRIPT = join(PACKAGE_ROOT, "scripts", "roblox-optimum.mjs");
export const HOME_PAGE = "https://github.com/andrian-syh/roblox-optimum";
export const REFERENCE_BASE =
  "https://raw.githubusercontent.com/andrian-syh/roblox-optimum/main/packs/engineering/skills/eng-luau/references";
export const PLUGIN = "roblox-optimum";

export const VENDOR = ["Packages", "DevPackages", "ServerPackages", "_Index", "node_modules", "dist"];

export const PROJECT_MARKER =
  /^(?:.+\.project\.json|sourcemap\.json|\.robloxrc|\.luaurc|(?:wally|rokit|aftman|foreman|selene)\.toml|.+\.rbxlx?)$/;

export const VERSION = (() => {
  try {
    return JSON.parse(readFileSync(join(PACKAGE_ROOT, "package.json"), "utf8")).version;
  } catch {
    return "unknown";
  }
})();

/**
 * Reads all data from stdin safely without throwing on closed pipes or TTY sessions.
 */
export async function readStdin() {
  if (process.stdin.isTTY) return "";
  try {
    const chunks = [];
    for await (const chunk of process.stdin) chunks.push(chunk);
    return Buffer.concat(chunks).toString("utf8");
  } catch {
    return "";
  }
}

/**
 * Parses a JSON file while stripping any UTF-8 byte order mark left by Windows editors.
 */
export function readJson(file) {
  return JSON.parse(readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
}

/**
 * Installs a broken-pipe guard on stdout so a reader that closes early (EPIPE) ends the
 * process quietly instead of crashing it.
 */
export function guardStdoutPipe() {
  if (process.stdout.__roEpipeGuarded) return;
  process.stdout.__roEpipeGuarded = true;
  process.stdout.on("error", (err) => {
    if (err?.code === "EPIPE") process.exit(0);
  });
}

/**
 * Lists a directory and its parents up to the Git root, nearest first, or the directory alone
 * outside a repository, because an agent can start in a subfolder of the project.
 */
export function projectDirs(dir) {
  const dirs = [];
  let at = resolve(dir);
  while (true) {
    dirs.push(at);
    if (existsSync(join(at, ".git"))) return dirs;
    const parent = dirname(at);
    if (parent === at) return dirs.slice(0, 1);
    at = parent;
  }
}

/**
 * Reads the nearest `.roblox-optimum.json` project settings, returning `{}` when absent or invalid.
 */
export function readProjectConfig(root) {
  if (typeof root !== "string" || root.trim() === "") return {};
  const file = projectDirs(root).map((dir) => join(dir, ".roblox-optimum.json")).find((path) => existsSync(path));
  if (!file) return {};
  try {
    const parsed = readJson(file);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

/**
 * Returns whether the given path exists and is a directory.
 */
export function isDirectory(path) {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

/**
 * Normalizes path separators to forward slashes and strips trailing slashes for comparisons.
 */
export function normalizePath(value) {
  const clean = String(value ?? "").replace(/\\/g, "/");
  return clean.length > 1 ? clean.replace(/\/+$/, "") : clean;
}

/**
 * Resolves a path to its canonical OS representation, normalizing case on Windows.
 */
export function canonicalPath(value) {
  const abs = resolve(String(value ?? ""));
  try {
    const real = realpathSync(abs);
    return process.platform === "win32" ? real.toLowerCase() : real;
  } catch {
    return process.platform === "win32" ? abs.toLowerCase() : abs;
  }
}

/**
 * Resolves the persistent plugin data directory from host environment variables or tmpdir.
 */
export function pluginDataDir(subpath = "") {
  const base = process.env.CLAUDE_PLUGIN_DATA || process.env.PLUGIN_DATA || join(tmpdir(), "roblox-optimum-data");
  return subpath ? join(base, subpath) : base;
}

/**
 * Returns whether a module URL matches the entry script invoked by Node, resolving symlinks.
 */
export function ranAsScript(url) {
  if (!process.argv[1]) return false;
  try {
    const here = realpathSync(fileURLToPath(url));
    const ran = realpathSync(process.argv[1]);
    return process.platform === "win32" ? here.toLowerCase() === ran.toLowerCase() : here === ran;
  } catch {
    return false;
  }
}

function holdsLuau(dir, depth) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return false;
  }
  return entries.some((e) =>
    e.isDirectory()
      ? depth > 0 && !e.name.startsWith(".") && !VENDOR.includes(e.name) && holdsLuau(join(dir, e.name), depth - 1)
      : e.name.endsWith(".luau"),
  );
}

function hasProjectMarker(dir) {
  try {
    return readdirSync(dir).some((name) => PROJECT_MARKER.test(name));
  } catch {
    return false;
  }
}

/**
 * Determines whether a directory belongs to a Roblox project, using toolchain markers in it or
 * its parents up to the Git root, or .luau files inside it.
 */
export function isRobloxProject(dir) {
  if (!isDirectory(dir)) return false;
  return projectDirs(dir).some(hasProjectMarker) || holdsLuau(dir, 2);
}
