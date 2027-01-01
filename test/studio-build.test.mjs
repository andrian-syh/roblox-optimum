/**
 * The client behind check_build, against a stand-in for the MCP server of Studio. What the Luau
 * finds can only be tested in Studio; evals/3d/place.luau builds a town with planted faults for it.
 */

import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

import { checkBuild, checkSource } from "../scripts/lib/mcp/studio-build.mjs";

const dir = mkdtempSync(join(tmpdir(), "ro-studio-"));
after(() => rmSync(dir, { recursive: true, force: true }));

const STAND_IN = `
import { createInterface } from "node:readline";
const studios = JSON.parse(process.argv[2]);
createInterface({ input: process.stdin }).on("line", (line) => {
  const { id, method, params } = JSON.parse(line);
  if (id === undefined) return;
  const text = params.name === "list_roblox_studios" ? JSON.stringify({ studios }) : JSON.stringify(params.arguments ?? null);
  if (studios[0]?.id === "gone" && params.name === "execute_luau") process.exit(1);
  const result = method === "initialize" ? {} : { content: [{ type: "text", text }], isError: params.name === "execute_luau" && studios[0].id === "broken" };
  process.stdout.write("not json\\nnull\\n" + JSON.stringify({ jsonrpc: "2.0", id, method: "ping" }) + "\\n" + JSON.stringify({ jsonrpc: "2.0", id, result }) + "\\n");
});
`;
const standIn = join(dir, "studio.mjs");
writeFileSync(standIn, STAND_IN);
const against = (studios, options) => checkBuild({ file: process.execPath, args: [standIn, JSON.stringify(studios)], ...options });

test("check_build runs in the Edit datamodel of the one open place", async () => {
  const sent = JSON.parse(await against([{ id: "one", name: "Place1" }], { container: "House" }));
  assert.deepEqual([sent.studio_id, sent.datamodel_type], ["one", "Edit"]);
  assert.match(sent.code, /CONTAINER = "\\072\\111\\117\\115\\101"/);
});

test("check_build says what to do when it cannot tell which place is meant", async () => {
  const two = [{ id: "one", name: "Lobby" }, { id: "two", name: "Arena" }];
  await assert.rejects(against([]), /no place is open/);
  await assert.rejects(against(two), /pass studio_id: one \(Lobby\), two \(Arena\)/);
  await assert.rejects(against(two, { studioId: "three" }), /no open Studio has the id three/);
  assert.equal(JSON.parse(await against(two, { studioId: "two" })).studio_id, "two");
  await assert.rejects(against([{ id: "broken", name: "Lobby" }]), /datamodel_type/);
  await assert.rejects(checkBuild({ file: join(dir, "missing.exe") }), /ENOENT/);
  await assert.rejects(checkBuild({ file: null }), /not installed/);
});

test("check_build ends at once when the server of Studio stops", async () => {
  await assert.rejects(against([{ id: "gone", name: "Lobby" }]), /closed the connection/);
});

test("a container name cannot add code to the check", () => {
  const source = checkSource('House" game:Shutdown() --]]\n$&');
  assert.doesNotMatch(source, /Shutdown/);
  assert.equal(source.split("\n").length, checkSource("House").split("\n").length);
});
