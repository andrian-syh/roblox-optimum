#!/usr/bin/env node
/**
 * Lets Claude Code do the tasks of tasks.json in Blender or in Studio, scores each result with
 * score.py or build.py, and draws it. Every result is kept in its own folder, and a run that is
 * already there is skipped, so a round that stops at a usage limit continues later.
 */

import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { hasPluginTools, hasTool, pluginArguments, PLUGIN_TOOLS, runClaude, serverArguments } from "../session.mjs";
import { findBlender, runBlender } from "./blender.mjs";
import { connect, inPlace, photograph, readPlace, STUDIO_SERVER, STUDIO_TOOLS } from "./studio.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const USAGE = `Usage: node evals/3d/run.mjs --out <folder> --side none --side <name>=<plugin folder>
         [--tool blender|studio] [--set practice|held-out] [--task <id>] [--runs <n>] [--parallel <n>] [--model <name>] [--rescore]

--side     none, or the name of a side and the folder of the plugin to load
--rescore  scores and draws the results in --out again, without new runs

Needs Blender: set BLENDER to its executable, or put it on the PATH. The tasks for Studio also need
Studio with one new Baseplate open and nothing else. They clear that place before every run.`;
const MACHINE = `Blender is installed. The shell here runs one plain command at a time that starts with "blender", such as: blender -b -P build.py. It refuses pipes, redirects, quotes inside quotes, and cd. Work in the current folder without asking me anything, and end with a few sentences on what you made and what you checked.`;
const STUDIO = `Roblox Studio is open with my place, and the tools of the MCP server Roblox_Studio work in it. Build in Edit mode only: no playtest, and no models or assets from elsewhere. Work without asking me anything, and end with a few sentences on what you made and what you checked.`;
const FILES = ["Read", "Write", "Edit", "Glob", "Grep"];
const SHELL = ["Bash(blender *)", "PowerShell(blender *)"];

const { values } = parseArgs({
  options: {
    out: { type: "string" },
    side: { type: "string", multiple: true, default: ["none"] },
    tool: { type: "string", default: "blender" },
    set: { type: "string", default: "practice" },
    task: { type: "string", default: "" },
    runs: { type: "string", default: "1" },
    parallel: { type: "string", default: "3" },
    model: { type: "string", default: "sonnet" },
    rescore: { type: "boolean", default: false },
  },
});
const blender = findBlender();
if (!values.out || !blender) {
  process.stderr.write(`${USAGE}\n`);
  process.exit(2);
}

/** Starts a session with what a task needs, and throws when the run would not measure the side. */
async function ask(task, cwd, plugin) {
  const inStudio = task.tool === "studio";
  const servers = inStudio ? serverArguments("Roblox_Studio", STUDIO_SERVER) : [];
  const tools = [...FILES, ...(inStudio ? STUDIO_TOOLS : SHELL), ...(plugin ? ["Skill", PLUGIN_TOOLS] : [])];
  const work = await runClaude(["--model", values.model, "--permission-mode", "acceptEdits", "--max-turns", "80", ...(plugin ? pluginArguments(plugin) : []), ...servers, "--allowedTools", ...tools], {
    cwd,
    input: `${task.request}\n\n${inStudio ? STUDIO : MACHINE}`,
    minutes: inStudio ? 25 : 15,
    env: { PATH: [dirname(blender), process.env.PATH].join(delimiter) },
  });
  if (work.is_error && /limit/i.test(work.result)) throw new Error(work.result);
  if (plugin && !hasPluginTools(work.events)) throw new Error("the session started without the MCP tools of the plugin");
  if (inStudio && !hasTool(work.events, STUDIO_TOOLS[0])) throw new Error("the session started without the MCP tools of Studio");
  return work;
}

/** Lets one agent do one task in a temporary folder, and keeps what it made. */
async function build(task, folder, plugin) {
  const desk = mkdtempSync(join(tmpdir(), "ro-3d-"));
  try {
    if (task.input) runBlender(blender, join(HERE, task.input.script), join(desk, task.input.file));
    const work = await (task.tool === "studio" ? buildInStudio(task, desk, plugin) : ask(task, desk, plugin));
    cpSync(desk, folder, { recursive: true });
    writeFileSync(join(folder, "events.json"), JSON.stringify(work.events));
    return work;
  } finally {
    rmSync(desk, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
}

/** Clears the place, lets the agent build in it, and saves the place and four pictures of it. */
async function buildInStudio(task, desk, plugin) {
  const studio = await connect();
  try {
    const empty = await emptyPlace(studio);
    const { left } = await inPlace(studio, "restore", empty);
    const clean = await readPlace(studio);
    if (clean.parts.length !== 2 || clean.terrain.cells > 0) throw new Error(`the test place is not empty: ${left} things are left in it`);
    if (task.before) {
      await inPlace(studio, task.before, true);
      writeFileSync(join(desk, "before.json"), JSON.stringify(await readPlace(studio)));
    }
    const work = await ask(task, desk, plugin);
    const place = await readPlace(studio);
    writeFileSync(join(desk, "place.json"), JSON.stringify(place));
    if (place.parts.length > 2) await photograph(studio, place, desk);
    await inPlace(studio, "restore", empty);
    return work;
  } finally {
    studio.close();
  }
}

/** Returns the new Baseplate as it was before the first run, which every run starts from. */
async function emptyPlace(studio) {
  const file = resolve(values.out, "empty-place.json");
  if (!existsSync(file)) {
    const { parts } = await readPlace(studio);
    if (parts.length !== 2) throw new Error("the open place is not a new Baseplate, so it stays untouched");
    writeFileSync(file, JSON.stringify(await inPlace(studio, "keep")));
  }
  return JSON.parse(readFileSync(file, "utf8"));
}

/** Scores and draws what lies in a folder. */
function judge(task, folder) {
  const report = join(folder, "score.json");
  const views = [1, 2, 3, 4].map((number) => join(folder, `view-${number}.jpeg`));
  runBlender(blender, join(HERE, task.tool === "studio" ? "build.py" : "score.py"), task.id, folder, report);
  if (task.tool === "studio") {
    if (existsSync(views[3])) runBlender(blender, join(HERE, "join.py"), join(folder, "sheet.png"), ...views);
  } else if (existsSync(join(folder, task.file))) runBlender(blender, join(HERE, "render.py"), task.id, folder, join(folder, "sheet.png"));
  const problems = Object.entries(JSON.parse(readFileSync(report, "utf8")));
  return { checks: problems.length, failed: Object.fromEntries(problems.filter(([, why]) => why.length > 0)) };
}

async function run({ task, side, plugin, number }) {
  const folder = resolve(values.out, side, `${task.id}-${number}`);
  const summary = join(folder, "summary.json");
  let result = existsSync(summary) ? JSON.parse(readFileSync(summary, "utf8")) : undefined;
  if (result && !values.rescore) return result;
  if (!result) {
    if (values.rescore) return undefined;
    rmSync(folder, { recursive: true, force: true });
    mkdirSync(folder, { recursive: true });
    const work = await build(task, folder, plugin);
    result = {
      task: task.id,
      side,
      number,
      model: work.events.find(({ subtype }) => subtype === "init")?.model,
      seconds: Math.round((work.duration_ms ?? 0) / 1000),
      usd: work.total_cost_usd ?? 0,
      turns: work.num_turns ?? 0,
      reply: work.result,
    };
  }
  Object.assign(result, judge(task, folder));
  writeFileSync(summary, JSON.stringify(result, null, 2));
  return result;
}

const tasks = JSON.parse(readFileSync(join(HERE, "tasks.json"), "utf8")).filter(({ id, set, tool }) => tool === values.tool && set === values.set && id.includes(values.task));
const sides = values.side.map((side) => side.split("=")).map(([side, folder]) => ({ side, plugin: folder && resolve(folder) }));
const queue = Array.from({ length: Number(values.runs) }, (_, i) => tasks.flatMap((task) => sides.map((side) => ({ task, ...side, number: i + 1 })))).flat();
const results = [];

async function work() {
  while (queue.length > 0) {
    const next = queue.shift();
    try {
      const result = await run(next);
      if (!result) continue;
      results.push(result);
      const failed = Object.keys(result.failed);
      process.stdout.write(`${result.side.padEnd(8)} ${result.task.padEnd(8)} ${result.number} ${String(result.checks - failed.length).padStart(2)} of ${result.checks}  ${String(result.seconds).padStart(4)}s  ${failed.join(", ")}\n`);
    } catch (error) {
      process.stdout.write(`${next.side.padEnd(8)} ${next.task.id.padEnd(8)} ${next.number} stopped: ${error.message}\n`);
      if (/limit|MCP tools|place/i.test(error.message)) queue.length = 0;
    }
  }
}

await Promise.all(Array.from({ length: values.tool === "studio" ? 1 : Number(values.parallel) }, work));
for (const { side } of sides) {
  const own = results.filter((result) => result.side === side);
  const failed = own.reduce((sum, result) => sum + Object.keys(result.failed).length, 0);
  const mean = (key) => own.reduce((sum, result) => sum + result[key], 0) / Math.max(own.length, 1);
  process.stdout.write(`${side}: ${failed} faults in ${own.reduce((sum, { checks }) => sum + checks, 0)} checks of ${own.length} models, ${Math.round(mean("seconds"))} s and ${mean("usd").toFixed(2)} USD on average\n`);
}
