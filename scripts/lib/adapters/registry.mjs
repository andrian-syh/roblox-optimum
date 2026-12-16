/**
 * Auto-discovers harness adapters from `scripts/lib/adapters/*.mjs` without modifying core
 * modules, proving Open-Closed extensibility for new host integrations.
 */

import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { validateAdapter } from "./contract.mjs";

const ADAPTERS_DIR = dirname(fileURLToPath(import.meta.url));
const INTERNAL_FILES = new Set(["contract.mjs", "registry.mjs"]);

/**
 * Loads and validates all adapter modules from a directory sorted deterministically by filename.
 */
export async function loadAdapters(dir = ADAPTERS_DIR) {
  const files = readdirSync(dir)
    .filter((name) => name.endsWith(".mjs") && !INTERNAL_FILES.has(name))
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

  const adapters = [];
  for (const file of files) {
    const mod = await import(pathToFileURL(join(dir, file)).href);
    adapters.push(validateAdapter(mod.default, file));
  }
  return adapters;
}

export const ADAPTERS = await loadAdapters();
export const ADAPTER_IDS = ADAPTERS.map((a) => a.id);

/**
 * Looks up a registered adapter by id, or returns undefined when unknown.
 */
export function getAdapter(id) {
  return ADAPTERS.find((a) => a.id === id);
}
