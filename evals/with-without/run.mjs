#!/usr/bin/env node
/**
 * Compares finished work with and without the plugin on the small game of the short requests.
 * A second model that is not told which side it reads answers yes or no to the checks of each
 * task, from the changed files and the last message.
 */

import { spawn, spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const HERE = dirname(fileURLToPath(import.meta.url));
const GAME = join(HERE, "..", "short-requests", "game");
const ISOLATED = ["--setting-sources", "project", "--strict-mcp-config", "--no-session-persistence", "--output-format", "json"];
const TRACES = /roblox-optimum:?[\w-]*|check_luau|get_standards|\b(?:build-game|eng-(?:luau|review|debug)|ui-ux-(?:design|systems))\b/g;

const { values } = parseArgs({
  options: {
    model: { type: "string", default: "sonnet" },
    judge: { type: "string", default: "opus" },
    side: { type: "string", default: "with,without" },
    task: { type: "string", default: "" },
    tasks: { type: "string", default: join(HERE, "tasks.json") },
    plugin: { type: "string", default: resolve(HERE, "..", "..") },
    runs: { type: "string", default: "1" },
    parallel: { type: "string", default: "4" },
    out: { type: "string" },
  },
});

/** Runs Claude Code without the settings, plugins, and memory of the user. */
function claude(args, { cwd, input, minutes }) {
  return new Promise((done, fail) => {
    const child = spawn("claude", ["-p", ...ISOLATED, ...args], { cwd, stdio: ["pipe", "pipe", "ignore"], env: { ...process.env, CLAUDE_CODE_DISABLE_CLAUDE_MDS: "1" } });
    let output = "";
    let late = false;
    const timer = setTimeout(() => {
      late = true;
      if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(child.pid), "/t", "/f"], { stdio: "ignore" });
      else child.kill();
    }, minutes * 60_000);
    child.stdout.on("data", (chunk) => (output += chunk));
    child.on("error", fail);
    child.on("close", () => {
      clearTimeout(timer);
      try {
        done(JSON.parse(output));
      } catch {
        done({ is_error: true, result: late ? "timeout" : output.slice(0, 200) });
      }
    });
    child.stdin.end(input);
  });
}

function git(cwd, ...args) {
  return spawnSync("git", ["-c", "user.name=eval", "-c", "user.email=eval@localhost", "-c", "core.autocrlf=false", ...args], { cwd, encoding: "utf8" }).stdout;
}

async function judge({ request, checks }, reply, diff, cwd) {
  const input = [
    `A developer asked a coding agent for this in a small Roblox game: "${request}"`,
    `The game before the change:\n${git(cwd, "show", "HEAD:src/server/PlayerData.server.luau")}\n${git(cwd, "show", "HEAD:src/server/Shop.server.luau")}\n${git(cwd, "show", "HEAD:src/client/ShopUi.client.luau")}`,
    `The change as a diff (empty when no file changed):\n${diff}`,
    `The last message of the agent:\n${reply}`.replace(TRACES, "a tool"),
    `Decide for each statement whether it is true of this work. Read the code closely, trust no claim it does not show, and answer false when in doubt.\n${checks.map((check, i) => `${i + 1}. ${check}`).join("\n")}`,
    `Answer with one JSON object only: {"answers":[${checks.map(() => "true|false").join(",")}],"why":["one short reason for each"]}`,
  ].join("\n\n");
  const { result } = await claude(["--model", values.judge, "--tools", "", "--max-turns", "1"], { cwd: tmpdir(), input, minutes: 4 });
  const json = /\{\s*"answers"[\s\S]*?"why"[\s\S]*?\]\s*\}/.exec(result)?.[0];
  if (!json) throw new Error(`the judge gave no verdict: ${result}`);
  const verdict = JSON.parse(json);
  if (verdict.answers.length !== checks.length) throw new Error("the judge skipped a statement");
  return verdict;
}

async function runTask(task, side) {
  const game = mkdtempSync(join(tmpdir(), "ro-work-"));
  try {
    cpSync(GAME, game, { recursive: true });
    git(game, "init", "-q");
    git(game, "add", "-A");
    git(game, "commit", "-qm", "start");
    const plugin = side === "with" ? ["--plugin-dir", values.plugin, "--allowedTools", "mcp__plugin_roblox-optimum_roblox-optimum"] : [];
    const work = await claude(["--model", values.model, "--permission-mode", "acceptEdits", "--max-turns", "60", ...plugin], { cwd: game, input: task.request, minutes: 8 });
    git(game, "add", "-A");
    const diff = git(game, "diff", "--cached", "HEAD");
    const verdict = work.is_error ? undefined : await judge(task, work.result, diff, game);
    return { request: task.request, side, seconds: Math.round((work.duration_ms ?? 0) / 1000), usd: work.total_cost_usd ?? 0, lines: diff.split("\n").filter((line) => /^[+-](?![+-])/.test(line)).length, verdict, reply: work.result, diff };
  } catch (error) {
    return { request: task.request, side, error: String(error) };
  } finally {
    rmSync(game, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
}

const tasks = JSON.parse(readFileSync(values.tasks, "utf8")).filter(({ request }) => request.includes(values.task));
const round = tasks.flatMap((task) => values.side.split(",").map((side) => [task, side]));
const queue = Array.from({ length: Number(values.runs) }, () => round).flat();
const results = [];

async function work() {
  while (queue.length > 0) {
    const result = await runTask(...queue.shift());
    results.push(result);
    if (!result.verdict && /hit your .*limit/.test(result.error ?? result.reply)) queue.length = 0;
    const passed = result.verdict?.answers.map((answer) => (answer ? "+" : "-")).join("") ?? "none";
    process.stdout.write(`${result.side.padEnd(8)} ${passed.padEnd(5)} ${String(result.seconds ?? "").padStart(4)}s ${String(result.lines ?? "").padStart(4)} lines  ${result.request}${result.verdict ? "" : `  ${result.error ?? result.reply}`}\n`);
    if (values.out) {
      mkdirSync(values.out, { recursive: true });
      writeFileSync(join(values.out, "results.json"), JSON.stringify(results, null, 2));
    }
  }
}

await Promise.all(Array.from({ length: Number(values.parallel) }, work));
for (const side of values.side.split(",")) {
  const judged = results.filter((result) => result.side === side && result.verdict);
  const answers = judged.flatMap((result) => result.verdict.answers);
  const mean = (key) => Math.round(judged.reduce((sum, result) => sum + result[key], 0) / Math.max(judged.length, 1));
  process.stdout.write(`${side}: ${answers.filter(Boolean).length} of ${answers.length} checks in ${judged.length} tasks, ${mean("seconds")} s and ${mean("lines")} changed lines on average\n`);
}
