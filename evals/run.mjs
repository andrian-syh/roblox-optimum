#!/usr/bin/env node
/**
 * Runs fast deterministic pack/MCP/validator/trigger-schema evals (`--fast`), or measures live
 * Claude skill routing against `trigger-queries.json` across all skills.
 */

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";

import { loadPacks, parseFrontmatter } from "../scripts/lib/core/pack-loader.mjs";
import { inspect, inspectHazardsOnly } from "../scripts/lib/validators/luau.mjs";
import { classify } from "../scripts/lib/validators/open-cloud.mjs";
import { checkAssetSpec } from "../scripts/lib/validators/ugc-assets.mjs";
import { checkUiSpec } from "../scripts/lib/validators/ui-a11y.mjs";
import { handle } from "../scripts/roblox-mcp.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const QUERY_TIMEOUT_MS = 120_000;

const ALLOWED_PROMPT_KEYS = new Set([
  "schema_version",
  "name",
  "description",
  "tags",
  "plugins",
  "runs",
  "expected_outcome",
  "model",
  "max_turns",
  "timeout_seconds",
  "allowed_tools",
  "disallowed_tools",
  "append_system_prompt",
  "env",
]);

const ALLOWED_GRADER_TYPES = new Set(["regex", "tool_used", "tool_order", "file_exists", "llm", "baseline"]);

const USAGE = `Usage: node evals/run.mjs [--fast] [--skill <name>] [--runs <n>] [--model <name>] [--limit <n>] [--with-mcp]

With --fast, runs deterministic pack, MCP, validator, connected-skill, trigger-schema, and
case-format checks offline in seconds. Without --fast, runs live Claude routing sessions.`;

function firstSkill(query, model, withMcp) {
  const args = [
    "-p",
    query,
    "--model",
    model,
    "--plugin-dir",
    ROOT,
    "--tools",
    "Skill",
    "--no-session-persistence",
    "--output-format",
    "stream-json",
    "--verbose",
  ];
  if (!withMcp) args.push("--strict-mcp-config");
  const child = spawn("claude", args, {
    env: { ...process.env, ROBLOX_OPTIMUM: "off" },
    stdio: ["ignore", "pipe", "ignore"],
  });

  return new Promise((resolveRun, rejectRun) => {
    let buffer = "";
    let settled = false;

    const finish = (skill) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      child.kill();
      resolveRun(skill);
    };

    const timer = setTimeout(() => finish(null), QUERY_TIMEOUT_MS);

    child.on("error", (error) => {
      settled = true;
      clearTimeout(timer);
      rejectRun(error);
    });
    child.on("close", () => finish(null));

    child.stdout.on("data", (chunk) => {
      buffer += chunk;
      const lines = buffer.split("\n");
      buffer = lines.pop();

      for (const line of lines) {
        const event = parseLine(line);
        if (event?.type === "result") return finish(null);
        if (event?.type !== "assistant") continue;

        const call = event.message.content.find((part) => part.type === "tool_use");
        if (call) return finish(call.name === "Skill" ? String(call.input?.skill ?? "") : `tool:${call.name}`);
      }
    });
  });
}

function parseLine(line) {
  try {
    return JSON.parse(line);
  } catch {
    return null;
  }
}

async function evaluateSkill(skill, options) {
  const queries = JSON.parse(readFileSync(join(ROOT, "skills", skill, "evals", "trigger-queries.json"), "utf8")).slice(
    0,
    options.limit,
  );
  let failures = 0;

  for (const { query, should_trigger: shouldTrigger } of queries) {
    const fired = [];
    for (let run = 0; run < options.runs; run++) fired.push(await firstSkill(query, options.model, options.withMcp));

    const rate = fired.filter((name) => name?.endsWith(`:${skill}`) || name === skill).length / options.runs;
    const passed = shouldTrigger ? rate > 0.5 : rate < 0.5;
    if (!passed) failures++;

    const loaded = [...new Set(fired.map((name) => name || "none"))].join(", ");
    console.log(`${passed ? "pass" : "FAIL"} ${shouldTrigger ? "should " : "near-miss"} rate ${rate.toFixed(2)} [${loaded}] ${query}`);
  }

  console.log(`${skill}: ${queries.length - failures}/${queries.length} passed\n`);
  return failures;
}

