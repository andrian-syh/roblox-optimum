/**
 * Style notes for new code: each rule beside code that looks like a violation and is right, and
 * the limits that keep notes off old code, failed checks, and other layouts.
 */

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import antigravityAdapter from "../scripts/lib/adapters/antigravity.mjs";
import claudeAdapter from "../scripts/lib/adapters/claude-code.mjs";
import codexAdapter from "../scripts/lib/adapters/codex.mjs";
import { evaluateWritePayload, runHook, writtenLines } from "../scripts/lib/core/hooks-handler.mjs";
import { formatReport } from "../scripts/lib/core/report.mjs";
import { inspect, inspectStyle } from "../scripts/lib/validators/luau.mjs";
import { codeShape, invariantCard, runTool } from "../scripts/roblox-mcp.mjs";

const PACKS = new URL("../packs/", import.meta.url);

const script = (functions, variables = "local a = 1") => `-- // VARIABLES // --
${variables}


-- // FUNCTIONS // --
${functions}
`;
const loop = (rest, head = "local QUESTS = {\n\tCollect = { goal = 100 },\n\tBuy = { goal = 2 },\n}") =>
  script(`${DOC}local function start()\n\tfor id, quest in QUESTS do\n\t\tshow(id, quest)\n\tend\n\n${rest}\nend`, head);
const DOC = "--[[\n\tAdds a bonus.\n]]\n";
const rulesOf = (source, options) => inspectStyle(source, options).map((note) => /: ([^.]+)\./.exec(note)[1]);

const RULES = {
  "Function without documentation": {
    bad: [script("local function add(x: number): number\n\treturn x\nend"), script(`${DOC}\nlocal function add(x: number)\n\tprint(x)\nend`)],
    good: [
      script(`${DOC}local function add(x: number): number\n\treturn x\nend`),
      script("--- Adds a bonus.\nlocal function add(x: number)\n\tprint(x)\nend"),
      script(`${DOC}@native\nlocal function add(x: number)\n\tprint(x)\nend`),
      script(`${DOC}local function add(x: number)\n\tlocal function show()\n\t\tprint(x)\n\tend\n\n\tshow()\nend`),
      `${script(`${DOC}local function add(x: number)\n\tprint(x)\nend`)}\n\n-- // INITIALIZATION // --\nfunction Bonus.Start()\n\tadd(1)\nend\n`,
      script(`${DOC}local function add(x: number)\n\ttask.spawn(function()\n\t\tprint(x)\n\tend)\nend`),
    ],
  },
  "Function without types": {
    bad: [script(`${DOC}local function add(x, y: number)\n\tprint(x, y)\nend`), script(`${DOC}local function add(x: number)\n\treturn x\nend`)],
    good: [
      script(`${DOC}function Bonus.add(self, x: { [string]: number }, f: (a: number, b: number) -> (), ...)\n\tprint(x, f, ...)\nend`),
      script(`${DOC}local function first<T>(list: { T }): T?\n\treturn list[1]\nend`),
      script(`${DOC}local function add(x: number)\n\tif x == 0 then\n\t\treturn\n\tend\n\n\tlist(function()\n\t\treturn 1\n\tend)\nend`),
      script(`${DOC}local function add(\n\tx: number,\n\ty: number?\n): number\n\treturn x\nend`),
    ],
  },
  "Comment inside a function": {
    bad: [script(`${DOC}local function add(x: number)\n\t-- first the bonus\n\tprint(x)\nend`), script(`${DOC}local function add(x: number)\n\tprint(x) -- shows it\nend`)],
    good: [
      script(`${DOC}local function add(x: number)\n\t-- selene: allow(unused_variable)\n\tlocal y = "a -- b"\n\t-- roblox-optimum: allow(tick)\n\tprint(x)\nend`),
      script(`${DOC}local function add(x: number)\n\tprint(x)\nend`, "local LIMIT = 5 -- seconds"),
    ],
  },
  "Entry named in the logic": {
    bad: [
      loop('\tprogress("Collect", 1)\n\tprogress("Buy", 1)'),
      loop('\tprogress("Coins", 1)\n\tprogress("Items", 1)', 'local QUESTS = table.freeze({\n\t{ id = "Coins", goal = 100 },\n\t{ id = "Items", goal = 2 },\n})'),
    ],
    good: [
      loop('\tprogress("Collect", 1)'),
      loop('\tprogress("coinsEarned", 1)\n\tprogress("itemsBought", 1)'),
      loop('\tprogress("Coins", 1)\n\tprogress("Items", 1)', 'local QUESTS = {\n\t{ id = "First", kind = "Coins" },\n\t{ id = "Second", kind = "Items" },\n}'),
      loop('\tif type(value) == "Collect" or typeof(value) ~= "Buy" then\n\t\tshow(value)\n\tend'),
      script(`${DOC}local function click()\n\tplay(SOUNDS["Click"], SOUNDS["Hover"])\nend`, "local SOUNDS = {\n\tClick = { volume = 1 },\n\tHover = { volume = 2 },\n}"),
    ],
  },
  "Blank line after a header": {
    bad: ["-- // VARIABLES // --\n\nlocal a = 1\n\n\n-- // INITIALIZATION // --\nprint(a)\n"],
    good: ["-- // VARIABLES // --\n-- | Services | --\nlocal a = 1\n\n\n-- // INITIALIZATION // --\nprint(a)\n"],
  },
  "Variables without group headers": {
    bad: [script("print(1)", Array.from({ length: 45 }, (_, k) => `local a${k} = ${k}`).join("\n"))],
    good: [script("print(1)", `-- | Configuration | --\n${Array.from({ length: 45 }, (_, k) => `local a${k} = ${k}`).join("\n")}`), script("print(1)")],
  },
};

