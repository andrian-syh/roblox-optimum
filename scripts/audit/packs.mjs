/**
 * Audit checks for packs, skills, references, and pack.json.
 */

import { existsSync, readdirSync, statSync } from "node:fs";
import { join, posix, relative } from "node:path";

import { ALLOWED_SKILL_KEYS, parseFrontmatter } from "../lib/core/pack-loader.mjs";
import { ROOT, SKILL_MAX_BYTES, SKILL_MAX_LINES, DESC_MAX_CHARS, REF_MAX_BYTES, AGENT_MAX_BYTES, problems, notes, readJson, readText, walk } from "./context.mjs";

export function auditPacksAndSkills() {
  const packsDir = join(ROOT, "packs");
  if (!existsSync(packsDir)) {
    problems.push("packs/ directory is missing");
    return;
  }

  let skillCount = 0;
  let refCount = 0;

  for (const packName of readdirSync(packsDir).sort()) {
    const packPath = join(packsDir, packName);
    if (!statSync(packPath).isDirectory()) continue;

    const skillsDir = join(packPath, "skills");
    const skillDirs = existsSync(skillsDir)
      ? readdirSync(skillsDir).filter((s) => existsSync(join(skillsDir, s, "SKILL.md")))
      : [];

    if (skillDirs.length < 1 || skillDirs.length > 3) {
      problems.push(`pack ${packName}: must contain 1 to 3 skills (found ${skillDirs.length})`);
    }

    const packSkillBodies = [];
    for (const skillName of skillDirs) {
      skillCount++;
      const skillFile = join(skillsDir, skillName, "SKILL.md");
      const raw = readText(skillFile);
      const bytes = statSync(skillFile).size;
      const lines = raw.split(/\r?\n/).length;
      const { fields, body } = parseFrontmatter(raw);
      packSkillBodies.push(raw);

      for (const key of Object.keys(fields)) {
        if (!ALLOWED_SKILL_KEYS.has(key)) {
          problems.push(`${packName}/${skillName}: disallowed frontmatter key "${key}"`);
        }
      }
      if (fields.name !== skillName) {
        problems.push(`${packName}/${skillName}: frontmatter name "${fields.name}" does not match folder`);
      }
      if (!fields.license) problems.push(`${packName}/${skillName}: missing license field`);
      const desc = String(fields.description ?? "");
      if (!desc) problems.push(`${packName}/${skillName}: description is empty`);
      if (desc.length > DESC_MAX_CHARS) {
        problems.push(`${packName}/${skillName}: description is ${desc.length} chars (max ${DESC_MAX_CHARS})`);
      }
      if (lines > SKILL_MAX_LINES) {
        problems.push(`${packName}/${skillName}: SKILL.md is ${lines} lines (max ${SKILL_MAX_LINES})`);
      }
      if (bytes > SKILL_MAX_BYTES) {
        problems.push(`${packName}/${skillName}: SKILL.md is ${bytes} bytes (max ${SKILL_MAX_BYTES})`);
      }
      if (!body.includes("## Connected skills")) {
        problems.push(`${packName}/${skillName}: missing '## Connected skills' section`);
      }

      const evalFile = join(skillsDir, skillName, "evals", "trigger-queries.json");
      if (!existsSync(evalFile)) {
        problems.push(`${packName}/${skillName}: missing evals/trigger-queries.json`);
      } else {
        const queries = readJson(relative(ROOT, evalFile));
        if (Array.isArray(queries)) {
          const pos = queries.filter((q) => q.should_trigger === true).length;
          const neg = queries.filter((q) => q.should_trigger === false).length;
          if (pos < 8 || neg < 8) {
            problems.push(`${packName}/${skillName}: trigger-queries.json needs >= 8 positive and >= 8 negative queries`);
          }
        }
      }
    }

    for (const refPath of walk(join(packPath, "skills"), /\.md$/)) {
      if (refPath.endsWith("SKILL.md")) continue;
      refCount++;
      const bytes = statSync(refPath).size;
      if (bytes > REF_MAX_BYTES) {
        problems.push(`${relative(ROOT, refPath)}: ${bytes} bytes exceeds ${REF_MAX_BYTES} byte reference cap`);
      }
      const leaf = posix.basename(refPath.split(/[\\/]/).join("/"));
      const reachable = packSkillBodies.some((s) => s.includes(leaf)) ||
        walk(join(packPath, "skills"), /\.md$/).some((other) => other !== refPath && readText(other).includes(leaf));
      if (!reachable) {
        problems.push(`${relative(ROOT, refPath)}: no skill or reference in pack ${packName} links to this file`);
      }
    }

    const agentsDir = join(packPath, "agents");
    if (existsSync(agentsDir)) {
      for (const agentPath of walk(agentsDir, /\.md$/)) {
        const bytes = statSync(agentPath).size;
        if (bytes > AGENT_MAX_BYTES) {
          problems.push(`${relative(ROOT, agentPath)}: ${bytes} bytes exceeds ${AGENT_MAX_BYTES} byte subagent cap`);
        }
      }
    }
  }

  notes.push(`${skillCount} pack skills and ${refCount} reference files within byte budgets`);
}

/**
 * Checks that each pack.json lists exactly the skills and agents on disk and describes its
 * marketplace entry, since adapters compile manifests from those fields.
 */
export function auditPackManifests() {
  for (const pack of readdirSync(join(ROOT, "packs")).sort()) {
    const dir = join(ROOT, "packs", pack);
    if (!statSync(dir).isDirectory()) continue;
    const rel = `packs/${pack}/pack.json`;
    const meta = readJson(rel);
    if (!meta) continue;
    const onDisk = (sub, pick) =>
      existsSync(join(dir, sub)) ? readdirSync(join(dir, sub)).filter(pick).map((n) => n.replace(/\.md$/, "")).sort() : [];
    const skills = onDisk("skills", (n) => statSync(join(dir, "skills", n)).isDirectory());
    const agents = onDisk("agents", (n) => n.endsWith(".md"));
    for (const [field, actual] of [["skills", skills], ["agents", agents]]) {
      const listed = [...(meta[field] ?? [])].sort();
      if (JSON.stringify(listed) !== JSON.stringify(actual)) {
        problems.push(`${rel} ${field} lists [${listed.join(", ")}] but the pack holds [${actual.join(", ")}]`);
      }
    }
    const market = meta.marketplace;
    if (!market || typeof market.description !== "string" || !market.relevance?.topic || !Array.isArray(market.dependencies)) {
      problems.push(`${rel} needs marketplace.description, marketplace.relevance.topic, and marketplace.dependencies`);
    }
  }
}
