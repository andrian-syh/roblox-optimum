/**
 * Proves SOLID Open-Closed and Interface Segregation principles by adding a standalone 1-file
 * mock adapter with partial facets and running contract validation, build-packs, and hooks.
 */

import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { buildPacks } from "../../scripts/build-packs.mjs";
import { validateAdapter } from "../../scripts/lib/adapters/contract.mjs";
import { loadAdapters } from "../../scripts/lib/adapters/registry.mjs";
import { runHook } from "../../scripts/lib/core/hooks-handler.mjs";
import { PACKAGE_ROOT } from "../../scripts/lib/core/project.mjs";

const MOCK_ADAPTER_SOURCE = `
export default {
  id: "codex-mock",
  name: "Codex Mock",
  facets: { manifest: true, hook: true },
  compile(catalog) {
    return [
      {
        path: "dist/codex-mock/plugin.json",
        content: JSON.stringify({ name: "roblox-optimum-codex-mock", packs: catalog.packs.map((p) => p.name) }, null, 2) + "\\n",
      },
    ];
  },
  handleHook(event, payload, helpers) {
    if (event === "disabled" || event === "session") return { exitCode: 0, stdout: "" };
    if (event === "compact") return { exitCode: 0, stdout: JSON.stringify({ pointer: helpers.compactPointer }) };
    if (event === "open-cloud") return { exitCode: 0, stdout: JSON.stringify({ decision: helpers.verdict?.decision ?? "allow" }) };
    const { reports } = helpers.evaluateWritePayload();
    if (reports.length === 0) return { exitCode: 0, stdout: "" };
    return { exitCode: 0, stdout: JSON.stringify({ count: reports.length, summary: helpers.formatReport(reports) }) };
  },
};
`;

test("1-file partial-facet adapter extends build-packs and hooks-handler with zero core edits", async () => {
  const adapterDir = mkdtempSync(join(tmpdir(), "ro-ocp-adapters-"));
  const outDir = mkdtempSync(join(tmpdir(), "ro-ocp-out-"));
  const workDir = mkdtempSync(join(tmpdir(), "ro-ocp-work-"));

  try {
    writeFileSync(join(adapterDir, "codex-mock.mjs"), MOCK_ADAPTER_SOURCE);
    const loaded = await loadAdapters(adapterDir);
    assert.equal(loaded.length, 1);
    const mock = loaded[0];
    assert.equal(mock.id, "codex-mock");
    assert.deepEqual(Object.keys(mock.facets), ["manifest", "hook"]);

    assert.throws(
      () => validateAdapter({ id: "wrong-id", name: "Bad", compile: () => [] }, "codex-mock.mjs"),
      /must match the file name/,
    );
    assert.throws(
      () => validateAdapter({ id: "codex-mock", name: "Bad", facets: { unknown: true }, compile: () => [] }, "codex-mock.mjs"),
      /unknown facet/,
    );

    const built = buildPacks({ root: PACKAGE_ROOT, outRoot: outDir, target: "codex-mock", adapters: loaded });
    assert.equal(built.written, 1);
    assert.deepEqual(built.targets, ["codex-mock"]);
    const emitted = join(outDir, "dist", "codex-mock", "plugin.json");
    assert.ok(existsSync(emitted));
    const manifest = JSON.parse(readFileSync(emitted, "utf8"));
    assert.equal(manifest.packs.length, 6);

    const checked = buildPacks({ root: PACKAGE_ROOT, outRoot: outDir, target: "codex-mock", adapters: loaded, check: true });
    assert.equal(checked.drifted.length, 0);

    writeFileSync(join(workDir, "default.project.json"), "{}");
    const badFile = join(workDir, "Bad.server.luau");
    writeFileSync(badFile, "wait(1)\n");

    const postOut = await runHook({
      mode: "post-tool-use",
      adapter: mock,
      stdinText: JSON.stringify({ cwd: workDir, tool_input: { file_path: badFile } }),
    });
    assert.equal(postOut.exitCode, 0);
    assert.equal(JSON.parse(postOut.stdout).count, 1);

    const ocOut = await runHook({
      mode: "open-cloud",
      adapter: mock,
      stdinText: JSON.stringify({ cwd: workDir, tool_input: { method: "POST", endpoint: "/cloud/v2/universes/1/memory-store:flush" } }),
    });
    assert.equal(JSON.parse(ocOut.stdout).decision, "deny");

    const sessOut = await runHook({
      mode: "session",
      adapter: mock,
      stdinText: JSON.stringify({ cwd: workDir }),
    });
    assert.equal(sessOut.exitCode, 0);
    assert.equal(sessOut.stdout, "");

    const compactOut = await runHook({
      mode: "compact",
      adapter: mock,
      stdinText: JSON.stringify({ cwd: workDir }),
    });
    assert.match(JSON.parse(compactOut.stdout).pointer, /check_luau/);

    const manifestOnlyAdapter = validateAdapter(
      { id: "manifest-only", name: "Manifest Only", facets: { manifest: true }, compile: () => [] },
      "manifest-only.mjs",
    );
    const fallbackOut = await runHook({
      mode: "post-tool-use",
      adapter: manifestOnlyAdapter,
      stdinText: JSON.stringify({ cwd: workDir, tool_input: { file_path: badFile } }),
    });
    assert.equal(fallbackOut.exitCode, 2);
    assert.match(fallbackOut.stderr, /task\.wait\(\)/);

    for (const sub of ["core", "validators", "mcp"]) {
      const dir = join(PACKAGE_ROOT, "scripts", "lib", sub);
      for (const file of readdirSync(dir)) {
        const text = readFileSync(join(dir, file), "utf8");
        assert.equal(text.includes("codex-mock"), false);
        assert.equal(/from\s+["'][^"']*adapters\//.test(text), false);
      }
    }
  } finally {
    rmSync(adapterDir, { recursive: true, force: true });
    rmSync(outDir, { recursive: true, force: true });
    rmSync(workDir, { recursive: true, force: true });
  }
});
