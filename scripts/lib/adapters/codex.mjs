/**
 * OpenAI Codex adapter: emits root `hooks/codex-hooks.json`, `.agents/plugins/marketplace.json`,
 * and `dist/codex/` compatibility manifests and read-only TOML subagents.
 */

import { join } from "node:path";

import { parseFrontmatter } from "../core/pack-loader.mjs";
import { HOME_PAGE, VERSION } from "../core/project.mjs";

export const CODEX_OPENAI_EXTENSION = {
  interface: {
    displayName: "Roblox Optimum",
    shortDescription: "Roblox and Luau AI standards",
    longDescription:
      "Role-focused Roblox and Luau standards paired with deterministic validators for Luau, 3D/UGC assets, UI accessibility, and Open Cloud safety.",
    developerName: "andrian-syh",
    category: "Developer Tools",
    capabilities: ["Read", "Write", "Interactive"],
    websiteURL: HOME_PAGE,
    composerIcon: "./assets/logo.svg",
    logo: "./assets/logo.svg",
    defaultPrompt: [
      "Review my Roblox script for exploits, memory leaks, and deprecated APIs",
      "Audit this Roblox project and score its systems",
      "Diagnose why leaderstats reset or remotes fire twice",
    ],
  },
  hooks: "./hooks/codex-hooks.json",
  onboardingSkill: "./skills/studio-ops/SKILL.md",
  requires_local_executor: true,
};

const AUTHOR = {
  name: "andrian-syh",
  url: "https://github.com/andrian-syh",
};

const NICKNAMES = {
  scout: ["Roblox Scout", "Code Locator"],
  auditor: ["Roblox Auditor", "Security Auditor"],
};

function escapeTomlMultiline(value) {
  return String(value ?? "")
    .replace(/\r\n/g, "\n")
    .replace(/\\/g, "\\\\")
    .replace(/"""/g, '\\"\\"\\"');
}

/**
 * Converts a canonical subagent Markdown file into Codex read-only TOML agent role format.
 */
export function transformAgentToToml(rawText) {
  const { fields, body } = parseFrontmatter(rawText);
  const name = String(fields.name ?? "agent");
  const description = String(fields.description ?? "");
  const effort = name === "scout" ? "low" : "high";
  const nicknames = NICKNAMES[name] ?? [name];
  const instructions = body
    .replaceAll("${CLAUDE_PLUGIN_ROOT}/", "")
    .replaceAll("roblox-optimum:code-review", "eng-review")
    .replaceAll("roblox-optimum:eng-review", "eng-review")
    .trim();

  return [
    `name = ${JSON.stringify(name)}`,
    `description = ${JSON.stringify(description)}`,
    `model_reasoning_effort = ${JSON.stringify(effort)}`,
    `nickname_candidates = ${JSON.stringify(nicknames)}`,
    `developer_instructions = """\n${escapeTomlMultiline(instructions)}\n"""`,
    "",
    "[features]",
    "shell_tool = false",
    "request_permissions_tool = false",
    "",
  ].join("\n");
}

function commandEntry(flags, extra = {}) {
  const suffix = flags ? ` ${flags}` : "";
  return {
    type: "command",
    command: `node "\${PLUGIN_ROOT}/scripts/roblox-optimum.mjs"${suffix}`,
    commandWindows: `node "%PLUGIN_ROOT%/scripts/roblox-optimum.mjs"${suffix}`,
    ...extra,
  };
}

function compileArtifacts(catalog) {
  const hooksJson = {
    hooks: {
      SessionStart: [
        {
          matcher: "startup|resume|clear",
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

  const compatPluginJson = {
    name: "roblox-optimum",
    version: VERSION,
    description:
      "Role-focused Roblox and Luau standards for AI agents paired with deterministic validators.",
    author: AUTHOR,
    homepage: HOME_PAGE,
    repository: HOME_PAGE,
    license: "MIT",
    keywords: ["roblox", "luau", "game-development", "code-review", "mcp"],
    skills: "./skills/",
    hooks: "./hooks/codex-hooks.json",
    mcpServers: "./.mcp.json",
    onboardingSkill: "./skills/studio-ops/SKILL.md",
    requires_local_executor: true,
    interface: CODEX_OPENAI_EXTENSION.interface,
  };

  const compatMcpJson = {
    mcpServers: {
      "roblox-optimum": {
        command: "node",
        args: ["scripts/roblox-mcp.mjs"],
        cwd: ".",
      },
    },
  };

  const artifacts = [
    { path: join("hooks", "codex-hooks.json"), content: `${JSON.stringify(hooksJson, null, 2)}\n` },
    { path: join(".agents", "plugins", "marketplace.json"), content: `${JSON.stringify(marketplaceJson, null, 2)}\n` },
    { path: join("dist", "codex", ".codex-plugin", "plugin.json"), content: `${JSON.stringify(compatPluginJson, null, 2)}\n` },
    { path: join("dist", "codex", ".mcp.json"), content: `${JSON.stringify(compatMcpJson, null, 2)}\n` },
  ];

  for (const agent of catalog?.agents ?? []) {
    artifacts.push({
      path: join("dist", "codex", "agents", `${agent.name}.toml`),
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
          additionalContext: helpers.compactPointer,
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
      return {
        exitCode: 0,
        stdout: JSON.stringify({
          hookSpecificOutput: {
            hookEventName: "PreToolUse",
            permissionDecision: "deny",
            permissionDecisionReason: reason,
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
