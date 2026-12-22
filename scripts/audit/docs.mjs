/**
 * Audit checks for Markdown links, dates, prose, maturity tags, and the CHANGELOG.
 */

import { existsSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

import { auditProse } from "../lib/prose/prose-audit.mjs";
import { ROOT, CHANGELOG_LINE_MAX, problems, notes, readJson, readText, walk } from "./context.mjs";

export function anchorsOf(path, cache = new Map()) {
  if (cache.has(path)) return cache.get(path);
  const seen = new Map();
  const anchors = new Set();
  let fenced = false;
  for (const line of readText(path).split(/\r?\n/)) {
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

export function auditLinksAndDates() {
  let checked = 0;
  const cache = new Map();
  const rootDocs = ["README.md", "INSTALL.md", "CONTRIBUTING.md", "SECURITY.md", "AGENTS.md", join("evals", "README.md")]
    .map((f) => join(ROOT, f))
    .filter((f) => existsSync(f));
  const files = [...walk(join(ROOT, "packs"), /\.md$/), ...walk(join(ROOT, "docs"), /\.md$/), ...rootDocs];

  for (const path of files) {
    const text = readText(path);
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
    const lines = readText(path).split(/\r?\n/);
    for (const [idx, line] of lines.entries()) {
      const year = /\b20(?:2[0-9]|3[0-9]|4[0-7])\b/.exec(line);
      if (year) problems.push(`${rel}:${idx + 1}: carries year ${year[0]} outside currency shards`);
    }
  }

  notes.push(`${checked} internal links and anchors resolved`);
}

export function auditProseQuality() {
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
    join(ROOT, "rules", "roblox-luau.md"),
  ].filter((p) => existsSync(p));

  let issueCount = 0;
  for (const file of targets) {
    const hits = auditProse(readText(file), relative(ROOT, file));
    for (const hit of hits) {
      issueCount++;
      problems.push(`${relative(ROOT, file)}:${hit.line}: [${hit.rule}] ${hit.message}`);
    }
  }

  for (const file of [...walk(join(ROOT, "scripts"), /\.mjs$/), ...walk(join(ROOT, "test"), /\.mjs$/)]) {
    const rel = relative(ROOT, file).split("\\").join("/");
    if (rel === "scripts/lib/prose/prose-audit.mjs" || rel === "test/prose-audit.test.mjs") continue;
    const text = readText(file);
    if (/\b(?:biji\s+kopi|aturan\s+baku)\b/i.test(text)) {
      problems.push(`${rel}: contains forbidden informal term`);
    }
  }

  notes.push(`${targets.length} markdown files checked by prose-audit (${issueCount} violations)`);
}

/**
 * Checks that every maturity tag in pack Markdown is defined in the currency legend or in
 * a Labels line of its own file, and that DevForum links use the short topic form.
 */
export function auditTagsAndForumLinks() {
  const legendFile = join(ROOT, "packs", "engineering", "skills", "eng-luau", "references", "currency", "engine-physics-world.md");
  const legend = new Set([...readText(legendFile).matchAll(/^\| \*\*\[([^\]]+)\]\*\* \|/gm)].map((m) => m[1]));
  if (legend.size === 0) problems.push("currency legend in engine-physics-world.md defines no maturity tags");
  let tags = 0;
  for (const path of walk(join(ROOT, "packs"), /\.md$/)) {
    const rel = relative(ROOT, path).split("\\").join("/");
    const text = readText(path);
    const local = new Set([...text.matchAll(/^Labels:.*$/gm)].flatMap((m) => [...m[0].matchAll(/\*\*\[([^\]]+)\]\*\*/g)].map((t) => t[1])));
    for (const [idx, line] of text.split(/\r?\n/).entries()) {
      for (const m of line.matchAll(/\*\*\[([A-Za-z][A-Za-z ]*)\]/g)) {
        tags++;
        if (!legend.has(m[1]) && !local.has(m[1])) problems.push(`${rel}:${idx + 1}: maturity tag [${m[1]}] is not in the currency legend`);
      }
      for (const m of line.matchAll(/devforum\.roblox\.com\/t\/([^)\s]+)/g)) {
        if (!/^\d+(?:\/\d+)?(?:\.json)?$/.test(m[1])) problems.push(`${rel}:${idx + 1}: DevForum link should be devforum.roblox.com/t/<id>, not /t/${m[1]}`);
      }
    }
  }
  notes.push(`${tags} maturity tags matched the currency legend`);
}

/**
 * Checks the CHANGELOG section for the package version: it exists, has a compare link, and
 * keeps every bullet within the release line limit.
 */
export function auditChangelog() {
  const version = readJson("package.json")?.version;
  const text = readText(join(ROOT, "CHANGELOG.md"));
  const start = text.indexOf(`## [${version}]`);
  if (start < 0) {
    problems.push(`CHANGELOG.md has no section for ${version}`);
    return;
  }
  if (!text.includes(`[${version}]: https://github.com/andrian-syh/roblox-optimum/compare/`)) {
    problems.push(`CHANGELOG.md has no compare link for ${version}`);
  }
  const end = text.indexOf("\n## [", start + 1);
  const section = text.slice(start, end < 0 ? undefined : end).split(/\r?\n/);
  for (const line of section) {
    if (line.startsWith("- ") && line.length > CHANGELOG_LINE_MAX) {
      problems.push(`CHANGELOG.md [${version}] bullet is ${line.length} chars (max ${CHANGELOG_LINE_MAX}): ${line.slice(0, 60)}`);
    }
  }
}