function verifyMcpCheck(check) {
  const res = handle({
    jsonrpc: "2.0",
    id: check.id,
    method: "tools/call",
    params: { name: check.tool, arguments: check.arguments },
  });
  assert.ok(res?.result, `${check.id}: missing MCP result`);
  const { result } = res;
  const exp = check.expect ?? {};
  const text = result.content?.map((c) => c.text).join("\n") ?? "";

  if (exp.isError !== undefined) assert.equal(result.isError, exp.isError, `${check.id}: isError`);
  if (exp.clean !== undefined) assert.equal(result.structuredContent?.clean, exp.clean, `${check.id}: clean`);
  if (exp.count !== undefined) assert.equal(result.structuredContent?.count, exp.count, `${check.id}: count`);
  if (exp.minCount !== undefined) assert.ok((result.structuredContent?.count ?? 0) >= exp.minCount, `${check.id}: minCount`);
  if (exp.tier !== undefined) assert.equal(result.structuredContent?.tier, exp.tier, `${check.id}: tier`);
  if (exp.decision !== undefined) assert.equal(result.structuredContent?.decision, exp.decision, `${check.id}: decision`);
  for (const snippet of exp.textIncludes ?? []) {
    assert.ok(text.includes(snippet), `${check.id}: expected output to include "${snippet}"`);
  }
  for (const packName of exp.packsInclude ?? []) {
    assert.ok(
      result.structuredContent?.packs?.some((p) => p.name === packName),
      `${check.id}: expected pack "${packName}"`,
    );
  }
  const codes = new Set((result.structuredContent?.findings ?? []).map((f) => f.code));
  for (const code of exp.findingCodes ?? []) {
    assert.ok(codes.has(code), `${check.id}: expected finding code "${code}"`);
  }
}

function verifyEvalCases(allSkills) {
  const casesDir = join(ROOT, "evals", "cases");
  assert.ok(existsSync(casesDir), "evals/cases directory must exist");
  const caseDirs = readdirSync(casesDir)
    .filter((name) => statSync(join(casesDir, name)).isDirectory())
    .sort();
  assert.ok(caseDirs.length >= allSkills.length, "expected at least one eval case for each skill");

  const coveredSkills = new Set();
  for (const caseName of caseDirs) {
    const dir = join(casesDir, caseName);
    const promptPath = join(dir, "prompt.md");
    assert.ok(existsSync(promptPath), `${caseName}: missing prompt.md`);
    const { fields, body } = parseFrontmatter(readFileSync(promptPath, "utf8"));
    for (const key of Object.keys(fields)) {
      assert.ok(ALLOWED_PROMPT_KEYS.has(key), `${caseName}/prompt.md: unknown frontmatter key "${key}"`);
    }
    if (fields.max_turns !== undefined) {
      const n = Number(fields.max_turns);
      assert.ok(Number.isInteger(n) && n >= 1 && n <= 200, `${caseName}: invalid max_turns`);
    }
    if (fields.timeout_seconds !== undefined) {
      const n = Number(fields.timeout_seconds);
      assert.ok(Number.isInteger(n) && n >= 1 && n <= 3600, `${caseName}: invalid timeout_seconds`);
    }
    if (fields.runs !== undefined) {
      const n = Number(fields.runs);
      assert.ok(Number.isInteger(n) && n >= 1 && n <= 50, `${caseName}: invalid runs`);
    }
    assert.ok(body.trim().length > 20, `${caseName}/prompt.md: prompt body is too short`);

    const gradersDir = join(dir, "graders");
    assert.ok(existsSync(gradersDir), `${caseName}: missing graders/`);
    const graderFiles = readdirSync(gradersDir).filter((f) => f.endsWith(".md"));
    assert.ok(graderFiles.length >= 1, `${caseName}: needs at least one grader`);

    for (const gf of graderFiles) {
      const parsed = parseFrontmatter(readFileSync(join(gradersDir, gf), "utf8"));
      const type = parsed.fields.type;
      assert.ok(ALLOWED_GRADER_TYPES.has(type), `${caseName}/${gf}: invalid grader type "${type}"`);
      if (parsed.fields.arm !== undefined) {
        assert.ok(["with-only", "both"].includes(parsed.fields.arm), `${caseName}/${gf}: invalid arm "${parsed.fields.arm}"`);
      }
      if (type === "regex") {
        assert.ok(typeof parsed.fields.pattern === "string" && parsed.fields.pattern.length > 0, `${caseName}/${gf}: missing regex pattern`);
        const re = new RegExp(parsed.fields.pattern, parsed.fields.flags ?? "");
        if (parsed.fields.match !== undefined) {
          assert.ok(
            parsed.fields.match === "contains" || parsed.fields.match === "not_contains" || /^count:\d+$/.test(parsed.fields.match),
            `${caseName}/${gf}: invalid match "${parsed.fields.match}"`,
          );
        }
        if (gf === "no-legacy-globals.md") {
          assert.equal(re.test("wait(1)"), true, "no-legacy-globals must catch wait(1)");
          assert.equal(re.test("spawn(fn)"), true, "no-legacy-globals must catch spawn(fn)");
          assert.equal(re.test("task.wait(1)"), false, "no-legacy-globals must allow task.wait(1)");
          assert.equal(re.test("await(1)"), false, "no-legacy-globals must allow await(1)");
          assert.equal(re.test("foo_wait(1)"), false, "no-legacy-globals must allow foo_wait(1)");
          assert.equal(re.test("myspawn(fn)"), false, "no-legacy-globals must allow myspawn(fn)");
        }
      }
      if (type === "tool_used") {
        assert.ok(typeof parsed.fields.tool === "string" && parsed.fields.tool.length > 0, `${caseName}/${gf}: missing tool`);
        if (parsed.fields.input_match !== undefined) {
          const im = new RegExp(parsed.fields.input_match);
          if (parsed.fields.tool === "Skill") {
            for (const s of allSkills) {
              if (im.test(`{"skill":"${s.name}"}`)) coveredSkills.add(s.name);
            }
          }
        }
      }
      if (type === "llm") {
        assert.ok(parsed.body.includes("PASS") && parsed.body.includes("FAIL"), `${caseName}/${gf}: llm rubric needs PASS and FAIL`);
      }
    }
  }
  for (const s of allSkills) {
    assert.ok(coveredSkills.has(s.name), `evals/cases missing Skill grader coverage for ${s.name}`);
  }
  return caseDirs.length;
}

