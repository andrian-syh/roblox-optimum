/**
 * The client behind check_build and check_screen, against a stand-in for the MCP server of Studio.
 * What the Luau finds can only be tested in Studio; evals/studio/ plants the faults for it.
 */

import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

import { buildSource, checkBuild, checkScreen, screenSource } from "../scripts/lib/mcp/studio-checks.mjs";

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
const against = (studios, options, check = checkBuild) => check({ file: process.execPath, args: [standIn, JSON.stringify(studios)], ...options });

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

test("a Studio that only shows its start page is no open place", async () => {
  const startPage = { id: "start", mode: "Unavailable", name: null, state: "Place is not open" };
  await assert.rejects(against([startPage]), /no place is open/);
  assert.equal(JSON.parse(await against([startPage, { id: "one", name: "Lobby", mode: "Edit" }])).studio_id, "one");
});

test("two checks never run in Studio at the same time", async () => {
  const log = join(dir, "log.txt");
  const slow = join(dir, "slow.mjs");
  writeFileSync(slow, STAND_IN.replace('const text = ', 'const { appendFileSync } = await import("node:fs");\n  appendFileSync(process.argv[3], `${method} ${process.pid}\\n`);\n  const text = ').replace('.on("line", (line)', '.on("line", async (line)'));
  const run = (check) => check({ file: process.execPath, args: [slow, JSON.stringify([{ id: "one", name: "Lobby" }]), log] });
  await Promise.all([run(checkScreen), run(checkBuild), run(checkScreen)]);
  const owners = readFileSync(log, "utf8").trim().split("\n").map((line) => line.split(" ")[1]);
  assert.equal(owners.filter((owner, index) => owner !== owners[index - 1]).length, 3);
});

test("check_build ends at once when the server of Studio stops", async () => {
  await assert.rejects(against([{ id: "gone", name: "Lobby" }]), /closed the connection/);
});

test("check_screen follows the player while a playtest runs", async () => {
  const sent = async (mode, options) => JSON.parse(await against([{ id: "one", name: "Place1", mode }], options, checkScreen));
  const [edit, play] = [await sent("Edit", { screen: "Shop" }), await sent("Play", { devices: false })];
  assert.deepEqual([edit.datamodel_type, play.datamodel_type], ["Edit", "Client"]);
  assert.match(edit.code, /SCREEN = "\\083\\104\\111\\112"\nlocal DEVICES = true\n/);
  assert.match(play.code, /SCREEN = ""\nlocal DEVICES = false\n/);
});

test("a name cannot add code to a check", () => {
  const attack = 'House" game:Shutdown() --]]\n$&';
  for (const source of [buildSource, screenSource]) {
    assert.doesNotMatch(source(attack), /Shutdown/);
    assert.equal(source(attack).split("\n").length, source("House").split("\n").length);
  }
});
