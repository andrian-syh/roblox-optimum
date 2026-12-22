/**
 * Google Antigravity adapter: emits `.antigravity-plugin/plugin.json`, `mcp_config.json`,
 * root `hooks.json`, read-only subagent definitions, and session-queued hook replies.
 */

import { join } from "node:path";

import { parseFrontmatter } from "../core/pack-loader.mjs";
import { HOME_PAGE, VERSION } from "../core/project.mjs";

const ANTIGRAVITY_WRITES =
  "write_file|edit_file|write_to_file|replace_file_content|multi_replace_file_content|call_mcp_tool|mcp_.+_(?:multi_edit|execute_luau)";

function antigravityStep(text) {
  return { systemMessage: { systemMessage: text } };
}

/**
 * Converts a canonical subagent Markdown file into Antigravity's read-only subagent format.
 */
export function transformAgent(rawText) {
  const { fields, body } = parseFrontmatter(rawText);
  const cleanedBody = body
    .replaceAll("${CLAUDE_PLUGIN_ROOT}/", "")
    .replaceAll("roblox-optimum:code-review", "eng-review")
    .replaceAll("roblox-optimum:eng-review", "eng-review")
    .trimStart();

  const name = String(fields.name ?? "agent");
  const model = name === "scout" ? "flash" : "pro";

  const header = [
    "---",
    `name: ${name}`,
    `description: ${JSON.stringify(String(fields.description ?? ""))}`,
    'tools: ["read_file", "run_command", "send_message"]',
    "mainAgent: false",
    "subagent: true",
    `model: ${model}`,
    "commandExecutionPolicy: sandbox",
    "inheritMcp: true",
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
      "Role-focused Roblox and Luau standards for AI agents paired with deterministic validators.",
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

  const pluginsPreset = {
    entries: [{ path: ".agents/plugins", include_only: ["roblox-optimum"] }],
  };
  const skillsPreset = {
    entries: [
      {
        path: ".agents/plugins/roblox-optimum/skills",
        include_only: (catalog?.skills ?? []).map((s) => s.name),
      },
    ],
  };

  const artifacts = [
    { path: join(".antigravity-plugin", "plugin.json"), content: `${JSON.stringify(pluginJson, null, 2)}\n` },
    { path: "mcp_config.json", content: `${JSON.stringify(mcpConfig, null, 2)}\n` },
    { path: "hooks.json", content: `${JSON.stringify(hooksJson, null, 2)}\n` },
    { path: join("dist", "antigravity", ".agents", "plugins.json"), content: `${JSON.stringify(pluginsPreset, null, 2)}\n` },
    { path: join("dist", "antigravity", ".agents", "skills.json"), content: `${JSON.stringify(skillsPreset, null, 2)}\n` },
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
    return { exitCode: 0, stdout: "{}" };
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
    const decision =
      helpers.verdict.decision === "ask" && helpers.verdict.tier === "X"
        ? "force_ask"
        : helpers.verdict.decision;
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
    const reports = helpers.checkUnstoppedTouched();
    if (reports.length === 0) return { exitCode: 0, stdout: "{}" };
    return {
      exitCode: 0,
      stdout: JSON.stringify({ decision: "continue", reason: helpers.formatReport(reports) }),
    };
  }

  if (payload?.hookEventName === "PreInvocation" || (payload?.toolCall === undefined && payload?.hookEventName !== "PostToolUse")) {
    const pending = helpers.drainSessionPending();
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
  helpers.queueSessionReports(checkedPaths, reports);
  return { exitCode: 0, stdout: "{}" };
}

export default {
  id: "antigravity",
  name: "Antigravity",
  facets: { manifest: true, hook: true, subagent: true, mcp: true },
  compile: compileArtifacts,
  handleHook,
};