for (const [rule, { bad, good }] of Object.entries(RULES)) {
  test(`${rule} is noted, and code that looks like it is not`, () => {
    for (const source of bad) assert.deepEqual(rulesOf(source), [rule], source);
    for (const source of good) assert.deepEqual(rulesOf(source), [], source);
  });
}

test("a new script gets notes without any header, and one that shows a group header always does", () => {
  const bare = "local a = 1\n\nlocal function add(x)\n\tprint(x, a)\nend\n";
  assert.deepEqual(rulesOf(bare), []);
  assert.deepEqual(rulesOf(bare, { isNewScript: true }), ["Function without documentation", "Function without types"]);
  assert.deepEqual(rulesOf(`-- | Services | --\n${bare}`), ["Function without documentation", "Function without types"]);
  assert.deepEqual(rulesOf(`${DOC}local function add(x: number)\n${"\tprint(x)\n".repeat(45)}end\n`, { isNewScript: true }), ["Script without section headers"]);
  assert.deepEqual(rulesOf("return {\n\tprice = 5,\n}\n", { isNewScript: true }), []);
});

test("a new script follows a project that shows a style of its own", () => {
  const dir = mkdtempSync(join(tmpdir(), "ro-style-"));
  const source = "local function add(x)\n\tprint(x)\nend\n";
  const file = join(dir, "New.luau");
  const payload = { cwd: dir, tool_name: "Write", tool_input: { file_path: file, content: source }, tool_response: { type: "create", structuredPatch: [] } };
  try {
    const long = `${"print(1)\n".repeat(45)}`;
    for (const name of ["New", "Short", "Tiny", "Small"]) writeFileSync(join(dir, `${name}.luau`), source);
    for (const folder of ["Shop", "Pets", "Packages"]) {
      mkdirSync(join(dir, folder));
      writeFileSync(join(dir, folder, "Main.luau"), long);
    }
    assert.equal(evaluateWritePayload(payload).reports.length, 1, "short and vendored scripts prove no style");
    writeFileSync(join(dir, "Shop", "Items.luau"), long);
    assert.equal(evaluateWritePayload(payload).reports.length, 0);
    const game = join(dir, "game");
    mkdirSync(join(game, ".git"), { recursive: true });
    writeFileSync(join(game, "New.luau"), source);
    const inRepository = { ...payload, tool_input: { ...payload.tool_input, file_path: join(game, "New.luau") } };
    assert.equal(evaluateWritePayload(inRepository).reports.length, 1, "scripts outside the repository prove no style");
    writeFileSync(join(dir, "Pets", "Main.luau"), script("print(1)"));
    assert.equal(evaluateWritePayload(payload).reports.length, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("notes need the three-section layout and never count as findings", () => {
  const untidy = RULES["Comment inside a function"].bad[0];
  assert.deepEqual(inspect(untidy), []);
  assert.deepEqual(inspectStyle(untidy.replace(/^-- \/\/ .*$/gm, "")), []);
  assert.deepEqual(inspectStyle(untidy.replaceAll("\n", "\r\n")), inspectStyle(untidy));
});

test("a payload tells which lines are new in the shape of each agent", () => {
  const added = (payload) => [...writtenLines(payload)].filter(Boolean);
  assert.deepEqual(added({ tool_input: { content: "a\nb" }, tool_response: { type: "create", structuredPatch: [] } }), ["a", "b"]);
  assert.deepEqual(added({ tool_input: { content: "a\nb" }, tool_response: { type: "update", structuredPatch: [{ lines: [" a", "+\tb", "-c"] }] } }), ["b"]);
  assert.deepEqual(added({ tool_input: { old_string: "a", new_string: "a\nb" } }), ["b"]);
  assert.deepEqual(added({ tool_input: { command: "*** Begin Patch\n*** Update File: A.luau\n a\n+b\n-c\n*** End Patch" } }), ["b"]);
  assert.deepEqual(added({ toolCall: { name: "write_to_file", args: { TargetFile: "A.luau", CodeContent: "a" } } }), ["a"]);
  assert.deepEqual(added({ toolCall: { name: "x", args: { ReplacementChunks: [{ TargetContent: "a", ReplacementContent: "b" }] } } }), ["b"]);
  assert.deepEqual(added({ tool_input: { content: "a" } }), []);
  assert.deepEqual(added({ toolCall: { name: "write_to_file", args: { CodeContent: "a", Overwrite: true } } }), []);
  assert.deepEqual(added({ tool_input: null, tool_response: "done" }), []);
});

test("a hook notes only the lines of this edit, and none with hazards-only", () => {
  const dir = mkdtempSync(join(tmpdir(), "ro-style-"));
  const file = join(dir, "Bonus.luau");
  const old = "local function old(x)\n\t-- keep this\n\tprint(x)\nend";
  const added = "local function add(x)\n\tprint(x)\nend";
  const payload = { cwd: dir, tool_name: "Edit", tool_input: { file_path: file, old_string: old, new_string: `${old}\n\n${added}` } };
  try {
    writeFileSync(file, script(`${old}\n\n${added}`));
    const { reports } = evaluateWritePayload(payload);
    assert.deepEqual(reports.map(({ status }) => status), ["clean"]);
    assert.deepEqual(reports[0].notes.map((note) => note.split(". ")[0]), ["Line 11: Function without documentation", "Line 11: Function without types"]);
    assert.match(formatReport(reports), /^Style notes for the lines you just wrote/);

    writeFileSync(join(dir, ".roblox-optimum.json"), '{ "lintMode": "hazards-only" }');
    assert.deepEqual(evaluateWritePayload(payload).reports, []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

const UNTIDY = "local function add(x)\n\tprint(x)\nend\n";
const CREATES = {
  "claude-code": (file) => ({ tool_name: "Write", tool_input: { file_path: file, content: UNTIDY }, tool_response: { type: "create", structuredPatch: [] } }),
  codex: () => ({ tool_name: "apply_patch", tool_input: { command: `*** Begin Patch\n*** Add File: New.luau\n${UNTIDY.trimEnd().replace(/^/gm, "+")}\n*** End Patch` } }),
  antigravity: (file) => ({ hookEventName: "PostToolUse", toolCall: { name: "write_to_file", args: { TargetFile: file, CodeContent: UNTIDY } } }),
};

for (const adapter of [claudeAdapter, codexAdapter, antigravityAdapter]) {
  test(`${adapter.name}: open notes in a created script hold the end of the turn once`, async () => {
    const dir = mkdtempSync(join(tmpdir(), "ro-style-"));
    const file = join(dir, "New.luau");
    const run = async (id, mode, payload) =>
      (await runHook({ mode, adapter, sessionsDir: join(dir, "sessions"), stdinText: JSON.stringify({ session_id: id, cwd: dir, ...payload }) })).stdout;
    const stop = (id) => run(id, adapter === antigravityAdapter ? "post-tool-use" : "stop", { hookEventName: "Stop", hook_event_name: "Stop", terminationReason: "model_stop" });
    try {
      writeFileSync(file, UNTIDY);
      await run("a", "post-tool-use", CREATES[adapter.id](file));
      assert.match(await stop("a"), /scripts you created[\s\S]*Function without types/);
      assert.doesNotMatch(await stop("a"), /Function without/);

      await run("b", "post-tool-use", CREATES[adapter.id](file));
      writeFileSync(file, UNTIDY.replace("local", `${DOC}local`).replace("(x)", "(x: number)"));
      assert.doesNotMatch(await stop("b"), /Function without/);

      await run("c", "post-tool-use", CREATES[adapter.id](file));
      rmSync(file);
      assert.doesNotMatch(await stop("c"), /Function without/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
}

const BUILT = [
  ["check_build", "parts", 'local part = Instance.new("Part")\npart.Parent = workspace'],
  ["check_screen", "screens", 'local screen = Instance.new("ScreenGui")\nscreen.Parent = game:GetService("StarterGui")'],
];
const call = (adapter, name, args) =>
  adapter === antigravityAdapter
    ? { hookEventName: "PostToolUse", toolCall: { name: "call_mcp_tool", args: { ServerName: "any", ToolName: name, Arguments: args } } }
    : { tool_name: `mcp__any__${name}`, tool_input: args };

for (const [adapter, [check, things, source]] of [claudeAdapter, codexAdapter, antigravityAdapter].flatMap((one) => BUILT.map((kind) => [one, kind]))) {
  test(`${adapter.name}: ${things} built in Studio are noted once and reminded of until ${check} ran`, async () => {
    const dir = mkdtempSync(join(tmpdir(), "ro-build-"));
    const run = async (id, mode, payload) =>
      (await runHook({ mode, adapter, sessionsDir: join(dir, "sessions"), stdinText: JSON.stringify({ session_id: id, conversationId: id, cwd: dir, ...payload }) })).stdout;
    const stop = (id) => run(id, adapter === antigravityAdapter ? "post-tool-use" : "stop", { hookEventName: "Stop", hook_event_name: "Stop", terminationReason: "model_stop" });
    const tool = async (id, name, args) => {
      const reply = await run(id, "post-tool-use", call(adapter, name, args));
      return adapter === antigravityAdapter ? run(id, "post-tool-use", { hookEventName: "PreInvocation" }) : reply;
    };
    try {
      const other = BUILT.find(([name]) => name !== check)[0];
      assert.doesNotMatch(await tool("a", "execute_luau", { code: "return #game.StarterGui:GetChildren() + #workspace:GetChildren()" }), /check_/, "reading is not building");
      const note = await tool("a", "execute_luau", { code: source });
      assert.match(note, new RegExp(`call ${check}`));
      assert.doesNotMatch(note, new RegExp(other));
      assert.doesNotMatch(await tool("a", "execute_luau", { code: source }), /check_/, "the note comes once");
      await tool("a", other, {});
      assert.match(await stop("a"), new RegExp(`Nobody checked the ${things}`), "the other check does not count");
      assert.doesNotMatch(await stop("a"), /Nobody checked/, "the reminder comes once");

      await tool("b", "execute_luau", { code: source });
      await tool("b", check, {});
      assert.doesNotMatch(await stop("b"), /Nobody checked/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
}

test("the scripts that agents copy pass every check and note", () => {
  const pages = readdirSync(PACKS, { recursive: true }).filter((page) => page.endsWith(".md") && !page.endsWith("section-layout.md"));
  assert.ok(pages.length > 50);
  for (const page of pages) {
    const blocks = [...readFileSync(new URL(page.replaceAll("\\", "/"), PACKS), "utf8").replace(/\r\n/g, "\n").matchAll(/```lua\n([\s\S]*?)```/g)].map(([, code]) => code);
    for (const block of blocks) assert.deepEqual([...inspect(block), ...inspectStyle(block)], [], `${page}: ${block.slice(0, 80)}`);
  }
});

test("check_luau keeps its notes off code that was there before", () => {
  const { content, structuredContent } = runTool("check_luau", { source: RULES["Comment inside a function"].bad[0], path: "Bonus.luau" });
  assert.equal(structuredContent.clean, true);
  assert.equal(structuredContent.notes.length, 1);
  assert.match(content[0].text, /^No findings in Bonus\.luau\.[\s\S]*Apply them only to code you write now/);
  assert.doesNotMatch(content[0].text, /just wrote/);
});

test("get_standards hands out the model script beside the card", () => {
  assert.match(codeShape(), /-- \| Services \| --[\s\S]*One job for each script/);
  assert.notEqual(invariantCard(), "");
});
