#!/usr/bin/env node
/**
 * CLI entry point for static validation, currency sync, pack builds, and
 * SOLID adapter-dispatched lifecycle hooks.
 */

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { buildPacks } from "./build-packs.mjs";
import { ADAPTER_IDS, getAdapter } from "./lib/adapters/registry.mjs";
import { SKIP_REASON } from "./lib/core/catalog.mjs";
import { loadOverlayOnce, overlayPath } from "./lib/core/overlay.mjs";
import { syncCurrency } from "./lib/core/currency-sync.mjs";
import { runHook, targetsFromPayload } from "./lib/core/hooks-handler.mjs";
import { HOME_PAGE, PACKAGE_ROOT, ranAsScript } from "./lib/core/project.mjs";
import { FORMATS, formatJson, formatReport, formatSarif } from "./lib/core/report.mjs";
import { checkBatch, checkFile, inspect, inspectHazardsOnly } from "./lib/validators/luau.mjs";
import { checkAssetSpec } from "./lib/validators/ugc-assets.mjs";
import { checkUiSpec } from "./lib/validators/ui-a11y.mjs";

export { CONTEXT_ERRORS, DEPRECATED, EXPLANATIONS, HAZARDS } from "./lib/core/catalog.mjs";
export { targetsFromPayload } from "./lib/core/hooks-handler.mjs";
export { isRobloxProject, ranAsScript } from "./lib/core/project.mjs";
export { checkBatch, checkFile, inspect, inspectHazardsOnly } from "./lib/validators/luau.mjs";
export { checkAssetSpec } from "./lib/validators/ugc-assets.mjs";
export { checkUiSpec } from "./lib/validators/ui-a11y.mjs";

const USAGE = `roblox-optimum - deterministic Roblox standards and multi-domain validators

Usage:
  roblox-optimum --check <file...>   Check files. Exit 1 when a file has findings.
                                     --format json or --format sarif prints machine output.
  roblox-optimum sync [--quiet]      Refresh the local API currency cache from the Roblox API
                                     dump and the latest Luau release.
  roblox-optimum build [--target X]  Compile pack manifests and artifacts (--check verifies sync).
  roblox-optimum --hook <adapter>    Run a post-write / lifecycle hook for an adapter (${ADAPTER_IDS.join(", ")}).
  roblox-optimum --session           Run silent background currency sync on session start.
  roblox-optimum --compact           Emit the two-line post-compaction reload pointer.
  roblox-optimum --stop              Remind the agent once of serious findings it leaves open.
  roblox-optimum --open-cloud        Run the Open Cloud PreToolUse safety gate.
  roblox-optimum --selftest          Run the repository test suite from a checkout.
  roblox-optimum --help              Show this text.

Exit codes: 0 clean, 1 findings (--check), 2 findings for an agent, a usage error, or a file --check cannot read.
Set ROBLOX_OPTIMUM=off to disable checks without uninstalling.

Standards: ${HOME_PAGE}
`;

function runCheck(args) {
  if (process.env.ROBLOX_OPTIMUM === "off") return 0;

  const inline = args.find((a) => a.startsWith("--format="));
  const at = args.indexOf("--format");
  const format = inline ? inline.slice("--format=".length) : at === -1 ? "text" : args[at + 1];
  const paths = args.filter((a, i) => a !== inline && (at === -1 || (i !== at && i !== at + 1)));
  const unknown = paths.find((a) => a.startsWith("--"));
  if (unknown !== undefined) {
    process.stderr.write(`roblox-optimum --check does not take ${unknown}.\n\n${USAGE}`);
    return 2;
  }

  if (!FORMATS.includes(format)) {
    process.stderr.write(`roblox-optimum: --format takes one of ${FORMATS.join(", ")}, not ${format ?? "nothing"}\n`);
    return 2;
  }
  if (paths.length === 0) {
    process.stderr.write(`roblox-optimum --check needs at least one file.\n\n${USAGE}`);
    return 2;
  }

  const results = checkBatch(paths);
  const reports = results.filter((r) => r.status === "problems");
  const unreadable = results.filter((r) => r.status === "unreadable");
  const exitCode = unreadable.length > 0 ? 2 : reports.length > 0 ? 1 : 0;
  for (const r of unreadable) process.stderr.write(`roblox-optimum: cannot read ${r.path}\n`);

  if (format !== "text") {
    process.stdout.write(format === "json" ? formatJson(results) : formatSarif(results));
    return exitCode;
  }

  const suppressed = results.reduce((sum, r) => sum + (r.suppressed ?? 0), 0);
  if (suppressed > 0) {
    process.stderr.write(`roblox-optimum: ${suppressed} finding(s) allowed by roblox-optimum: allow directives.\n`);
  }

  if (reports.length > 0) {
    process.stderr.write(formatReport(reports));
    return exitCode;
  }

  if (!results.some((r) => r.status === "clean")) {
    const why = results.map((r) => `  - ${r.path}: ${SKIP_REASON[r.status]}`).join("\n");
    process.stderr.write(`roblox-optimum checked no files.\n${why}\n`);
  }

  return exitCode;
}

