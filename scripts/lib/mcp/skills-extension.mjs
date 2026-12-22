/**
 * Implements SEP-2640 (`io.modelcontextprotocol/skills`) discovery, retrieval, and
 * `skill://roblox-optimum/<pack>/<skill>` resource resolution over role packs.
 */

import { existsSync, readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";

import { loadPacks } from "../core/pack-loader.mjs";
import { PACKAGE_ROOT } from "../core/project.mjs";

export const SKILL_URI_PREFIX = "skill://roblox-optimum/";

/**
 * Lists all skills across packs with SHA-256 digests and role tags for `skills/list`.
 */
export function listSkills(root = PACKAGE_ROOT, params = {}) {
  const { skills } = loadPacks(root);
  const packFilter = typeof params?.pack === "string" ? params.pack : null;
  const tagFilter = typeof params?.tag === "string" ? params.tag : null;

  const filtered = skills.filter((s) => {
    if (packFilter && s.pack !== packFilter) return false;
    if (tagFilter && !s.tags.includes(tagFilter)) return false;
    return true;
  });

  return {
    skills: filtered.map((s) => ({
      name: s.name,
      pack: s.pack,
      title: `${s.pack}:${s.name}`,
      description: s.description,
      uri: s.uri,
      digest: s.digest,
      version: s.version,
      tags: s.tags,
    })),
    ttlMs: 3600000,
    cacheScope: "public",
  };
}

/**
 * Retrieves a single skill definition, body, digest, and reference URIs for `skills/get`.
 */
export function getSkill(root = PACKAGE_ROOT, params = {}) {
  const { skills, byUri } = loadPacks(root);
  const uri = typeof params?.uri === "string" ? params.uri : null;
  const rawName = typeof params?.name === "string" ? params.name.replace(/^roblox-optimum:/, "") : null;

  const found =
    (uri ? byUri.get(uri) : null) ??
    (rawName ? skills.find((s) => s.name === rawName || `${s.pack}:${s.name}` === rawName) : null);

  if (!found) return null;

  return {
    skill: {
      name: found.name,
      pack: found.pack,
      uri: found.uri,
      digest: found.digest,
      version: found.version,
      description: found.description,
      tags: found.tags,
      content: found.raw,
      references: found.references.map((rel) => `${found.uri}/${rel}`),
    },
    ttlMs: 3600000,
    cacheScope: "public",
  };
}

/**
 * Lists MCP resource entries for every pack skill and its markdown reference files.
 */
export function listSkillResources(root = PACKAGE_ROOT) {
  const { skills } = loadPacks(root);
  const out = [];
  for (const s of skills) {
    out.push({
      uri: s.uri,
      name: `${s.pack}/${s.name}/SKILL.md`,
      title: `Skill: ${s.pack}/${s.name}`,
      mimeType: "text/markdown",
    });
    for (const rel of s.references) {
      out.push({
        uri: `${s.uri}/${rel}`,
        name: `${s.pack}/${s.name}/${rel}`,
        title: `Skill reference: ${s.pack}/${s.name}/${rel}`,
        mimeType: "text/markdown",
      });
    }
  }
  return out;
}

/**
 * Reads a `skill://roblox-optimum/<pack>/<skill>` URI or one of its listed reference files,
 * refusing traversal and any file the skill does not list, such as its evals.
 */
export function readSkillResource(root = PACKAGE_ROOT, uri = "") {
  if (typeof uri !== "string" || !uri.startsWith(SKILL_URI_PREFIX)) return null;
  const rest = uri.slice(SKILL_URI_PREFIX.length);
  if (!rest || rest.includes("..") || rest.includes("\\") || rest.startsWith("/")) return null;

  const parts = rest.split("/");
  if (parts.length < 2) return null;
  const [pack, skill, ...sub] = parts;
  const { byUri } = loadPacks(root);
  const entry = byUri.get(`${SKILL_URI_PREFIX}${pack}/${skill}`);
  if (!entry) return null;

  if (sub.length === 0) {
    return { uri, mimeType: "text/markdown", text: entry.raw };
  }

  const rel = sub.join("/");
  if (!entry.references.includes(rel)) return null;
  const full = resolve(entry.dir, rel);
  if (!full.startsWith(entry.dir) || !existsSync(full) || statSync(full).isDirectory()) return null;
  return { uri, mimeType: "text/markdown", text: readFileSync(full, "utf8") };
}
