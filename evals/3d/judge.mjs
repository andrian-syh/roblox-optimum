#!/usr/bin/env node
/**
 * Lets a model compare the pictures of two sides for the same task, without the names of the
 * sides. It sees every pair twice with the order swapped, and a side only wins when both answers
 * agree. Pictures settle taste, so this stays apart from the faults that score.py counts.
 */

import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { runClaude } from "../session.mjs";

const TASKS = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "tasks.json"), "utf8"));
const { values } = parseArgs({
  options: {
    out: { type: "string" },
    sides: { type: "string" },
    judge: { type: "string", default: "opus" },
    parallel: { type: "string", default: "3" },
  },
});
const [one, other] = (values.sides ?? "").split(",");
if (!values.out || !other) {
  process.stderr.write("Usage: node evals/3d/judge.mjs --out <folder of run.mjs> --sides <one>,<other> [--judge <model>] [--parallel <n>]\n");
  process.exit(2);
}

/** Asks which of two pictures serves the request better, and returns "first", "second", or "tie" with a reason. */
async function compare(request, first, second) {
  const desk = mkdtempSync(join(tmpdir(), "ro-judge-"));
  try {
    cpSync(first, join(desk, "first.png"));
    cpSync(second, join(desk, "second.png"));
    const input = [
      `A Roblox developer asked two artists for this: "${request}"`,
      "Read first.png and second.png in this folder. Each shows the model of one artist from four sides. The blue block is 5 studs tall, like a player, and does not belong to the model. Models of a set stand in a row.",
      "Which one would the developer rather put into the game? Look at what was asked for, the shape from every side, proportions, clean edges, color, and detail that fits the style. A larger picture or more detail is not better by itself. Say tie when neither is clearly better.",
      'Answer with one JSON object only: {"better":"first|second|tie","why":"one short reason"}',
    ].join("\n\n");
    const { result } = await runClaude(["--model", values.judge, "--tools", "Read", "--allowedTools", "Read", "--max-turns", "6"], { cwd: desk, input, minutes: 4 });
    const verdict = /\{[^{}]*"better"[^{}]*\}/.exec(result)?.[0];
    if (!verdict) throw new Error(`the judge gave no verdict: ${String(result).slice(0, 160)}`);
    return JSON.parse(verdict);
  } finally {
    rmSync(desk, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
}

const sheet = (side, run) => resolve(values.out, side, run, "sheet.png");
const queue = readdirSync(join(values.out, one)).filter((run) => existsSync(sheet(one, run)) && existsSync(sheet(other, run)));
const verdicts = [];

async function work() {
  while (queue.length > 0) {
    const run = queue.shift();
    const { request } = TASKS.find(({ id }) => run.startsWith(`${id}-`));
    try {
      const there = await compare(request, sheet(one, run), sheet(other, run));
      const back = await compare(request, sheet(other, run), sheet(one, run));
      const winner = there.better === "first" && back.better === "second" ? one : there.better === "second" && back.better === "first" ? other : "tie";
      verdicts.push({ run, winner, why: [there.why, back.why] });
      process.stdout.write(`${run.padEnd(12)} ${winner.padEnd(8)} ${there.why}\n`);
    } catch (error) {
      process.stdout.write(`${run.padEnd(12)} stopped: ${error.message}\n`);
      if (/limit/i.test(error.message)) queue.length = 0;
    }
  }
}

await Promise.all(Array.from({ length: Number(values.parallel) }, work));
writeFileSync(join(values.out, `verdicts-${one}-${other}.json`), JSON.stringify(verdicts, null, 2));
const won = (side) => verdicts.filter(({ winner }) => winner === side).length;
process.stdout.write(`${one} ${won(one)}, ${other} ${won(other)}, tie ${won("tie")}\n`);
