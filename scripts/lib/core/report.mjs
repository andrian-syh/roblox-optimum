/**
 * Renders validator findings as human-readable text, structured JSON, or SARIF 2.1.0 logs.
 */

import { isAbsolute, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

import { EXPLANATIONS, keyFor, ruleSlug } from "./catalog.mjs";
import { HOME_PAGE, REFERENCE_BASE, VERSION } from "./project.mjs";
import { slugOf } from "./suppress.mjs";

export const FORMATS = ["text", "json", "sarif"];

const DIRECTIVE_RULE = "suppression-directive";
const GENERAL_RULE = "roblox-optimum";

function findingParts(text) {
  const line = /^Line (\d+):/.exec(text);
  const key = keyFor(text);
  const rule = key !== null ? ruleSlug(key) : /roblox-optimum: allow/.test(text) ? DIRECTIVE_RULE : GENERAL_RULE;
  return { line: line ? Number(line[1]) : null, rule, name: key, message: text };
}

function artifactUri(path) {
  const near = relative(process.cwd(), path);
  if (near.startsWith("..") || isAbsolute(near)) return pathToFileURL(resolve(path)).href;
  return near.split(sep).join("/");
}

function findingsText({ path, problems }) {
  const lines = problems.map((p) => `  - ${p}${slugOf(p) === null ? "" : ` [${slugOf(p)}]`}`);
  return `Roblox standards check failed for ${path}:\n${lines.join("\n")}`;
}

const NEW_LINES = "Fix them before you finish, unless the project has its own style:";
const WHOLE_SCRIPT = "They cover the whole script. Apply them only to code you write now, and leave the rest as it is, also in a review:";

/**
 * Formats the style notes of one script, with the limits that keep them off the code of others.
 */
export function notesText({ path, notes }, { wholeScript = false } = {}) {
  const heading = wholeScript ? `Style notes for ${path}. ${WHOLE_SCRIPT}` : `Style notes for the lines you just wrote in ${path}. ${NEW_LINES}`;
  return `${heading}\n${notes.map((note) => `  - ${note}`).join("\n")}`;
}

/**
 * Formats check results as plain text for CLI, commit hooks, and agent context messages.
 */
export function formatReport(reports) {
  const parts = [
    ...reports.filter((r) => r.problems.length > 0).map(findingsText),
    ...reports.filter((r) => r.notes?.length > 0).map(notesText),
  ];
  return `${parts.join("\n\n")}\n\nStandards: ${HOME_PAGE}\n`;
}

/**
 * Formats check results as structured JSON for downstream scripts and tooling.
 */
export function formatJson(results) {
  const files = results.map(({ path, status, problems, suppressed = 0 }) => ({
    path,
    status,
    suppressed,
    findings: problems.map(findingParts),
  }));
  const count = files.reduce((sum, f) => sum + f.findings.length, 0);
  const suppressed = files.reduce((sum, f) => sum + f.suppressed, 0);
  return `${JSON.stringify({ tool: "roblox-optimum", version: VERSION, count, suppressed, files }, null, 2)}\n`;
}

/**
 * Formats check results as a SARIF 2.1.0 log with help URIs pointing to reference pages.
 */
export function formatSarif(results) {
  const findings = results.flatMap(({ path, problems }) => problems.map((p) => ({ path, ...findingParts(p) })));
  const ruleIds = [...new Set(findings.map((f) => f.rule))];
  const nameOf = new Map(findings.map((f) => [f.rule, f.name]));

  const rules = ruleIds.map((id) => {
    const explained = EXPLANATIONS[nameOf.get(id)];
    return {
      id,
      shortDescription: { text: nameOf.get(id) ?? id },
      ...(explained && { fullDescription: { text: explained.why }, helpUri: `${REFERENCE_BASE}/${explained.read}` }),
    };
  });

  const sarifResults = findings.map((f) => ({
    ruleId: f.rule,
    ruleIndex: ruleIds.indexOf(f.rule),
    level: "warning",
    message: { text: f.message },
    locations: [
      {
        physicalLocation: {
          artifactLocation: { uri: artifactUri(f.path) },
          ...(f.line !== null && { region: { startLine: f.line } }),
        },
      },
    ],
  }));

  const log = {
    $schema: "https://json.schemastore.org/sarif-2.1.0.json",
    version: "2.1.0",
    runs: [{ tool: { driver: { name: "roblox-optimum", version: VERSION, informationUri: HOME_PAGE, rules } }, results: sarifResults }],
  };
  return `${JSON.stringify(log, null, 2)}\n`;
}
