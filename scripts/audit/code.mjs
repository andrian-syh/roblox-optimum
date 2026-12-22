/**
 * Audit checks for script comments, the invariant card copies, and dependency inversion.
 */

import { existsSync, statSync } from "node:fs";
import { join, relative } from "node:path";

import { parseFrontmatter } from "../lib/core/pack-loader.mjs";
import { ROOT, RULE_MAX_BYTES, DESCRIPTION_LIMIT, TRAILING, problems, notes, readText, walk } from "./context.mjs";

export function auditRulesAndCardSync() {
  for (const file of ["AGENTS.md", join("rules", "roblox-luau.md")]) {
    const full = join(ROOT, file);
    if (!existsSync(full)) {
      problems.push(`${file} is missing`);
      continue;
    }
    const bytes = statSync(full).size;
    if (bytes > RULE_MAX_BYTES) {
      problems.push(`${file} is ${bytes} bytes, over ${RULE_MAX_BYTES}`);
    }
  }
  if (existsSync(join(ROOT, "rules", "AGENTS.md"))) {
    problems.push("stale rules/AGENTS.md must be replaced by glob-scoped rules/roblox-luau.md");
  }

  const ruleText = existsSync(join(ROOT, "rules", "roblox-luau.md"))
    ? readText(join(ROOT, "rules", "roblox-luau.md"))
    : "";
  const ruleFm = parseFrontmatter(ruleText).fields;
  if (ruleFm.trigger !== "glob" || typeof ruleFm.globs !== "string" || !ruleFm.globs.includes("*.luau")) {
    problems.push("rules/roblox-luau.md must declare trigger: glob and comma-separated globs including *.luau");
  }

  const agentsText = readText(join(ROOT, "AGENTS.md"));
  for (const [k, line] of agentsText.split(/\r?\n/).entries()) {
    const found = /`((?:skills|scripts|agents|hooks|packs)\/[^`]*)`/.exec(line);
    if (found) problems.push(`AGENTS.md:${k + 1}: names ${found[1]}, which ships to projects without it`);
  }

  const card = (file) =>
    /```text\r?\n(ROBLOX LUAU SKILL - INVARIANT CARD[\s\S]*?)\r?\n```/
      .exec(readText(file))?.[1]
      .replace(/\r/g, "");

  const rootCard = card("AGENTS.md");
  const ruleCard = card(join("rules", "roblox-luau.md"));
  const skillCard = card(join("packs", "engineering", "skills", "eng-luau", "SKILL.md"));

  if (!rootCard || !ruleCard || !skillCard || rootCard !== ruleCard || rootCard !== skillCard) {
    problems.push("ROBLOX LUAU SKILL - INVARIANT CARD differs across AGENTS.md, rules/roblox-luau.md, and eng-luau/SKILL.md");
  } else {
    notes.push("AGENTS.md, rules/roblox-luau.md, and eng-luau/SKILL.md carry identical invariant cards");
  }
}

export function auditDependencyInversion() {
  for (const area of ["core", "validators", "mcp", "prose"]) {
    for (const file of walk(join(ROOT, "scripts", "lib", area), /\.mjs$/)) {
      const code = readText(file);
      if (/(?:\bfrom\s+|\bimport\s*\(\s*)["'][^"']*adapters\//.test(code)) {
        problems.push(`${relative(ROOT, file)}: a ${area} module must not import from adapters/`);
      }
    }
  }
  notes.push("SOLID dependency inversion verified (core, validators, mcp, prose do not import adapters)");
}

export function auditBlock(name, lines, open) {
  let close = open;
  while (close < lines.length - 1 && !lines[close].includes("*/")) close++;

  const said = lines
    .slice(open, close + 1)
    .map((l) => l.replace(/^\s*\/?\*+\/?\s?/, "").replace(/\*\/\s*$/, "").trim())
    .filter((l) => l !== "");
  const description = said.join(" ");

  if (description.length > DESCRIPTION_LIMIT) {
    problems.push(`${name}:${open + 1}: comment is ${description.length} characters, over ${DESCRIPTION_LIMIT}`);
  }
  if (said.length > 3) {
    problems.push(`${name}:${open + 1}: comment is ${said.length} lines, over 3`);
  }

  const tag = /@(param|return)\b/.exec(said.join("\n"));
  if (tag) {
    problems.push(`${name}:${open + 1}: carries @${tag[1]}; state the purpose and let the signature speak`);
  }
}

export function auditComments() {
  let blocks = 0;
  for (const path of [...walk(join(ROOT, "scripts"), /\.mjs$/), ...walk(join(ROOT, "test"), /\.mjs$/)]) {
    const name = relative(ROOT, path);
    const lines = readText(path).split("\n");
    lines.forEach((line, index) => {
      if (/^\s*\/\//.test(line) || (TRAILING.test(line) && !line.includes("-- //"))) {
        problems.push(`${name}:${index + 1}: a line comment; put it in a block above, or rename`);
      }
      if (/^\s*\/\*\*/.test(line)) {
        blocks++;
        auditBlock(name, lines, index);
      }
    });
  }
  notes.push(`${blocks} documentation blocks within comment rules`);
}
