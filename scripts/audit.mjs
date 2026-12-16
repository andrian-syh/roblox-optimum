#!/usr/bin/env node
/**
 * Structural, budget, link, dependency-inversion, and prose-audit CI gate for Roblox Optimum v2.0.
 */

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, posix, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { ALLOWED_SKILL_KEYS, parseFrontmatter } from "./lib/core/pack-loader.mjs";
import { auditProse } from "./lib/prose/prose-audit.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SKILL_MAX_BYTES = 20_480;
const SKILL_MAX_LINES = 500;
const DESC_MAX_CHARS = 922;
const REF_MAX_BYTES = 25_600;
const AGENT_MAX_BYTES = 12_288;
const RULE_MAX_BYTES = 20_480;
const DESCRIPTION_LIMIT = 250;
const TRAILING = /[;,)\]}]\s*\/\/|^\s*[^\s/*"'`].*\s\/\/\s/;

const ANTIGRAVITY_KEYS = new Set([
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

const PORTABLE_KEYS = new Set([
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
]);

const problems = [];
const notes = [];

function readJson(file) {
  try {
    return JSON.parse(readFileSync(join(ROOT, file), "utf8"));
  } catch (err) {
    problems.push(`${file} could not be read as JSON: ${err.message}`);
    return null;
  }
}

function walk(dir, match, found = []) {
  if (!existsSync(dir)) return found;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, match, found);
    else if (match.test(entry)) found.push(full);
  }
  return found;
}

function auditPackageAndManifests() {
  if (existsSync(join(ROOT, "bin"))) {
    problems.push("top-level bin/ directory is forbidden");
  }

  const pkg = readJson("package.json") ?? {};
  if (pkg.dependencies && Object.keys(pkg.dependencies).length > 0) {
    problems.push("package.json must have zero runtime dependencies");
  }
  for (const [name, target] of Object.entries(pkg.bin || {})) {
    if (!existsSync(join(ROOT, target))) {
      problems.push(`package.json bin ${name} points at ${target}, which does not exist`);
    }
  }

  const claude = readJson(".claude-plugin/plugin.json");
  if (claude) {
    if (!/^[a-z0-9-]+$/.test(claude.name || "")) problems.push(".claude-plugin/plugin.json name must be kebab-case");
    if (!/^\d+\.\d+\.\d+$/.test(claude.version || "")) problems.push(".claude-plugin/plugin.json version must be semver");
    if ("mcpServers" in claude) {
      problems.push(".claude-plugin/plugin.json must not duplicate mcpServers defined in .mcp.json");
    }
    const hosts = claude.network?.hosts;
    if (!Array.isArray(hosts) || !hosts.includes("raw.githubusercontent.com") || !hosts.includes("api.github.com")) {
      problems.push(".claude-plugin/plugin.json must declare network.hosts for GitHub sync endpoints");
    }
    const sup = claude.userConfig?.supervision;
    if (
      !sup ||
      sup.type !== "string" ||
      sup.default !== "bal" ||
      "enum" in sup ||
      !Array.isArray(sup.options) ||
      !["ask", "bal", "go"].every((opt) => sup.options.includes(opt))
    ) {
      problems.push(".claude-plugin/plugin.json must define userConfig.supervision with options ask/bal/go, default 'bal', and no enum key");
    }
    const lintMode = claude.userConfig?.lintMode;
    if (
      !lintMode ||
      lintMode.type !== "string" ||
      lintMode.default !== "standard" ||
      "enum" in lintMode ||
      !Array.isArray(lintMode.options) ||
      !["standard", "hazards-only", "off"].every((opt) => lintMode.options.includes(opt))
    ) {
      problems.push(".claude-plugin/plugin.json must define userConfig.lintMode with options standard/hazards-only/off and default 'standard'");
    }
    const offlineMode = claude.userConfig?.offlineMode;
    if (!offlineMode || offlineMode.type !== "boolean" || offlineMode.default !== false || "enum" in offlineMode) {
      problems.push(".claude-plugin/plugin.json must define userConfig.offlineMode as boolean with default false");
    }
  }

  const claudeMcp = readJson(".mcp.json");
  if (claudeMcp) {
    const served = claudeMcp.mcpServers?.["roblox-optimum"]?.args?.[0] ?? "";
    if (!served.includes("${CLAUDE_PLUGIN_ROOT}") || !existsSync(join(ROOT, served.replace("${CLAUDE_PLUGIN_ROOT}/", "")))) {
      problems.push(".mcp.json MCP server entrypoint is missing or invalid");
    }
  }

  const claudeLsp = readJson(".lsp.json");
  if (claudeLsp?.luau) {
    if ("enabled" in claudeLsp.luau) {
      problems.push(".lsp.json must not declare invalid 'enabled' key under strict Claude Code schema");
    }
    if (claudeLsp.luau.restartOnCrash !== false || claudeLsp.luau.maxRestarts !== 0) {
      problems.push(".lsp.json must set restartOnCrash: false and maxRestarts: 0");
    }
  }

  const market = readJson(".claude-plugin/marketplace.json");
  if (market) {
    const names = new Set((market.plugins ?? []).map((p) => p.name));
    for (const req of ["roblox-optimum", "roblox-optimum-core", "roblox-optimum-engineering", "roblox-optimum-art-3d-ugc", "roblox-optimum-ui-2d", "roblox-optimum-design-economy", "roblox-optimum-growth-pm"]) {
      if (!names.has(req)) problems.push(`.claude-plugin/marketplace.json is missing entry ${req}`);
    }
    for (const entry of market.plugins ?? []) {
      const rel = entry.relevance;
      if (!rel || typeof rel.topic !== "string" || rel.topic.length > 64 || !rel.signals || typeof rel.signals !== "object" || Object.keys(rel.signals).length === 0) {
        problems.push(`.claude-plugin/marketplace.json ${entry.name} relevance must have topic <= 64 chars and non-empty signals`);
      }
    }
  }

  const agy = readJson(".antigravity-plugin/plugin.json");
  if (agy) {
    if (agy.$schema !== "https://antigravity.google/schemas/v1/plugin.json") {
      problems.push(".antigravity-plugin/plugin.json $schema must be https://antigravity.google/schemas/v1/plugin.json");
    }
    if (agy.displayName !== "Roblox Optimum") {
      problems.push(".antigravity-plugin/plugin.json displayName must be 'Roblox Optimum'");
    }
    if (!agy.logo || !existsSync(join(ROOT, agy.logo))) {
      problems.push(".antigravity-plugin/plugin.json logo asset does not exist");
    }
    if (agy.license !== "MIT") {
      problems.push(".antigravity-plugin/plugin.json must declare license: MIT");
    }
    if (!Array.isArray(agy.keywords) || agy.keywords.length === 0) {
      problems.push(".antigravity-plugin/plugin.json must declare non-empty keywords");
    }
    if (Array.isArray(agy.suggestedPrompts) && agy.suggestedPrompts.length > 3) {
      problems.push(".antigravity-plugin/plugin.json suggestedPrompts exceeds 3");
    }
    for (const key of Object.keys(agy)) {
      if (!ANTIGRAVITY_KEYS.has(key)) problems.push(`.antigravity-plugin/plugin.json has unsupported key "${key}"`);
    }
  }

  const portable = readJson("plugin.json");
  if (portable) {
    if (portable.$schema !== "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json") {
      problems.push("plugin.json $schema must match agent-plugins.org v1.0.0");
    }
    for (const key of Object.keys(portable)) {
      if (!PORTABLE_KEYS.has(key)) problems.push(`plugin.json has non-portable key "${key}"`);
    }
  }

  const mcpCfg = readJson("mcp_config.json");
  if (mcpCfg) {
    for (const [serverName, server] of Object.entries(mcpCfg.mcpServers ?? {})) {
      const env = server?.env ?? {};
      if ("PLUGIN_ROOT" in env || "PLUGIN_DATA" in env) {
        problems.push(`mcp_config.json (${serverName}) must not duplicate PLUGIN_ROOT or PLUGIN_DATA in env`);
      }
      if (serverName === "roblox-optimum") {
        problems.push("mcp_config.json server name must stay short (e.g. 'ro') so Antigravity tool prefixes fit 64 chars");
      }
      if (server?.tools?.check_luau?.eager !== true) {
        problems.push(`mcp_config.json (${serverName}) must mark tools.check_luau.eager: true`);
      }
      if (server?.timeoutSeconds !== 30) {
        problems.push(`mcp_config.json (${serverName}) must set timeoutSeconds: 30`);
      }
    }
  }

  const portableMcp = readJson("mcp.json");
  if (portableMcp) {
    const args = portableMcp.mcpServers?.["roblox-optimum"]?.args ?? [];
    if (args.some((a) => String(a).includes("@latest"))) {
      problems.push("mcp.json must not pin roblox-optimum@latest");
    }
  }

  notes.push(`manifests verified for v${pkg.version ?? "unknown"}`);
}

function auditHooks() {
  const claudeHooks = readJson("hooks/hooks.json");
  if (claudeHooks) {
    if ("UserPromptSubmit" in (claudeHooks.hooks ?? {})) {
      problems.push("hooks/hooks.json must not register UserPromptSubmit");
    }
    for (const entries of Object.values(claudeHooks.hooks ?? {})) {
      for (const entry of entries) {
        for (const hook of entry.hooks ?? []) {
          for (const arg of hook.args ?? []) {
            if (arg === "--prompt" || arg === "--pre-write") {
              problems.push(`hooks/hooks.json must not invoke retired flag ${arg}`);
            }
            const local = arg.replace("${CLAUDE_PLUGIN_ROOT}/", "");
            if (local !== arg && !existsSync(join(ROOT, local))) {
              problems.push(`hooks/hooks.json points at ${local}, which does not exist`);
            }
          }
        }
      }
    }
  }

  const agyHooks = readJson("hooks.json");
  if (agyHooks) {
    const entry = agyHooks["roblox-optimum"];
    if (!entry || entry.enabled !== true) {
      problems.push("hooks.json must wrap handlers under 'roblox-optimum' with enabled: true");
    } else {
      for (const flatEvent of ["SessionStart", "PreInvocation", "Stop"]) {
        if (!Array.isArray(entry[flatEvent]) || entry[flatEvent].some((h) => !h.command?.startsWith("node ./scripts/"))) {
          problems.push(`hooks.json ${flatEvent} handlers must be a flat array using relative ./scripts/ commands`);
        }
      }
    }
  }

  notes.push("Claude Code and Antigravity hook schemas verified");
}

function auditPacksAndSkills() {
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
      const raw = readFileSync(skillFile, "utf8");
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
        walk(join(packPath, "skills"), /\.md$/).some((other) => other !== refPath && readFileSync(other, "utf8").includes(leaf));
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

function anchorsOf(path, cache = new Map()) {
  if (cache.has(path)) return cache.get(path);
  const seen = new Map();
  const anchors = new Set();
  let fenced = false;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    if (/^\s*```/.test(line)) fenced = !fenced;
    const heading = !fenced && /^#{1,6}\s+(.*?)\s*#*\s*$/.exec(line);
    if (!heading) continue;
    const base = heading[1]
      .replace(/`/g, "")
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s_-]/gu, "")
      .replace(/\s/g, "-");
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    anchors.add(count === 0 ? base : `${base}-${count}`);
  }
  cache.set(path, anchors);
  return anchors;
}

function auditLinksAndDates() {
  let checked = 0;
  const cache = new Map();
  const rootDocs = ["README.md", "INSTALL.md", "CONTRIBUTING.md", "SECURITY.md", "AGENTS.md", join("evals", "README.md")]
    .map((f) => join(ROOT, f))
    .filter((f) => existsSync(f));
  const files = [...walk(join(ROOT, "packs"), /\.md$/), ...walk(join(ROOT, "docs"), /\.md$/), ...rootDocs];

  for (const path of files) {
    const text = readFileSync(path, "utf8");
    for (const m of text.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
      const [target, anchor] = m[1].split("#");
      if (/^(https?:|mailto:|skill:|roblox-optimum:|customization:)/.test(m[1])) continue;
      const file = target ? resolve(dirname(path), target) : path;
      checked++;
      if (!existsSync(file)) {
        problems.push(`${relative(ROOT, path)}: dead link to ${target}`);
        continue;
      }
      if (anchor && file.endsWith(".md") && !anchorsOf(file, cache).has(anchor)) {
        problems.push(`${relative(ROOT, path)}: dead anchor #${anchor} in ${relative(ROOT, file)}`);
      }
    }
  }

  for (const path of walk(join(ROOT, "packs"), /\.md$/)) {
    const rel = relative(ROOT, path).split("\\").join("/");
    if (rel.includes("/references/currency/")) continue;
    const lines = readFileSync(path, "utf8").split(/\r?\n/);
    for (const [idx, line] of lines.entries()) {
      const year = /\b20(?:2[0-9]|3[0-9]|4[0-7])\b/.exec(line);
      if (year) problems.push(`${rel}:${idx + 1}: carries year ${year[0]} outside currency shards`);
    }
  }

  notes.push(`${checked} internal links and anchors resolved`);
}

function auditRulesAndCardSync() {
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
    ? readFileSync(join(ROOT, "rules", "roblox-luau.md"), "utf8")
    : "";
  const ruleFm = parseFrontmatter(ruleText).fields;
  if (ruleFm.trigger !== "glob" || typeof ruleFm.globs !== "string" || !ruleFm.globs.includes("*.luau")) {
    problems.push("rules/roblox-luau.md must declare trigger: glob and comma-separated globs including *.luau");
  }

  const agentsText = readFileSync(join(ROOT, "AGENTS.md"), "utf8");
  for (const [k, line] of agentsText.split(/\r?\n/).entries()) {
    const found = /`((?:skills|scripts|agents|hooks|packs)\/[^`]*)`/.exec(line);
    if (found) problems.push(`AGENTS.md:${k + 1}: names ${found[1]}, which ships to projects without it`);
  }

  const card = (file) =>
    /```text\r?\n(ROBLOX LUAU SKILL - INVARIANT CARD[\s\S]*?)\r?\n```/
      .exec(readFileSync(join(ROOT, file), "utf8"))?.[1]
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

function auditDependencyInversion() {
  for (const area of ["core", "validators", "mcp"]) {
    for (const file of walk(join(ROOT, "scripts", "lib", area), /\.mjs$/)) {
      const code = readFileSync(file, "utf8");
      if (/from\s+["'][^"']*adapters\//.test(code)) {
        problems.push(`${relative(ROOT, file)}: core/${area} module must not import from adapters/`);
      }
    }
  }
  notes.push("SOLID dependency inversion verified (core, validators, mcp do not import adapters)");
}

function auditProseQuality() {
  const targets = [
    ...walk(join(ROOT, "docs"), /\.md$/),
    ...walk(join(ROOT, "packs"), /\.md$/),
    ...walk(join(ROOT, "skills"), /\.md$/),
    ...walk(join(ROOT, "agents"), /\.md$/),
    ...walk(join(ROOT, "evals", "cases"), /\.md$/),
    join(ROOT, "evals", "README.md"),
    join(ROOT, "README.md"),
    join(ROOT, "INSTALL.md"),
    join(ROOT, "SECURITY.md"),
    join(ROOT, "CONTRIBUTING.md"),
    join(ROOT, "CHANGELOG.md"),
    join(ROOT, "AGENTS.md"),
    join(ROOT, "rules", "AGENTS.md"),
  ].filter((p) => existsSync(p));

  let issueCount = 0;
  for (const file of targets) {
    const hits = auditProse(readFileSync(file, "utf8"), relative(ROOT, file));
    for (const hit of hits) {
      issueCount++;
      problems.push(`${relative(ROOT, file)}:${hit.line}: [${hit.rule}] ${hit.message}`);
    }
  }

  for (const file of [...walk(join(ROOT, "scripts"), /\.mjs$/), ...walk(join(ROOT, "test"), /\.mjs$/)]) {
    const rel = relative(ROOT, file).split("\\").join("/");
    if (rel === "scripts/lib/prose/prose-audit.mjs" || rel === "test/prose-audit.test.mjs") continue;
    const text = readFileSync(file, "utf8");
    if (/\b(?:biji\s+kopi|aturan\s+baku)\b/i.test(text)) {
      problems.push(`${rel}: contains forbidden informal term`);
    }
  }

  notes.push(`${targets.length} markdown files checked by prose-audit (${issueCount} violations)`);
}

function auditBlock(name, lines, open) {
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

function auditComments() {
  let blocks = 0;
  for (const path of [...walk(join(ROOT, "scripts"), /\.mjs$/), ...walk(join(ROOT, "test"), /\.mjs$/)]) {
    const name = relative(ROOT, path);
    const lines = readFileSync(path, "utf8").split("\n");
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

auditPackageAndManifests();
auditHooks();
auditPacksAndSkills();
auditLinksAndDates();
auditRulesAndCardSync();
auditDependencyInversion();
auditProseQuality();
auditComments();

for (const n of notes) console.log(`  ${n}`);
if (problems.length === 0) {
  console.log("\naudit: no structural problems");
} else {
  console.error(`\naudit: ${problems.length} problem(s)`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