/**
 * Executes deterministic offline evaluations across packs, MCP skills, validators, triggers, and cases.
 */
export async function runFastEval() {
  const catalog = loadPacks(ROOT);
  const packMap = new Map(catalog.packs.map((p) => [p.name, p]));
  const evalPacksDir = join(ROOT, "evals", "packs");
  const evalFiles = readdirSync(evalPacksDir).filter((f) => f.endsWith(".eval.json")).sort();
  assert.equal(evalFiles.length, catalog.packs.length, "every pack must have an evals/packs/<pack>.eval.json file");

  const market = JSON.parse(readFileSync(join(ROOT, ".claude-plugin", "marketplace.json"), "utf8"));
  const marketNames = new Set((market.plugins ?? []).map((p) => p.name));
  const allSkills = handle({ jsonrpc: "2.0", id: 1, method: "skills/list", params: {} }).result.skills;
  const allUris = new Set(allSkills.map((s) => s.uri));
  assert.equal(allSkills.length, catalog.skills.length, "MCP skills/list must serve every pack skill");

  let checkCount = 0;
  let totalQueries = 0;

  for (const file of evalFiles) {
    const spec = JSON.parse(readFileSync(join(evalPacksDir, file), "utf8"));
    const pack = packMap.get(spec.pack);
    assert.ok(pack, `pack "${spec.pack}" from ${file} must exist in packs/`);
    assert.ok(marketNames.has(`roblox-optimum-${spec.pack}`), `marketplace missing roblox-optimum-${spec.pack}`);

    assert.deepEqual(pack.skills.map((s) => s.name).sort(), [...spec.skills].sort(), `${spec.pack}: skills mismatch`);
    assert.deepEqual(pack.agents.map((a) => a.name).sort(), [...spec.agents].sort(), `${spec.pack}: agents mismatch`);

    const listed = handle({ jsonrpc: "2.0", id: 2, method: "skills/list", params: { pack: spec.pack } }).result.skills;
    assert.deepEqual(listed.map((s) => s.name).sort(), [...spec.skills].sort(), `${spec.pack}: MCP skills/list mismatch`);
    checkCount++;

    for (const skill of pack.skills) {
      const got = handle({ jsonrpc: "2.0", id: 3, method: "skills/get", params: { uri: skill.uri } }).result;
      assert.equal(got.skill.name, skill.name);
      assert.match(got.skill.digest, /^[0-9a-f]{64}$/);
      const resRead = handle({ jsonrpc: "2.0", id: 4, method: "resources/read", params: { uri: skill.uri } }).result;
      assert.ok(resRead.contents[0].text.includes("## Connected skills"), `${skill.name}: resource missing Connected skills`);
      checkCount++;
    }

    for (const linkCheck of spec.connectedSkillChecks ?? []) {
      const fromSkill = pack.skills.find((s) => s.name === linkCheck.from);
      assert.ok(fromSkill, `${spec.pack}: unknown skill ${linkCheck.from} in connectedSkillChecks`);
      for (const targetUri of linkCheck.mustLink) {
        assert.ok(allUris.has(targetUri), `${linkCheck.from}: unknown target URI ${targetUri}`);
        assert.ok(fromSkill.body.includes(targetUri), `${linkCheck.from}: missing connected link ${targetUri}`);
      }
      checkCount++;
    }

    for (const mcpCheck of spec.mcpChecks ?? []) {
      verifyMcpCheck(mcpCheck);
      checkCount++;
    }

    for (const skill of pack.skills) {
      const rawQueries = readFileSync(join(skill.dir, "evals", "trigger-queries.json"), "utf8");
      const syncedRaw = readFileSync(join(ROOT, "skills", skill.name, "evals", "trigger-queries.json"), "utf8");
      assert.equal(rawQueries, syncedRaw, `${skill.name}: trigger-queries.json out of sync with skills/`);
      const queries = JSON.parse(rawQueries);
      assert.ok(Array.isArray(queries), `${skill.name}: trigger-queries.json must be an array`);

      const seen = new Set();
      let pos = 0;
      let neg = 0;
      for (const item of queries) {
        assert.equal(typeof item.query, "string", `${skill.name}: query must be string`);
        assert.ok(item.query.trim().length > 0, `${skill.name}: query must be non-empty`);
        assert.equal(typeof item.should_trigger, "boolean", `${skill.name}: should_trigger must be boolean`);
        const norm = item.query.trim().toLowerCase();
        assert.ok(!seen.has(norm), `${skill.name}: duplicate trigger query "${item.query}"`);
        seen.add(norm);
        if (item.should_trigger) pos++;
        else neg++;
      }

      const exp = spec.triggerExpectations?.[skill.name] ?? { minPositive: 8, minNegative: 8 };
      assert.ok(pos >= exp.minPositive, `${skill.name}: expected >= ${exp.minPositive} positive queries, got ${pos}`);
      assert.ok(neg >= exp.minNegative, `${skill.name}: expected >= ${exp.minNegative} negative queries, got ${neg}`);
      totalQueries += queries.length;
      checkCount++;
    }

    console.log(`pass pack ${spec.pack}: ${pack.skills.length} skill(s), ${spec.mcpChecks.length} MCP check(s)`);
  }

  assert.equal(inspectHazardsOnly("-- // FUNCTIONS // --\nlocal function f() end\n-- // VARIABLES // --\nlocal x = 1").length, 0);
  assert.ok(inspect("-- // FUNCTIONS // --\nlocal function f() end\n-- // VARIABLES // --\nlocal x = 1").length > 0);
  assert.equal(classify("GET", "/cloud/v2/universes/1/data-stores").tier, "R");
  assert.equal(classify("POST", "/cloud/v2/universes/1/memory-store:flush").tier, "deny");
  assert.equal(checkAssetSpec({ kind: "accessory", triangles: 3000, scaleUnit: "stud", textureSize: 1024 }).clean, true);
  assert.equal(checkAssetSpec({ kind: "accessory", triangles: 4500 }).clean, false);
  assert.equal(checkUiSpec({ platform: "mobile", width: 48, height: 48, contrastRatio: 4.5 }).clean, true);
  assert.equal(checkUiSpec({ platform: "mobile", width: 32, height: 32 }).clean, false);
  checkCount += 4;

  const caseCount = verifyEvalCases(allSkills);
  console.log(
    `\neval:fast passed (${evalFiles.length} packs, ${allSkills.length} skills, ${totalQueries} trigger queries, ${caseCount} two-arm cases, ${checkCount} assertion groups)`,
  );
  return { packs: evalFiles.length, skills: allSkills.length, totalQueries, caseCount, checkCount };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const { values } = parseArgs({
    options: {
      fast: { type: "boolean", default: false },
      skill: { type: "string" },
      runs: { type: "string", default: "1" },
      model: { type: "string", default: "sonnet" },
      limit: { type: "string" },
      "with-mcp": { type: "boolean" },
      help: { type: "boolean" },
    },
  });

  if (values.help) {
    console.log(USAGE);
    process.exit(0);
  }

  if (values.fast) {
    await runFastEval();
    process.exit(0);
  }

  const options = {
    runs: Number(values.runs),
    model: values.model,
    withMcp: values["with-mcp"] === true,
    limit: values.limit === undefined ? undefined : Number(values.limit),
  };

  if (!Number.isInteger(options.runs) || options.runs < 1 || (options.limit !== undefined && !(options.limit > 0))) {
    console.error(USAGE);
    process.exit(2);
  }

  const available = readdirSync(join(ROOT, "skills")).filter((name) => statSync(join(ROOT, "skills", name)).isDirectory());
  if (values.skill && !available.includes(values.skill)) {
    console.error(`Unknown skill "${values.skill}". Available: ${available.join(", ")}`);
    process.exit(2);
  }
  const skills = values.skill ? [values.skill] : available;
  let failures = 0;
  for (const skill of skills) failures += await evaluateSkill(skill, options);
  process.exit(failures === 0 ? 0 : 1);
}
