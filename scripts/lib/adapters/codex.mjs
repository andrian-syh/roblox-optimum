/**
 * OpenAI Codex adapter: emits root `hooks/codex-hooks.json`, `.agents/plugins/marketplace.json`,
 * and the TOML subagent roles in `.codex/agents/`.
 */

import { join } from "node:path";

import { agentTier, cleanAgentBody } from "./shared/agents.mjs";
import { parseFrontmatter } from "../core/pack-loader.mjs";
import { CLI_SCRIPT } from "../core/project.mjs";

const NICKNAMES = {
  scout: ["Roblox Scout", "Code Locator"],
  auditor: ["Roblox Auditor", "Security Auditor"],
};

const ACCESS = `## Access in Codex

You get the same tools as the session that started you, so staying read-only is up to you.

- Use the shell only to list, search, and read files.
- Never call \`apply_patch\`, redirect output into a file, or run a command that changes a file, a setting, or Git.
- Never call a Roblox Studio tool, and never send an Open Cloud request.`;

const COMPACT_POINTER =
  "Roblox Optimum active: re-read loaded skill invariants (server authority, cleanup, layout) before editing.\n" +
  `Run check_luau or \`node "${CLI_SCRIPT}" --check <files>\` before reporting Luau work done. Files written through the shell are not checked automatically.`;

/**
 * Rewrites the sentences of an agent body that are true only on hosts with per-agent tool lists.
 */
function codexAgentBody(body) {
  const text = cleanAgentBody(body)
    .replaceAll("You have no write tools and must not ask for them.", "Never change anything.")
    .replaceAll("`skills/eng-luau/references/false-positives.md`", "`references/false-positives.md` in the folder of the `eng-luau` skill")
    .trim();
  return `${text}\n\n${ACCESS}`;
}

function escapeTomlMultiline(value) {
  return String(value ?? "")
    .replace(/\r\n/g, "\n")
    .replace(/\\/g, "\\\\")
    .replace(/"""/g, '\\"\\"\\"');
}

/**
 * Converts a canonical subagent Markdown file into the TOML format of a Codex agent role.
 */
export function transformAgentToToml(rawText) {
  const { fields, body } = parseFrontmatter(rawText);
  const name = String(fields.name ?? "agent");
  const description = String(fields.description ?? "");
  const { effort } = agentTier(fields);
  const nicknames = NICKNAMES[name] ?? [name];
  const instructions = codexAgentBody(body);

  return [
    `name = ${JSON.stringify(name)}`,
    `description = ${JSON.stringify(description)}`,
    `model_reasoning_effort = ${JSON.stringify(effort)}`,
    `nickname_candidates = ${JSON.stringify(nicknames)}`,
    `developer_instructions = """\n${escapeTomlMultiline(instructions)}\n"""`,
    "",
    "[features]",
    "request_permissions_tool = false",
    "",
  ].join("\n");
}

function commandEntry(flags, extra = {}) {
  const suffix = flags ? ` ${flags}` : "";
  return {
    type: "command",
    command: `node "\${PLUGIN_ROOT}/scripts/roblox-optimum.mjs"${suffix}`,
    ...extra,
  };
}

function compileArtifacts(catalog) {
  const hooksJson = {
    hooks: {
      SessionStart: [
        {
          matcher: "startup|resume|clear|fork",
          hooks: [commandEntry("--session --hook codex", { timeout: 10, async: true })],
        },
        {
          matcher: "compact",
          hooks: [
            commandEntry("--compact --hook codex", {
              timeout: 10,
              statusMessage: "Restoring Roblox Optimum invariants...",
            }),
          ],
        },
      ],
      PreToolUse: [
        {
          matcher: "^mcp__.*__open_cloud_invoke$",
          hooks: [
            commandEntry("--open-cloud --hook codex", {
              timeout: 10,
              onFailure: "block",
              statusMessage: "Checking Open Cloud safety tier...",
            }),
          ],
        },
      ],
      PostToolUse: [
        {
          matcher: "^(apply_patch|Edit|Write|mcp__.*__(multi_edit|execute_luau))$",
          hooks: [
            commandEntry("--hook codex", {
              timeout: 15,
              statusMessage: "Checking Luau standards...",
            }),
          ],
        },
      ],
    },
  };

  const marketplaceJson = {
    name: "roblox-optimum",
    interface: {
      displayName: "Roblox Optimum",
    },
    plugins: [
      {
        name: "roblox-optimum",
        source: {
          source: "local",
          path: "./",
        },
        policy: {
          installation: "AVAILABLE",
          authentication: "ON_INSTALL",
        },
        category: "Developer Tools",
      },
    ],
  };

  const artifacts = [
    { path: join("hooks", "codex-hooks.json"), content: `${JSON.stringify(hooksJson, null, 2)}\n` },
    { path: join(".agents", "plugins", "marketplace.json"), content: `${JSON.stringify(marketplaceJson, null, 2)}\n` },
  ];

  for (const agent of catalog?.agents ?? []) {
    artifacts.push({
      path: join(".codex", "agents", `${agent.name}.toml`),
      content: transformAgentToToml(agent.raw),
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
      stdout: JSON.stringify({
        hookSpecificOutput: {
          hookEventName: "SessionStart",
          additionalContext: COMPACT_POINTER,
        },
      }),
    };
  }

  if (event === "open-cloud-error") {
    return {
      exitCode: 0,
      stdout: JSON.stringify({
        hookSpecificOutput: {
          hookEventName: "PreToolUse",
          permissionDecision: "deny",
          permissionDecisionReason:
            helpers.reason || "roblox-optimum: Open Cloud safety check failed; call blocked.",
        },
      }),
    };
  }

  if (event === "open-cloud") {
    if (!helpers.verdict) return { exitCode: 0, stdout: "" };
    const reason = helpers.verdict.reason || "roblox-optimum: Open Cloud call requires review.";
    if (helpers.verdict.decision === "deny" || helpers.verdict.tier === "X") {
      const next = helpers.verdict.decision === "deny" ? "" : " Do not send it another way. Give the user the exact call, so they can run it themselves.";
      return {
        exitCode: 0,
        stdout: JSON.stringify({
          hookSpecificOutput: {
            hookEventName: "PreToolUse",
            permissionDecision: "deny",
            permissionDecisionReason: `${reason}${next}`,
          },
        }),
      };
    }
    return {
      exitCode: 0,
      stdout: JSON.stringify({
        systemMessage: reason,
        hookSpecificOutput: {
          hookEventName: "PreToolUse",
          additionalContext: reason,
        },
      }),
    };
  }

  const { reports } = helpers.evaluateWritePayload();
  if (reports.length === 0) return { exitCode: 0, stdout: "" };

  return {
    exitCode: 0,
    stdout: JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PostToolUse",
        additionalContext: helpers.formatReport(reports),
      },
    }),
  };
}

export default {
  id: "codex",
  name: "Codex",
  facets: { manifest: true, hook: true, subagent: true, mcp: true },
  compile: compileArtifacts,
  handleHook,
};
