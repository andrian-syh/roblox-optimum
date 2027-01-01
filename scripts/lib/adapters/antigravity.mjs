/**
 * Google Antigravity adapter: emits `.antigravity-plugin/plugin.json`, `mcp_config.json`,
 * root `hooks.json`, read-only subagent definitions, and session-queued hook replies.
 */

import { join } from "node:path";

import { agentTier, cleanAgentBody } from "./shared/agents.mjs";
import { STYLE_REMINDER } from "./shared/writes.mjs";
import { parseFrontmatter } from "../core/pack-loader.mjs";
import { HOME_PAGE, VERSION } from "../core/project.mjs";

const ANTIGRAVITY_WRITES =
  "write_file|edit_file|write_to_file|replace_file_content|multi_replace_file_content|call_mcp_tool|mcp_.+_(?:multi_edit|execute_luau|check_build|check_screen)";

/**
 * Antigravity's `ask` honors a standing "Always Allow" grant, so an Open Cloud write would run
 * unconfirmed after the first approval; `force_ask` prompts on every call.
 */
const confirmEveryTime = (decision) => (decision === "ask" ? "force_ask" : decision);

/** Model calls between two reminders of the skills, because Antigravity reports no compaction. */
const REMINDER_INTERVAL = 50;

function antigravityStep(text) {
  return { systemMessage: { systemMessage: text } };
}

/**
 * Read-only tool set: no shell, no file edits, and no inherited MCP servers, as Antigravity's
 * plugin guide advises for a reviewer. The search tools stay available to custom agents
 * that list them, though they left the default set.
 */
const READ_ONLY_TOOLS = ["read_file", "grep_search", "list_dir", "find_by_name", "send_message"];

/**
 * Converts a canonical subagent Markdown file into Antigravity's read-only subagent format.
 */
export function transformAgent(rawText) {
  const { fields, body } = parseFrontmatter(rawText);
  const cleanedBody = cleanAgentBody(body).trimStart();

  const name = String(fields.name ?? "agent");
  const model = agentTier(fields).fast ? "flash" : "pro";

  const header = [
    "---",
    `name: ${name}`,
    `description: ${JSON.stringify(String(fields.description ?? ""))}`,
    `tools: ${JSON.stringify(READ_ONLY_TOOLS)}`,
    "mainAgent: false",
    "subagent: true",
    `model: ${model}`,
    "inheritMcp: false",
    "---",
    "",
  ].join("\n");

  return `${header}${cleanedBody}`;
}

function compileArtifacts(catalog) {
  const pluginJson = {
    $schema: "https://antigravity.google/schemas/v1/plugin.json",
    name: "roblox-optimum",
    displayName: "Roblox Optimum",
    version: VERSION,
    description:
      "Roblox and Luau skills for AI coding agents, with checks that run on every script they write.",
    author: {
      name: "andrian-syh",
      url: "https://github.com/andrian-syh",
    },
    homepage: HOME_PAGE,
    repository: HOME_PAGE,
    license: "MIT",
    keywords: ["roblox", "luau", "best-practices", "code-review", "game-development", "mcp"],
    logo: "assets/logo.svg",
    suggestedPrompts: [
      "Review my Roblox script for exploits, memory leaks, and deprecated APIs",
      "Audit this Roblox project and score its systems",
      "Diagnose why leaderstats reset or remotes fire twice",
    ],
  };

  const mcpConfig = {
    mcpServers: {
      ro: {
        command: "node",
        args: ["${PLUGIN_ROOT}/scripts/roblox-mcp.mjs"],
        timeoutSeconds: 30,
        tools: {
          check_luau: {
            eager: true,
          },
        },
      },
    },
  };

  const hooksJson = {
    "roblox-optimum": {
      enabled: true,
      SessionStart: [
        {
          type: "command",
          command: "node ./scripts/roblox-optimum.mjs --session --hook antigravity",
          timeout: 10,
        },
      ],
      PreToolUse: [
        {
          matcher: "call_mcp_tool|mcp_.+_open_cloud_invoke",
          hooks: [
            {
              type: "command",
              command: "node ./scripts/roblox-optimum.mjs --open-cloud --hook antigravity",
              timeout: 10,
            },
          ],
        },
      ],
      PostToolUse: [
        {
          matcher: ANTIGRAVITY_WRITES,
          hooks: [
            {
              type: "command",
              command: "node ./scripts/roblox-optimum.mjs --hook antigravity",
              timeout: 15,
            },
          ],
        },
      ],
      PreInvocation: [
        {
          type: "command",
          command: "node ./scripts/roblox-optimum.mjs --hook antigravity",
          timeout: 15,
        },
      ],
      Stop: [
        {
          type: "command",
          command: "node ./scripts/roblox-optimum.mjs --hook antigravity",
          timeout: 15,
        },
      ],
    },
  };

  const artifacts = [
    { path: join(".antigravity-plugin", "plugin.json"), content: `${JSON.stringify(pluginJson, null, 2)}\n` },
    { path: "mcp_config.json", content: `${JSON.stringify(mcpConfig, null, 2)}\n` },
    { path: "hooks.json", content: `${JSON.stringify(hooksJson, null, 2)}\n` },
  ];

  for (const agent of catalog?.agents ?? []) {
    artifacts.push({
      path: join("agents", agent.fileName),
      content: transformAgent(agent.raw),
    });
  }

  return artifacts;
}

