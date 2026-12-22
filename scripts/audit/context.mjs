/**
 * Shared state and readers for the audit checks: the repository root, limits, the problem
 * and note lists, and file readers that record a problem instead of throwing.
 */

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const SKILL_MAX_BYTES = 20_480;
export const SKILL_MAX_LINES = 500;
export const DESC_MAX_CHARS = 922;
export const REF_MAX_BYTES = 25_600;
export const AGENT_MAX_BYTES = 12_288;
export const RULE_MAX_BYTES = 20_480;
export const DESCRIPTION_LIMIT = 250;
export const CHANGELOG_LINE_MAX = 120;
export const TRAILING = /[;,)\]}]\s*\/\/|^\s*[^\s/*"'`].*\s\/\/\s/;

export const ANTIGRAVITY_KEYS = new Set([
  "$schema",
  "name",
  "displayName",
  "version",
  "description",
  "author",
  "homepage",
  "repository",
  "license",
  "keywords",
  "skills",
  "extensions",
  "logo",
  "suggestedPrompts",
  "disabled",
]);

export const PORTABLE_KEYS = new Set([
  "$schema",
  "name",
  "displayName",
  "version",
  "description",
  "author",
  "homepage",
  "repository",
  "license",
  "keywords",
  "extensions",
]);

export const problems = [];
export const notes = [];

export function readJson(file) {
  try {
    return JSON.parse(readFileSync(join(ROOT, file), "utf8"));
  } catch (err) {
    problems.push(`${file} could not be read as JSON: ${err.message}`);
    return null;
  }
}

const textCache = new Map();

/**
 * Reads a text file once per run, recording an unreadable file as a problem instead of
 * crashing the gate and losing every problem found so far.
 */
export function readText(file) {
  const full = isAbsolute(file) ? file : join(ROOT, file);
  if (!textCache.has(full)) {
    let text = "";
    try {
      text = readFileSync(full, "utf8");
    } catch (err) {
      problems.push(`${relative(ROOT, full)} could not be read: ${err.code ?? err.message}`);
    }
    textCache.set(full, text);
  }
  return textCache.get(full);
}

export function walk(dir, match, found = []) {
  if (!existsSync(dir)) return found;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, match, found);
    else if (match.test(entry)) found.push(full);
  }
  return found;
}