async function runSync(args) {
  const quiet = args.includes("--quiet");
  const overlay = await syncCurrency();
  if (overlay.fallback && !quiet) {
    process.stderr.write(`roblox-optimum sync used cached/builtin fallback: ${overlay.error}\n`);
    return 1;
  }
  if (!quiet) {
    process.stdout.write(
      `roblox-optimum sync complete:\n` +
        `  Engine: ${overlay.engineVersion}\n` +
        `  Luau: ${overlay.luauVersion}\n` +
        `  Dynamic unambiguous deprecations: ${overlay.deprecated.length}\n` +
        `  Cache: ${overlayPath()}\n`,
    );
  }
  return 0;
}

function runBuild(args) {
  const check = args.includes("--check");
  const at = args.indexOf("--target");
  const target = at === -1 ? null : args[at + 1];
  try {
    const res = buildPacks({ target, check });
    if (check && res.drifted.length > 0) {
      process.stderr.write(`roblox-optimum build: ${res.drifted.length} drifted file(s)\n`);
      return 1;
    }
    return 0;
  } catch (err) {
    process.stderr.write(`roblox-optimum build: ${err.message}\n`);
    return 2;
  }
}

function runSelftest() {
  const tests = join(PACKAGE_ROOT, "test");
  if (!existsSync(tests)) {
    process.stderr.write(`roblox-optimum: the tests ship with the repository, not the package. See ${HOME_PAGE}\n`);
    return 2;
  }
  return (
    spawnSync(process.execPath, ["--import", pathToFileURL(join(tests, "setup.mjs")).href, "--test", join(tests, "*.test.mjs"), join(tests, "hosts", "*.test.mjs")], {
      stdio: "inherit",
    }).status ?? 1
  );
}

if (ranAsScript(import.meta.url)) {
  loadOverlayOnce();
  const args = process.argv.slice(2);
  const at = args.indexOf("--hook");
  const host = at === -1 ? undefined : args[at + 1];
  const [mode, ...rest] = at === -1 ? args : [...args.slice(0, at), ...args.slice(at + 2)];

  const adapter = host === undefined ? null : getAdapter(host);
  if (at !== -1 && !adapter) {
    process.stderr.write(`roblox-optimum: --hook takes one of ${ADAPTER_IDS.join(", ")}, not ${host ?? "nothing"}\n`);
    process.exit(2);
  }

  if (mode === "--selftest") process.exit(runSelftest());
  else if (mode === "--compact") {
    const out = await runHook({ mode: "compact", adapter });
    if (out.stdout) process.stdout.write(out.stdout);
    if (out.stderr) process.stderr.write(out.stderr);
    process.exit(out.exitCode);
  } else if (mode === "--session") {
    const out = await runHook({ mode: "session", adapter });
    if (out.stdout) process.stdout.write(out.stdout);
    if (out.stderr) process.stderr.write(out.stderr);
    process.exit(out.exitCode);
  } else if (mode === "--open-cloud") {
    const out = await runHook({ mode: "open-cloud", adapter });
    if (out.stdout) process.stdout.write(out.stdout);
    if (out.stderr) process.stderr.write(out.stderr);
    process.exit(out.exitCode);
  } else if (mode === "--stop") {
    const out = await runHook({ mode: "stop", adapter });
    if (out.stdout) process.stdout.write(out.stdout);
    process.exit(out.exitCode);
  } else if (mode === "--check") process.exit(runCheck(rest));
  else if (mode === "sync") process.exit(await runSync(rest));
  else if (mode === "build") process.exit(runBuild(rest));
  else if (mode === "--help" || mode === "-h") process.stdout.write(USAGE);
  else if (mode === undefined) {
    const out = await runHook({ mode: "post-tool-use", adapter });
    if (out.stdout) process.stdout.write(out.stdout);
    if (out.stderr) process.stderr.write(out.stderr);
    process.exit(out.exitCode);
  } else {
    process.stderr.write(`roblox-optimum: unknown option ${mode}\n\n${USAGE}`);
    process.exit(2);
  }
}
