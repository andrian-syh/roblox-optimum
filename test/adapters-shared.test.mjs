/**
 * Verifies the shared agent conversion: tiers come from each agent's own frontmatter, and an
 * agent without one stops the build instead of defaulting to the expensive tier.
 */

import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { ADAPTER_IDS } from "../scripts/lib/adapters/registry.mjs";
import { agentTier, cleanAgentBody } from "../scripts/lib/adapters/shared/agents.mjs";
import { PACKAGE_ROOT } from "../scripts/lib/core/project.mjs";

test("an agent's tier is read from its effort and maxTurns", () => {
  assert.deepEqual(agentTier({ name: "scout", effort: "low", maxTurns: 15 }), { effort: "low", maxTurns: 15, fast: true });
  assert.equal(agentTier({ name: "auditor", effort: "high", maxTurns: "30" }).maxTurns, 30);
  assert.throws(() => agentTier({ name: "new" }), /must declare effort/);
  assert.throws(() => agentTier({ name: "new", effort: "low" }), /maxTurns/);
});

test("agent bodies lose Claude Code plugin paths and namespaced skill names", () => {
  assert.equal(cleanAgentBody("Read ${CLAUDE_PLUGIN_ROOT}/x via roblox-optimum:eng-review"), "Read x via eng-review");
});

test("helper modules under adapters/shared are never loaded as adapters", () => {
  const shared = readdirSync(join(PACKAGE_ROOT, "scripts", "lib", "adapters", "shared")).map((f) => f.replace(/\.mjs$/, ""));
  for (const name of shared) assert.equal(ADAPTER_IDS.includes(name), false, name);
});

test("an adapter's facets must match what it implements", async () => {
  const { validateAdapter } = await import("../scripts/lib/adapters/contract.mjs");
  const base = { id: "probe", name: "Probe", compile: () => [] };
  assert.throws(() => validateAdapter({ ...base, facets: { hook: true } }, "probe.mjs"), /handleHook/);
  assert.throws(() => validateAdapter({ ...base, facets: { hook: false }, handleHook: () => ({}) }, "probe.mjs"), /handleHook/);
  assert.throws(() => validateAdapter({ ...base, facets: { mcp: "yes" } }, "probe.mjs"), /true or false/);
  assert.doesNotThrow(() => validateAdapter({ ...base, facets: { hook: true }, handleHook: () => ({}) }, "probe.mjs"));
});
