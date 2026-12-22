/**
 * OpenCode V2 adapter: emits `dist/opencode/` config and read-only subagents,
 * plus native hook replies and `Tool.Result` finding attachment.
 */

import { join } from "node:path";

import { agentTier, cleanAgentBody } from "./shared/agents.mjs";
import { parseFrontmatter } from "../core/pack-loader.mjs";

const rule = (action, resource, effect) => ({ action, resource, effect });

function frontmatterList(value) {
  try {
    const list = JSON.parse(value ?? "[]");
    return Array.isArray(list) ? list.filter((item) => typeof item === "string" && item !== "") : [];
  } catch {
    return [];
  }
}

/**
 * Builds a read-only OpenCode V2 ruleset. The last matching rule wins: deny all first, then
 * read tools, OpenCode's own `.env` asks, and the agent's `skills` and `mcpTools`.
 */
export function openCodeAgentPermissions(fields) {
  return [
    rule("*", "*", "deny"),
    rule("read", "*", "allow"),
    rule("glob", "*", "allow"),
    rule("grep", "*", "allow"),
    rule("read", "*.env", "ask"),
    rule("read", "*.env.*", "ask"),
    rule("read", "*.env.example", "allow"),
    ...frontmatterList(fields?.skills).map((skill) => rule("skill", skill, "allow")),
    ...frontmatterList(fields?.mcpTools).map((tool) => rule(`*_${tool}`, "*", "allow")),
  ];
}

/**
 * Reads a canonical agent into OpenCode V2 agent fields. `pluginRoot` makes reference paths
 * absolute for plugin registration; without it they stay relative, as in the copied file.
 */
export function openCodeAgent(rawText, pluginRoot) {
  const { fields, body } = parseFrontmatter(rawText);
  const root = pluginRoot ? `${pluginRoot.split("\\").join("/")}/` : "";
  return {
    id: String(fields.name ?? "agent"),
    description: String(fields.description ?? ""),
    steps: agentTier(fields).maxTurns,
    permissions: openCodeAgentPermissions(fields),
    system: cleanAgentBody(String(body ?? "").replaceAll("${CLAUDE_PLUGIN_ROOT}/", root)).trimStart(),
  };
}

/**
 * Converts a canonical subagent Markdown file into OpenCode V2 read-only subagent format.
 */
export function transformAgentToOpenCode(rawText) {
  const agent = openCodeAgent(rawText);
  const header = [
    "---",
    `name: ${agent.id}`,
    `description: ${JSON.stringify(agent.description)}`,
    "mode: subagent",
    `steps: ${agent.steps}`,
    "permissions:",
    ...agent.permissions.flatMap((r) => [
      `  - action: ${JSON.stringify(r.action)}`,
      `    resource: ${JSON.stringify(r.resource)}`,
      `    effect: ${r.effect}`,
    ]),
    "---",
    "",
  ].join("\n");

  return `${header}${agent.system}`;
}

/**
 * Attaches validator findings to an OpenCode V2 `Tool.Result` without inventing a `title` field.
 */
export function applyOpenCodeResult(result, reportText, findingCount = 0) {
  if (!reportText) return result;
  const baseMeta = result?.metadata && typeof result.metadata === "object" ? result.metadata : {};
  const metadata = { ...baseMeta, robloxOptimumFindings: findingCount };

  if (typeof result?.content === "string") {
    return { ...result, content: `${result.content}\n\n${reportText}`, metadata };
  }
  if (Array.isArray(result?.content)) {
    return { ...result, content: [...result.content, { type: "text", text: reportText }], metadata };
  }
  if (typeof result?.output === "string") {
    return { ...result, output: `${result.output}\n\n${reportText}`, metadata };
  }
  return { ...(result && typeof result === "object" ? result : {}), content: reportText, metadata };
}

function compileArtifacts(catalog) {
  const opencodeJson = {
    $schema: "https://opencode.ai/config.json",
    plugins: ["roblox-optimum"],
    mcp: {
      servers: {
        ro: {
          type: "local",
          command: ["npx", "-y", "-p", "roblox-optimum", "roblox-mcp"],
          codemode: false,
        },
      },
    },
  };

  const artifacts = [
    { path: join("dist", "opencode", "opencode.json"), content: `${JSON.stringify(opencodeJson, null, 2)}\n` },
  ];

  for (const agent of catalog?.agents ?? []) {
    artifacts.push({
      path: join("dist", "opencode", "agents", `${agent.name}.md`),
      content: transformAgentToOpenCode(agent.raw),
    });
  }

  return artifacts;
}

function handleHook(event, payload, helpers) {
  if (event === "disabled" || event === "session") {
    return { exitCode: 0, stdout: "" };
  }

  if (event === "compact") {
    return {
      exitCode: 0,
      stdout: JSON.stringify({ action: "system", text: helpers.compactPointer }),
    };
  }

  if (event === "open-cloud-error") {
    return {
      exitCode: 0,
      stdout: JSON.stringify({
        action: "deny",
        reason: helpers.reason || "roblox-optimum: Open Cloud safety check failed; call blocked.",
      }),
    };
  }

  if (event === "open-cloud") {
    if (!helpers.verdict) {
      return { exitCode: 0, stdout: JSON.stringify({ action: "allow" }) };
    }
    const reason = helpers.verdict.reason || "roblox-optimum: Open Cloud call requires review.";
    if (helpers.verdict.decision === "deny" || helpers.verdict.tier === "X") {
      return {
        exitCode: 0,
        stdout: JSON.stringify({ action: "deny", tier: helpers.verdict.tier, reason }),
      };
    }
    return {
      exitCode: 0,
      stdout: JSON.stringify({ action: "ask", tier: helpers.verdict.tier, reason }),
    };
  }

  const { reports } = helpers.evaluateWritePayload();
  if (reports.length === 0) return { exitCode: 0, stdout: "" };

  return {
    exitCode: 0,
    stdout: JSON.stringify({
      action: "append",
      count: reports.length,
      text: helpers.formatReport(reports),
    }),
  };
}

export default {
  id: "opencode",
  name: "OpenCode",
  facets: { manifest: true, hook: true, subagent: true, mcp: true },
  compile: compileArtifacts,
  handleHook,
};
