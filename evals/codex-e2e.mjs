#!/usr/bin/env node
/**
 * Installs this checkout into a throwaway Codex home and drives the real Codex CLI with a
 * scripted model and a fake Roblox Studio server. It needs `codex` on the PATH, and no account:
 * every model request goes to a local server that answers with the next scripted tool call.
 */

import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const STUDIO = join(ROOT, "evals", "fake-studio.mjs");
const MODEL = "gpt-6.1-sol";
const RUN_TIMEOUT_MS = 60_000;
const ROLE_MARK = "## Access in Codex";
const RESTART = "/cloud/v2/universes/1:restartServers";

const work = mkdtempSync(join(tmpdir(), "ro-codex-e2e-"));
const home = join(work, "home");
const project = join(work, "game");
const subfolder = join(project, "src", "deep");
const studioLog = join(work, "studio.log");
const env = { ...process.env, CODEX_HOME: home, STUDIO_LOG: studioLog };

const quote = (value) => (/^[\w./:=-]+$/.test(value) ? value : JSON.stringify(value));
const command = (args) => ["codex", ...args].map(quote).join(" ");

function codex(...args) {
  const run = spawnSync(command(args), { shell: true, env, encoding: "utf8", timeout: RUN_TIMEOUT_MS });
  assert.equal(run.status, 0, `codex ${args.join(" ")} failed:\n${run.stdout}${run.stderr}`);
  return run.stdout;
}

const script = (input) => ({ type: "custom_tool_call", name: "exec", namespace: "functions", input });
const call = (tool, input) =>
  script(`try { text(await tools.${tool}(${JSON.stringify(input)})); } catch (error) { text("REFUSED " + error); }`);
const patch = (...lines) => call("apply_patch", ["*** Begin Patch", ...lines, "*** End Patch"].join("\n"));
const openCloud = (input) => call("mcp__Roblox_Studio__open_cloud_invoke", input);
const spawnRole = (role) => ({
  type: "function_call",
  name: "spawn_agent",
  namespace: "collaboration",
  arguments: JSON.stringify({ agent_type: role, task_name: role, message: "Find remotes", fork_turns: "none" }),
});

/**
 * Serves the Responses API from a queue of scripted items and records every request body.
 * Requests of a subagent take their items from `role`, so both conversations stay in order.
 */
function startModel() {
  const state = { main: [], role: [], tokens: 10, requests: [] };
  const server = createServer((request, response) => {
    let raw = "";
    request.on("data", (chunk) => (raw += chunk));
    request.on("end", () => {
      if (request.method !== "POST") {
        response.writeHead(404).end();
        return;
      }
      const isRole = raw.includes(ROLE_MARK);
      const turn = state.requests.push({ isRole, input: JSON.parse(raw).input ?? [] });
      const item = (isRole ? state.role : state.main).shift() ?? {
        type: "message",
        role: "assistant",
        content: [{ type: "output_text", text: "done" }],
      };
      const events = [
        { type: "response.created", response: { id: `r${turn}` } },
        { type: "response.output_item.done", output_index: 0, item: { id: `i${turn}`, call_id: `c${turn}`, status: "completed", ...item } },
        {
          type: "response.completed",
          response: {
            id: `r${turn}`,
            usage: { input_tokens: state.tokens, input_tokens_details: null, output_tokens: 1, output_tokens_details: null, total_tokens: state.tokens + 1 },
          },
        },
      ];
      response.writeHead(200, { "content-type": "text/event-stream" });
      response.end(events.map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join(""));
    });
  });
  return new Promise((ready) => server.listen(0, "127.0.0.1", () => ready({ state, server, port: server.address().port })));
}

function writeConfig(port) {
  const text = JSON.stringify;
  writeFileSync(
    join(home, "config.toml"),
    [
      `model = ${text(MODEL)}`,
      'model_provider = "scripted"',
      'approval_policy = "never"',
      'sandbox_mode = "danger-full-access"',
      "[model_providers.scripted]",
      'name = "scripted"',
      `base_url = "http://127.0.0.1:${port}/v1"`,
      'wire_api = "responses"',
      "[mcp_servers.Roblox_Studio]",
      `command = ${text(process.execPath)}`,
      `args = [${text(STUDIO)}]`,
      'default_tools_approval_mode = "approve"',
      "[mcp_servers.Roblox_Studio.env]",
      `STUDIO_LOG = ${text(studioLog)}`,
      "",
    ].join("\n"),
  );
}

/**
 * Trusts the plugin hooks inside the throwaway home, the way a user does in `/hooks`.
 */
