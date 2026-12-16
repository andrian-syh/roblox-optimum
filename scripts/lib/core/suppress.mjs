/**
 * Parses and applies `-- roblox-optimum: allow(...)` and `allow-file(...)` suppression directives
 * inside Luau comments while reporting malformed or unused directives.
 */

import { EXPLANATIONS, keyFor, ruleSlug } from "./catalog.mjs";

export { ruleSlug };

const DIRECTIVE = /--\s*roblox-optimum:\s*(allow|allow-file)\s*\(([^)]*)\)/g;
const BATCH_RULES = new Set(["marketplaceservice-processreceipt"]);

/**
 * Returns the suppression slug for a finding message, or null when unmapped.
 */
export function slugOf(finding) {
  const key = keyFor(finding);
  return key === null ? null : ruleSlug(key);
}

function nextCodeLine(lines, index) {
  for (let k = index + 1; k < lines.length; k++) {
    if (lines[k].replace(/--.*$/, "").trim() !== "") return k + 1;
  }
  return null;
}

function directivesIn(withComments) {
  const known = new Set(Object.keys(EXPLANATIONS).map(ruleSlug));
  const lines = withComments.split("\n");
  const found = [];
  const problems = [];
  let header = true;

  lines.forEach((text, index) => {
    const line = index + 1;
    const code = text.replace(/--.*$/, "").trim();

    for (const match of text.matchAll(DIRECTIVE)) {
      const [, kind, list] = match;
      const names = list.split(",").map((n) => n.trim()).filter(Boolean);
      const label = `roblox-optimum: ${kind}(${list.trim()})`;

      if (names.length === 0 || names.includes("*")) {
        problems.push(`Line ${line}: ${label} names no rule. Name the rule to allow, so other findings still report.`);
        continue;
      }
      for (const name of names.filter((n) => !known.has(n))) {
        problems.push(`Line ${line}: ${label} names an unknown rule, ${name}. Use the rule name a finding shows in brackets.`);
      }
      if (kind === "allow-file" && !header) {
        problems.push(`Line ${line}: ${label} must sit in the file's header, before the first line of code.`);
        continue;
      }

      const target = kind === "allow-file" ? null : code !== "" ? line : nextCodeLine(lines, index);
      found.push({ line, kind, target, names: names.filter((n) => known.has(n)), used: new Set() });
    }

    if (code !== "") header = false;
  });

  return { found, problems };
}

function lineOf(finding) {
  return Number(/^Line (\d+):/.exec(finding)?.[1] ?? 0);
}

/**
 * Filters findings against valid directives and appends errors for stale or invalid ones.
 */
export function applySuppressions(withComments, findings) {
  const { found, problems } = directivesIn(withComments);
  const kept = [];
  let suppressed = 0;

  for (const finding of findings) {
    const slug = slugOf(finding);
    const line = Number(/^Line (\d+):/.exec(finding)?.[1] ?? NaN);
    const directive = found.find(
      (d) => slug !== null && d.names.includes(slug) && (d.kind === "allow-file" || d.target === line),
    );
    if (directive === undefined) kept.push(finding);
    else {
      directive.used.add(slug);
      suppressed++;
    }
  }

  for (const d of found) {
    for (const name of d.names.filter((n) => !d.used.has(n) && !BATCH_RULES.has(n))) {
      problems.push(`Line ${d.line}: roblox-optimum: ${d.kind}(${name}) suppresses nothing. Remove it.`);
    }
  }

  return {
    problems: [...kept, ...problems].sort((a, b) => lineOf(a) - lineOf(b)),
    suppressed,
    fileAllows: new Set(found.filter((d) => d.kind === "allow-file").flatMap((d) => d.names)),
  };
}
