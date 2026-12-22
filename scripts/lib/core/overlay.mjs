/**
 * The live API overlay: where the synced cache lives on this machine, how it is read, and how
 * its deprecations merge into the built-in catalog at an entry point.
 */

import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

import { DEPRECATED, EXPLANATIONS, serviceReceiverPattern } from "./catalog.mjs";

/**
 * Returns the directory where live currency overlays are stored on this machine.
 */
export function cacheDir() {
  if (process.env.ROBLOX_OPTIMUM_CACHE_DIR) return process.env.ROBLOX_OPTIMUM_CACHE_DIR;
  if (process.env.CLAUDE_PLUGIN_DATA) return join(process.env.CLAUDE_PLUGIN_DATA, "cache");
  if (process.env.PLUGIN_DATA) return join(process.env.PLUGIN_DATA, "cache");
  return join(homedir(), ".cache", "roblox-optimum");
}

/**
 * Returns the file path for the cached JSON currency overlay.
 */
export function overlayPath(dir = cacheDir()) {
  return join(dir, "currency-overlay.json");
}

/**
 * Reads the live currency overlay from disk, or returns null when absent or malformed.
 */
export function readOverlay(dir = cacheDir()) {
  const file = overlayPath(dir);
  if (!existsSync(file)) return null;
  try {
    const parsed = JSON.parse(readFileSync(file, "utf8"));
    if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.deprecated)) return null;
    return parsed;
  } catch {
    return null;
  }
}

const MEMBER_CALL = /^([A-Za-z_]\w*):([A-Za-z_]\w*)\(\)$/;

/**
 * Extracts validated same-service method deprecation pairs from a cached overlay object.
 */
export function overlayEntries(overlay) {
  if (!overlay || !Array.isArray(overlay.deprecated)) return [];
  const entries = [];
  for (const item of overlay.deprecated) {
    const deprecated = MEMBER_CALL.exec(typeof item?.name === "string" ? item.name : "");
    const preferred = MEMBER_CALL.exec(typeof item?.replacement === "string" ? item.replacement : "");
    if (!deprecated || !preferred || deprecated[1] !== preferred[1]) continue;
    entries.push({ name: item.name, replacement: item.replacement, className: deprecated[1], member: deprecated[2] });
  }
  return entries;
}

/**
 * Merges validated overlay deprecations into DEPRECATED and EXPLANATIONS without duplicates.
 */
export function applyOverlay(overlay = readOverlay()) {
  const known = new Set(DEPRECATED.map(([, name]) => name));
  let added = 0;

  for (const { name, replacement, className, member } of overlayEntries(overlay)) {
    if (known.has(name)) continue;
    DEPRECATED.push([new RegExp(`${serviceReceiverPattern(className)}:${member}\\s*\\(`), name, replacement, "deprecated"]);
    EXPLANATIONS[name] = {
      why: `${name} is marked Deprecated in the Roblox Engine API dump in favor of ${replacement}.`,
      instead: `${replacement}.`,
      read: "currency/engine-physics-world.md",
    };
    known.add(name);
    added++;
  }
  return added;
}

let overlayLoaded = false;

/**
 * Merges the cached live overlay once per process. Entry points call it, so importing the
 * catalog never depends on the machine's cache.
 */
export function loadOverlayOnce() {
  if (overlayLoaded) return 0;
  overlayLoaded = true;
  return applyOverlay();
}
