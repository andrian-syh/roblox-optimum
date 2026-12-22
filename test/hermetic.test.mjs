/**
 * Confirms the shared test setup isolates the cache and network for this process and for
 * the CLI processes tests spawn.
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";

test("tests run offline against a cache dir of their own", () => {
  assert.equal(process.env.ROBLOX_OPTIMUM_OFFLINE, "1");
  assert.match(process.env.ROBLOX_OPTIMUM_CACHE_DIR ?? "", /roblox-optimum-test-cache-/);
  const child = spawnSync(process.execPath, ["-e", "process.stdout.write(process.env.ROBLOX_OPTIMUM_OFFLINE ?? '')"], { encoding: "utf8" });
  assert.equal(child.stdout, "1");
});
