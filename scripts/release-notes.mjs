#!/usr/bin/env node
/**
 * Prints one version's CHANGELOG section as GitHub release notes, so a release says exactly what
 * the reviewed changelog says.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { PACKAGE_ROOT, ranAsScript } from "./lib/core/project.mjs";

/**
 * Returns the notes for a version, throwing when its section is missing or empty so a release
 * never goes out blank.
 */
export function releaseNotes(changelog, version) {
  const lines = changelog.split(/\r?\n/);
  const start = lines.findIndex((line) => line.startsWith(`## [${version}]`));
  const rest = start === -1 ? [] : lines.slice(start + 1);
  const end = rest.findIndex((line) => /^(?:## \[|\[[^\]]+\]: )/.test(line));
  const body = rest.slice(0, end === -1 ? undefined : end).join("\n").trim();
  if (body === "") throw new Error(`CHANGELOG.md has no notes for ${version || "an unnamed version"}`);

  const label = `[${version}]: `;
  const compare = lines.find((line) => line.startsWith(label))?.slice(label.length);
  return compare ? `${body}\n\n**Full changelog:** ${compare}\n` : `${body}\n`;
}

if (ranAsScript(import.meta.url)) {
  try {
    process.stdout.write(releaseNotes(readFileSync(join(PACKAGE_ROOT, "CHANGELOG.md"), "utf8"), process.argv[2] ?? ""));
  } catch (err) {
    process.stderr.write(`release-notes: ${err.message}\n`);
    process.exit(1);
  }
}