function trustHooks() {
  return new Promise((done, fail) => {
    const server = spawn(command(["app-server"]), { shell: true, env, stdio: ["pipe", "pipe", "ignore"] });
    const timer = setTimeout(() => finish(new Error("codex app-server did not answer")), RUN_TIMEOUT_MS);
    const send = (message) => server.stdin.write(`${JSON.stringify(message)}\n`);
    let trusted = false;
    let buffer = "";

    function finish(error, count) {
      clearTimeout(timer);
      server.stdin.end();
      if (error) fail(error);
      else done(count);
    }

    function receive(message) {
      if (message.error) finish(new Error(JSON.stringify(message.error)));
      else if (message.id === 1) {
        send({ method: "initialized" });
        send({ id: 2, method: "hooks/list", params: { cwds: [project] } });
      } else if (message.id === 2 && trusted) {
        const hooks = message.result.data[0].hooks;
        const pending = hooks.filter((hook) => hook.trustStatus !== "trusted");
        finish(pending.length > 0 ? new Error(`${pending.length} hook(s) stayed untrusted`) : null, hooks.length);
      } else if (message.id === 2) {
        const { hooks, warnings, errors } = message.result.data[0];
        if (warnings.length + errors.length > 0) {
          finish(new Error(`Codex objects to the hooks: ${JSON.stringify([...warnings, ...errors])}`));
          return;
        }
        trusted = true;
        const value = Object.fromEntries(hooks.map((hook) => [hook.key, { trusted_hash: hook.currentHash }]));
        send({ id: 3, method: "config/batchWrite", params: { edits: [{ keyPath: "hooks.state", mergeStrategy: "upsert", value }], reloadUserConfig: true } });
      } else if (message.id === 3) send({ id: 2, method: "hooks/list", params: { cwds: [project] } });
    }

    server.stdout.on("data", (chunk) => {
      const lines = (buffer + chunk).split("\n");
      buffer = lines.pop();
      for (const line of lines.filter((entry) => entry.trim() !== "")) receive(JSON.parse(line));
    });
    server.on("error", finish);
    send({ id: 1, method: "initialize", params: { clientInfo: { name: "roblox-optimum-e2e", version: "1" } } });
  });
}

const textOf = (item) => [item.output ?? item.content ?? []].flat().map((part) => (typeof part === "string" ? part : (part.text ?? ""))).join("\n");

/**
 * Runs one Codex turn over scripted steps and returns what the model was told after each step,
 * with the calls that reached the fake Studio.
 */
async function turn(model, { steps, role = [], cwd = project, tokens = 10, flags = [] }) {
  rmSync(studioLog, { force: true });
  Object.assign(model.state, { main: [...steps], role: [...role], tokens, requests: [] });
  const args = ["exec", "--json", "--skip-git-repo-check", "-C", cwd, ...flags, "go"];
  const child = spawn(command(args), { shell: true, env, stdio: ["ignore", "pipe", "pipe"] });
  let log = "";
  for (const stream of [child.stdout, child.stderr]) stream.on("data", (chunk) => (log += chunk));
  const timer = setTimeout(() => child.kill(), RUN_TIMEOUT_MS);
  const code = await new Promise((done) => child.on("close", done));
  clearTimeout(timer);
  assert.equal(code, 0, `codex exec failed:\n${log}`);

  const seen = (isRole) => {
    const requests = model.state.requests.filter((request) => request.isRole === isRole);
    return requests.slice(1).map((request, index) => request.input.slice(requests[index].input.length).map(textOf).join("\n"));
  };
  const calls = existsSync(studioLog) ? readFileSync(studioLog, "utf8").trim().split("\n").map((line) => JSON.parse(line)) : [];
  return { told: seen(false), roleTold: seen(true), calls, last: model.state.requests.at(-1).input.map(textOf).join("\n") };
}

function installedPlugin() {
  const base = join(home, "plugins", "cache", "roblox-optimum", "roblox-optimum");
  return join(base, readdirSync(base)[0]);
}

