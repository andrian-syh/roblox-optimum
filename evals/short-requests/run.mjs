#!/usr/bin/env node
/**
 * Measures how often a real agent opens a fitting skill on short requests that never name
 * Roblox. Each request runs in a fresh copy of a small game and stops once a skill opened, at
 * the first edit, or at the answer, so a run costs little quota.
 */

import { spawn } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { hasPluginTools, pluginArguments, PLUGIN_TOOLS, stop } from "../session.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const TIMEOUT_MS = 120_000;
const EDIT = /^(?:Edit|Write|MultiEdit|write_file|edit_file|write_to_file|replace_file_content|multi_replace_file_content|apply_patch)$/;
const SKILL_FILE = /roblox-optimum[^"]*?\/skills\/([\w-]+)\/SKILL\.md/;

const USAGE = `Usage: node evals/short-requests/run.mjs --agent claude|antigravity --model <name>
         [--plugin <folder>] [--overlay <folder>] [--limit <n>] [--parallel <n>] [--runs <n>]

--plugin   plugin folder for claude (default: this checkout); antigravity uses its installed copy
--overlay  folder copied over the game first, for example to add a rule or a hook`;

/**
 * How to start each agent, and how to read its tool calls from one event of its stream. Neither
 * gets a permission beyond editing the copy, so a run that needs more ends as denied.
 */
const AGENTS = {
  claude: {
    command: "claude",
    args: (request, { model, plugin }) => [
      "-p", request, "--model", model, "--setting-sources", "project", "--strict-mcp-config", "--permission-mode", "acceptEdits",
      "--max-turns", "12", "--no-session-persistence", "--output-format", "stream-json", "--verbose", ...pluginArguments(plugin), "--allowedTools", PLUGIN_TOOLS,
    ],
    calls: (event) =>
      event.type === "assistant" ? event.message.content.filter((part) => part.type === "tool_use").map((part) => ({ id: part.id, name: part.name, input: part.input })) : [],
    results: (event) =>
      event.type === "user" ? [event.message.content].flat().filter((part) => part.type === "tool_result").map((part) => ({ id: part.tool_use_id, ok: part.is_error !== true })) : [],
    ending: (event) => (event.type === "result" ? "answer" : event.subtype === "init" && !hasPluginTools([event]) ? "no tools" : undefined),
  },
  antigravity: {
    command: "agy",
    args: (request, { model }) => ["-p", request, "--model", model, "--mode", "accept-edits", "--output-format", "stream-json", "--print-timeout", "110s"],
    calls: ({ step_update: step }) => (step?.step_type === "tool" ? [{ id: step.step_index, name: step.tool_name, input: step.tool_info?.parameters }] : []),
    results: ({ step_update: step }) => (step?.step_type === "tool" && step.state !== "ACTIVE" ? [{ id: step.step_index, ok: step.state === "DONE" }] : []),
    ending: ({ event, result }) => (event !== "result" ? undefined : result.denied_actions?.length > 0 ? "denied" : "answer"),
  },
};

function skillOf({ name, input }) {
  if (name === "Skill") return String(input?.skill ?? "").replace(/^roblox-optimum:/, "");
  return SKILL_FILE.exec(JSON.stringify(input ?? {}).replaceAll("\\\\", "/"))?.[1];
}

function runRequest(request, options) {
  const agent = AGENTS[options.agent];
  const game = mkdtempSync(join(tmpdir(), "ro-short-"));
  cpSync(join(HERE, "game"), game, { recursive: true });
  if (options.overlay) cpSync(resolve(options.overlay), game, { recursive: true });

  return new Promise((done, fail) => {
    const child = spawn(agent.command, agent.args(request, options), { cwd: game, stdio: ["ignore", "pipe", "ignore"] });
    const skills = [];
    const asked = new Map();
    let outcome;
    let buffer = "";

    function settle(value) {
      if (outcome) return;
      outcome = value;
      clearTimeout(timer);
      stop(child);
    }

    const timer = setTimeout(() => settle("timeout"), TIMEOUT_MS);
    child.stdout.on("data", (chunk) => {
      const lines = (buffer + chunk).split("\n");
      buffer = lines.pop();
      for (const line of lines) {
        let event;
        try {
          event = JSON.parse(line);
        } catch {
          continue;
        }
        for (const call of agent.calls(event)) {
          const skill = skillOf(call);
          if (skill) asked.set(call.id, skill);
          else if (EDIT.test(call.name)) settle("edit");
        }
        for (const { id, ok } of agent.results(event)) {
          const skill = asked.get(id);
          if (!skill) continue;
          if (ok) skills.push(skill);
          settle(ok ? "skill" : "refused");
        }
        const ending = agent.ending(event);
        if (ending) settle(ending);
      }
    });
    child.on("error", fail);
    child.on("close", () => {
      settle("stopped");
      rmSync(game, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
      done({ skills, outcome });
    });
  });
}

const { values } = parseArgs({
  options: {
    agent: { type: "string" },
    model: { type: "string" },
    plugin: { type: "string", default: resolve(HERE, "..", "..") },
    overlay: { type: "string" },
    limit: { type: "string", default: "99" },
    parallel: { type: "string", default: "3" },
    runs: { type: "string", default: "1" },
  },
});
if (!AGENTS[values.agent] || !values.model) {
  process.stderr.write(`${USAGE}\n`);
  process.exit(2);
}

const cases = JSON.parse(readFileSync(join(HERE, "cases.json"), "utf8")).slice(0, Number(values.limit));
const queue = Array.from({ length: Number(values.runs) }, () => cases).flat();
const results = [];

async function work() {
  while (queue.length > 0) {
    const { request, skills: expected } = queue.shift();
    const { skills, outcome } = await runRequest(request, values);
    const fits = skills.some((skill) => expected.includes(skill));
    results.push({ opened: skills.length > 0, fits, valid: ["skill", "edit", "answer", "refused"].includes(outcome) });
    process.stdout.write(`${fits ? "fits " : skills.length > 0 ? "other" : "none "} ${outcome.padEnd(7)} ${skills.join(", ").padEnd(22)} ${request}\n`);
  }
}

await Promise.all(Array.from({ length: Number(values.parallel) }, work));
const valid = results.filter((result) => result.valid);
const count = (key) => valid.filter((result) => result[key]).length;
process.stdout.write(`${values.agent} ${values.model}: a skill in ${count("opened")} of ${valid.length}, a fitting one in ${count("fits")}; ${results.length - valid.length} run(s) did not count\n`);
