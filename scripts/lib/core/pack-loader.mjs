/**
 * Discovers role packs under `packs/`, parses frontmatter metadata, and computes SHA-256
 * digests for every skill and subagent across the repository.
 */

import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";

import { PACKAGE_ROOT, readJson } from "./project.mjs";

export const ALLOWED_SKILL_KEYS = new Set([
  "name",
  "description",
  "license",
  "compatibility",
  "metadata",
  "allowed-tools",
  "argument-hint",
  "effort",
]);

/**
 * Parses leading YAML frontmatter into key-value pairs and body text.
 */
export function parseFrontmatter(text) {
  const normalized = String(text ?? "").replace(/\r\n/g, "\n");
  const match = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(normalized);
  if (!match) return { head: "", fields: {}, body: normalized };

  const head = match[1];
  const body = match[2];
  const fields = {};
  const lines = head.split("\n");
  let current = null;
  let nested = null;

  for (const line of lines) {
    const top = /^([a-zA-Z0-9_-]+):\s*(.*)$/.exec(line);
    if (top) {
      current = top[1];
      const val = top[2].trim();
      if (val === "" || val === "|-" || val === "|" || val === ">-" || val === ">") {
        fields[current] = val === "" ? {} : "";
        nested = val === "";
      } else {
        fields[current] = val.replace(/^"(.*)"$/, "$1").replace(/^'(.*)'$/, "$1");
        nested = false;
      }
      continue;
    }
    if (current && /^\s+/.test(line)) {
      const sub = /^\s+([a-zA-Z0-9_-]+):\s*(.*)$/.exec(line);
      if (nested && sub && typeof fields[current] === "object") {
        fields[current][sub[1]] = sub[2].trim().replace(/^"(.*)"$/, "$1").replace(/^'(.*)'$/, "$1");
      } else if (typeof fields[current] === "string") {
        fields[current] = fields[current] ? `${fields[current]} ${line.trim()}` : line.trim();
      }
    }
  }

  return { head, fields, body };
}

function walkFiles(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir).sort()) {
    if (name === "evals") continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walkFiles(full, out);
    else out.push(full);
  }
  return out;
}

/**
 * Computes a deterministic SHA-256 digest over a skill directory excluding evals.
 */
export function hashDirectory(dir) {
  const hash = createHash("sha256");
  for (const file of walkFiles(dir)) {
    const rel = relative(dir, file).split("\\").join("/");
    hash.update(`${rel}\n`);
    hash.update(readFileSync(file));
  }
  return hash.digest("hex");
}

/**
 * Loads all packs, skills, and subagents from `packs/` into a canonical catalog, throwing with
 * the offending path when a pack is malformed rather than skipping it.
 */
export function loadPacks(root = PACKAGE_ROOT) {
  const packsRoot = join(root, "packs");
  if (!existsSync(packsRoot)) throw new Error(`no packs/ directory under ${root}`);
  const skillOwners = new Map();

  const packs = [];
  const skills = [];
  const agents = [];
  const byUri = new Map();

  for (const packName of readdirSync(packsRoot).sort()) {
    const packDir = join(packsRoot, packName);
    if (!statSync(packDir).isDirectory()) continue;

    const metaPath = join(packDir, "pack.json");
    let packMeta = { name: packName };
    if (existsSync(metaPath)) {
      try {
        packMeta = readJson(metaPath);
      } catch (err) {
        throw new Error(`${metaPath} is not valid JSON: ${err.message}`);
      }
    }
    const packSkills = [];
    const packAgents = [];

    const skillsDir = join(packDir, "skills");
    if (existsSync(skillsDir)) {
      for (const skillName of readdirSync(skillsDir).sort()) {
        const skillDir = join(skillsDir, skillName);
        const skillFile = join(skillDir, "SKILL.md");
        if (!statSync(skillDir).isDirectory()) continue;
        if (!existsSync(skillFile)) throw new Error(`${skillDir} has no SKILL.md`);
        if (skillOwners.has(skillName)) {
          throw new Error(`skill "${skillName}" is defined in both packs/${skillOwners.get(skillName)} and packs/${packName}`);
        }
        skillOwners.set(skillName, packName);
        const raw = readFileSync(skillFile, "utf8");
        const { fields, body } = parseFrontmatter(raw);
        const uri = `skill://roblox-optimum/${packName}/${skillName}`;
        const digest = hashDirectory(skillDir);
        const refFiles = walkFiles(join(skillDir, "references")).map((f) =>
          relative(skillDir, f).split("\\").join("/"),
        );

        const skillEntry = {
          pack: packName,
          name: skillName,
          uri,
          digest,
          dir: skillDir,
          file: skillFile,
          frontmatter: fields,
          description: String(fields.description ?? ""),
          version: String(fields.metadata?.version ?? packMeta.version ?? "0.0.0"),
          body,
          raw,
          references: refFiles,
          tags: Array.isArray(packMeta.tags) ? packMeta.tags : [packName],
        };
        packSkills.push(skillEntry);
        skills.push(skillEntry);
        byUri.set(uri, skillEntry);
      }
    }

    const agentsDir = join(packDir, "agents");
    if (existsSync(agentsDir)) {
      for (const fileName of readdirSync(agentsDir).sort()) {
        if (!fileName.endsWith(".md")) continue;
        const agentFile = join(agentsDir, fileName);
        const raw = readFileSync(agentFile, "utf8");
        const { fields, body } = parseFrontmatter(raw);
        const agentEntry = {
          pack: packName,
          fileName,
          name: String(fields.name ?? fileName.replace(/\.md$/, "")),
          description: String(fields.description ?? ""),
          frontmatter: fields,
          body,
          raw,
          file: agentFile,
        };
        packAgents.push(agentEntry);
        agents.push(agentEntry);
      }
    }

    packs.push({
      name: packName,
      dir: resolve(packDir),
      meta: packMeta,
      skills: packSkills,
      agents: packAgents,
    });
  }

  for (const agent of agents) checkAgentSkills(agent, packs, skillOwners);

  return { packs, skills, agents, byUri };
}

/**
 * Hosts skip an unresolved `skills:` entry with only a debug-log warning, so a wrong name
 * ships an agent without its review rules. A plugin-qualified name breaks the per-pack
 * install, whose namespace differs; a bare name resolves in both installs.
 */
function checkAgentSkills(agent, packs, skillOwners) {
  const raw = agent.frontmatter.skills;
  if (raw === undefined) return;
  let listed;
  try {
    listed = JSON.parse(raw);
  } catch {
    listed = null;
  }
  if (!Array.isArray(listed)) throw new Error(`${agent.file}: skills must be a JSON-style list such as ["eng-review"]`);
  const pack = packs.find((p) => p.name === agent.pack);
  const reachable = new Set([agent.pack, ...(Array.isArray(pack?.meta.dependencies) ? pack.meta.dependencies : [])]);
  for (const name of listed) {
    if (typeof name !== "string" || name.includes(":")) {
      throw new Error(`${agent.file}: skill "${name}" must be a bare skill name, not plugin-qualified`);
    }
    if (!reachable.has(skillOwners.get(name))) {
      throw new Error(`${agent.file}: skill "${name}" is not in packs/${agent.pack} or its dependencies`);
    }
  }
}
