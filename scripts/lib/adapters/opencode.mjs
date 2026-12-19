/**
 * OpenCode V2 adapter: emits `dist/opencode/` config and read-only subagents,
 * plus native hook replies and `Tool.Result` finding attachment.
 */

import { join } from "node:path";

import { parseFrontmatter } from "../core/pack-loader.mjs";

/**
 * Converts a canonical subagent Markdown file into OpenCode V2 read-only subagent format.
 */
export function transformAgentToOpenCode(rawText) {
  const { fields, body } = parseFrontmatter(rawText);
  const name = String(fields.name ?? "agent");
  const description = String(fields.description ?? "");
  const steps = name === "scout" ? 15 : 30;
  const cleanedBody = body
    .replaceAll("${CLAUDE_PLUGIN_ROOT}/", "")
    .replaceAll("roblox-optimum:code-review", "eng-review")
    .replaceAll("roblox-optimum:eng-review", "eng-review")
    .trimStart();

  const header = [
    "---",
    `name: ${name}`,
    `description: ${JSON.stringify(description)}`,
    "mode: subagent",
    `steps: ${steps}`,
    "permissions:",
    "  - action: read",
    '    resource: "*"',
    "    effect: allow",
    "  - action: glob",
    '    resource: "*"',
    "    effect: allow",
    "  - action: grep",
    '    resource: "*"',
    "    effect: allow",
    "  - action: edit",
    '    resource: "*"',
    "    effect: deny",
    "  - action: shell",
    '    resource: "*"',
    "    effect: deny",
    "---",
    "",
  ].join("\n");

  return `${header}${cleanedBody}`;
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
    instructions: ["./node_modules/roblox-optimum/AGENTS.md"],
    skills: ["./node_modules/roblox-optimum/skills"],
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
