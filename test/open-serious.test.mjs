/**
 * The end-of-turn reminder of Claude Code and Codex: once per file, only for serious findings in
 * files the session changed.
 */

import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

import claudeAdapter from "../scripts/lib/adapters/claude-code.mjs";
import codexAdapter from "../scripts/lib/adapters/codex.mjs";
import { isSerious } from "../scripts/lib/core/catalog.mjs";
import { runHook, sessionQueuePath } from "../scripts/lib/core/hooks-handler.mjs";
import { inspect } from "../scripts/lib/validators/luau.mjs";

const SERIOUS = "Sell.OnServerEvent:Connect(function(player, amount)\n\tcash[player] += amount\nend)\n";
const MINOR = "wait(1)\n";
const CLEAN = "task.wait(1)\n";

const work = mkdtempSync(join(tmpdir(), "ro-serious-"));
const sessionsDir = join(work, "sessions");
after(() => rmSync(work, { recursive: true, force: true }));

function session(adapter, id) {
  const run = async (mode, payload) =>
    (await runHook({ mode, adapter, sessionsDir, stdinText: JSON.stringify({ session_id: id, cwd: work, ...payload }) })).stdout;
  return {
    write: (file, code) => {
      writeFileSync(join(work, file), code);
      const tool_input = adapter === codexAdapter ? { command: `*** Begin Patch\n*** Update File: ${file}\n*** End Patch` } : { file_path: join(work, file) };
      return run("post-tool-use", { hook_event_name: "PostToolUse", tool_name: adapter === codexAdapter ? "apply_patch" : "Edit", tool_input });
    },
    stop: (active = false) => run("stop", { hook_event_name: "Stop", stop_hook_active: active }),
    state: sessionQueuePath({ session_id: id }, sessionsDir),
  };
}

for (const adapter of [claudeAdapter, codexAdapter]) {
  test(`${adapter.name}: a serious finding holds the end of the turn once`, async () => {
    const { write, stop } = session(adapter, `${adapter.id}-once`);
    await write("Sell.server.luau", SERIOUS + MINOR);
    assert.equal(await stop(true), "", "a turn that a stop hook already extended ends");
    const reply = JSON.parse(await stop());
    assert.equal(reply.decision, "block");
    assert.match(reply.reason, /Unchecked client value/);
    assert.doesNotMatch(reply.reason, /wait\(\) is deprecated/, "a minor finding never holds the turn");
    assert.equal(await stop(), "");
    await write("Sell.server.luau", `${SERIOUS}\n${MINOR}`);
    assert.equal(await stop(), "", "the same open bug is not raised again");
    await write("Sell.server.luau", CLEAN);
    await write("Sell.server.luau", SERIOUS);
    assert.match(await stop(), /"block"/, "a bug that comes back after a clean version is new");
  });

  test(`${adapter.name}: a clean, minor, repaired, or deleted file ends silently`, async () => {
    const { write, stop, state } = session(adapter, `${adapter.id}-silent`);
    assert.equal(await stop(), "");
    await write("Clean.server.luau", CLEAN);
    await write("Minor.server.luau", MINOR);
    assert.equal(existsSync(state), false, "nothing is stored without a serious finding");
    assert.equal(await stop(), "");
    await write("Fixed.server.luau", SERIOUS);
    await write("Fixed.server.luau", CLEAN);
    assert.equal(existsSync(state), false);
    await write("Gone.server.luau", SERIOUS);
    rmSync(join(work, "Gone.server.luau"));
    assert.equal(await stop(), "");
    await write("Allowed.server.luau", SERIOUS.replace("+= amount", "+= amount -- roblox-optimum: allow(unchecked-client-value)"));
    assert.equal(await stop(), "");
  });
}

test("money, progress, and freezes are serious, and style and deprecations are not", () => {
  for (const code of [SERIOUS, "while true do\nend"]) assert.ok(inspect(code).every(isSerious), code);
  for (const code of [MINOR, "part.Touched:connect(f)"]) assert.ok(inspect(code).length > 0 && !inspect(code).some(isSerious), code);
});