function handleHook(event, payload, helpers) {
  if (event === "open-cloud-error") {
    return { exitCode: 0, stdout: JSON.stringify({ decision: "force_ask", reason: helpers?.reason ?? "roblox-optimum: Open Cloud safety check encountered an internal error; verify this call before allowing it." }) };
  }

  if (event === "disabled") {
    if (helpers?.hookMode === "open-cloud" || payload?.hookEventName === "PreToolUse") {
      return { exitCode: 0, stdout: '{"decision":"allow"}' };
    }
    return { exitCode: 0, stdout: "{}" };
  }

  if (event === "session") {
    return { exitCode: 0, stdout: helpers.isRoblox ? JSON.stringify({ injectSteps: [antigravityStep(helpers.skillGuide)] }) : "{}" };
  }

  if (event === "compact") {
    return {
      exitCode: 0,
      stdout: JSON.stringify({ injectSteps: [antigravityStep(helpers.compactPointer)] }),
    };
  }

  if (event === "open-cloud") {
    if (helpers.verdict === undefined) {
      return { exitCode: 0, stdout: JSON.stringify({ decision: "allow" }) };
    }
    const decision = confirmEveryTime(helpers.verdict.decision);
    return {
      exitCode: 0,
      stdout: JSON.stringify({ decision, reason: helpers.verdict.reason }),
    };
  }

  if (payload?.hookEventName === "Stop" || typeof payload?.terminationReason === "string") {
    if (
      payload.continuationActive === true ||
      (payload.terminationReason !== "NO_TOOL_CALL" && payload.terminationReason !== "model_stop")
    ) {
      return { exitCode: 0, stdout: "{}" };
    }
    const build = helpers.takeOpenBuild();
    const notes = helpers.takeOpenNotes();
    const reports = [...helpers.checkUnstoppedTouched(), ...notes];
    const reason = [
      ...(build === "" ? [] : [build]),
      ...(notes.length > 0 ? [STYLE_REMINDER] : []),
      ...(reports.length > 0 ? [helpers.formatReport(reports)] : []),
    ];
    if (reason.length === 0) return { exitCode: 0, stdout: "{}" };
    return { exitCode: 0, stdout: JSON.stringify({ decision: "continue", reason: reason.join("\n\n") }) };
  }

  if (payload?.hookEventName === "PreInvocation" || (payload?.toolCall === undefined && payload?.hookEventName !== "PostToolUse")) {
    const pending = helpers.drainSessionPending();
    const calls = payload?.invocationNum;
    if (helpers.isRoblox && calls > 0 && calls % REMINDER_INTERVAL === 0) pending.push(`${helpers.compactPointer}\n\n${helpers.skillGuide}`);
    if (pending.length === 0) return { exitCode: 0, stdout: "{}" };
    return {
      exitCode: 0,
      stdout: JSON.stringify({ injectSteps: pending.map((text) => antigravityStep(text)) }),
    };
  }

  if (typeof payload?.error === "string" && payload.error.trim() !== "") {
    return { exitCode: 0, stdout: "{}" };
  }

  const { checkedPaths, reports } = helpers.evaluateWritePayload();
  helpers.queueSessionReports(checkedPaths, reports, helpers.rememberBuild());
  return { exitCode: 0, stdout: "{}" };
}

export default {
  id: "antigravity",
  name: "Antigravity",
  facets: { manifest: true, hook: true, subagent: true, mcp: true },
  compile: compileArtifacts,
  handleHook,
};