const SCENARIOS = [
  {
    name: "the first request already names the skills",
    steps: [],
    expect: ({ last }) => assert.match(last, /First open the roblox-optimum skill that fits/),
  },
  {
    name: "the Luau check reports a finding and stays silent on clean code",
    steps: [patch("*** Add File: src/Bad.server.luau", "+wait(1)"), patch("*** Add File: src/Good.server.luau", "+task.wait(1)")],
    expect({ told }) {
      assert.match(told[0], /wait\(\) is deprecated/);
      assert.doesNotMatch(told[1], /Roblox standards check/);
    },
  },
  {
    name: "the Open Cloud gate passes reads, warns on writes, and blocks the rest",
    steps: [
      openCloud({ method: "GET", endpoint: "/cloud/v2/universes/1" }),
      openCloud({ method: "PATCH", endpoint: "/cloud/v2/universes/1/configs" }),
      openCloud({ method: "POST", endpoint: RESTART }),
      openCloud({ method: "POST", path: RESTART }),
    ],
    expect({ told, calls }) {
      assert.deepEqual(calls.map((entry) => entry.arguments.method), ["GET", "PATCH"]);
      assert.match(told[1], /treated as production/);
      assert.match(told[2], /REFUSED.*restarts live servers/s);
      assert.match(told[3], /REFUSED.*no readable method and endpoint/s);
    },
  },
  {
    name: "a serious open bug holds the end of the turn once",
    steps: [patch("*** Add File: src/Sell.server.luau", "+Sell.OnServerEvent:Connect(function(player, amount)", "+	cash[player] += amount", "+end)")],
    expect({ told }) {
      assert.equal(told.length, 2);
      assert.match(told[1], /Serious problems are still open.*Unchecked client value/s);
    },
  },
  {
    name: "a Studio edit is checked after it ran",
    steps: [call("mcp__Roblox_Studio__multi_edit", { path: "game.X", edits: [{ old_string: "", new_string: "wait(1)" }] })],
    expect({ told, calls }) {
      assert.equal(calls.length, 1);
      assert.match(told[0], /wait\(\) is deprecated/);
    },
  },
  {
    name: "the bundled MCP server answers",
    steps: [call("mcp__roblox_optimum__check_luau", { source: "wait(1)" })],
    expect: ({ told }) => assert.match(told[0], /wait\(\) is deprecated/),
  },
  {
    name: "a session in a subfolder uses the settings of its project",
    cwd: subfolder,
    steps: [openCloud({ method: "PATCH", endpoint: "/cloud/v2/universes/77/configs" })],
    expect: ({ told }) => assert.match(told[0], /on dev universe 77/),
  },
  {
    name: "the scout role can read files",
    steps: [spawnRole("scout"), script('await new Promise((done) => setTimeout(done, 8000)); text("waited");')],
    role: [call("exec_command", { cmd: "ls src" })],
    expect: ({ roleTold }) => assert.match(roleTold[0], /deep/),
  },
  {
    name: "the reminder survives a compaction",
    steps: [script('text("one");')],
    tokens: 300_000,
    flags: ["-c", "model_auto_compact_token_limit=20000"],
    expect: ({ last }) => assert.match(last, /Roblox Optimum active/),
  },
  {
    name: "a crashed gate blocks the call",
    async prepare() {
      const entry = join(installedPlugin(), "scripts", "roblox-optimum.mjs");
      writeFileSync(entry, 'throw new Error("crashed on purpose");\n');
      await trustHooks();
    },
    steps: [openCloud({ method: "POST", endpoint: RESTART })],
    expect({ told, calls }) {
      assert.deepEqual(calls, []);
      assert.match(told[0], /REFUSED/);
    },
  },
];

mkdirSync(home, { recursive: true });
mkdirSync(subfolder, { recursive: true });
mkdirSync(join(project, ".git"));
writeFileSync(join(project, "default.project.json"), "{}\n");
writeFileSync(join(project, ".roblox-optimum.json"), JSON.stringify({ openCloud: { devUniverses: ["77"] }, offlineMode: true }));

const model = await startModel();
let failed = 0;
try {
  writeConfig(model.port);
  process.stdout.write(`${codex("--version").trim()}\n`);
  codex("plugin", "marketplace", "add", ROOT);
  codex("plugin", "add", "roblox-optimum@roblox-optimum");
  mkdirSync(join(home, "agents"));
  const roles = join(installedPlugin(), ".codex", "agents");
  for (const file of readdirSync(roles)) writeFileSync(join(home, "agents", file), readFileSync(join(roles, file)));
  process.stdout.write(`${await trustHooks()} hooks load without a warning\n`);

  for (const { name, expect, prepare, ...options } of SCENARIOS) {
    try {
      await prepare?.();
      expect(await turn(model, options));
      process.stdout.write(`ok      ${name}\n`);
    } catch (error) {
      failed++;
      process.stdout.write(`FAILED  ${name}\n${error.message}\n`);
    }
  }
} finally {
  model.server.close();
  rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
process.stdout.write(`${SCENARIOS.length - failed} of ${SCENARIOS.length} scenarios passed\n`);
process.exit(failed > 0 ? 1 : 0);
