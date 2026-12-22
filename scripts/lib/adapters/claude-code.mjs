/**
 * Claude Code adapter: compiles `.claude-plugin/{plugin,marketplace}.json`, `.mcp.json`,
 * `.lsp.json`, and `hooks/hooks.json`, and formats structured JSON hook replies.
 */

import { join } from "node:path";

import { HOME_PAGE, VERSION } from "../core/project.mjs";
import { AUTHOR, collectSkillFiles } from "./shared/manifest.mjs";

/**
 * Oldest Claude Code with every feature the plugin uses: `onFailure` on the
 * Open Cloud guard (2.1.295) and `userConfig` options (2.1.271). Clients from 2.1.323
 * refuse to load the plugin below this range instead of running it without the guard.
 */
const CLAUDE_CODE_RANGE = ">=2.1.295";

const USER_CONFIG = {
  supervision: {
    type: "string",
    title: "Supervision level",
    description:
      "Confirmation cadence: ask (every decision), bal (consequential decisions, default), or go (end-to-end).",
    options: ["ask", "bal", "go"],
    default: "bal",
  },
  lintMode: {
    type: "string",
    title: "Post-write Luau lint mode",
    description:
      "Controls automatic Luau checks after edits: standard (layout and hazards), hazards-only (deprecations and security only), or off (pause lint while keeping Open Cloud protection active).",
    options: ["standard", "hazards-only", "off"],
    default: "standard",
  },
  offlineMode: {
    type: "boolean",
    title: "Offline mode",
    description: "Disable background GitHub fetches for Roblox API deprecation updates.",
    default: false,
  },
};

/**
 * Lists the packs that publish a marketplace entry, packs without dependencies first, so the
 * marketplace follows pack.json instead of a list kept here by hand.
 */
function marketplacePacks(catalog) {
  return (catalog?.packs ?? [])
    .filter((pack) => pack.meta?.marketplace)
    .sort((a, b) => (a.meta.marketplace.dependencies?.length ?? 0) - (b.meta.marketplace.dependencies?.length ?? 0) || a.name.localeCompare(b.name));
}

/**
 * Builds the fields a pack's marketplace entry and its dist plugin share, from its pack.json.
 */
function packPluginFields(pack) {
  const spec = pack.meta.marketplace;
  const fields = {
    name: `roblox-optimum-${pack.name}`,
    version: VERSION,
    description: spec.description,
    author: AUTHOR,
    homepage: HOME_PAGE,
    repository: `${HOME_PAGE}.git`,
    license: "MIT",
    engines: { "claude-code": CLAUDE_CODE_RANGE },
  };
  const options = (spec.userConfig ?? []).filter((key) => key in USER_CONFIG);
  const userConfig = options.length > 0 ? Object.fromEntries(options.map((key) => [key, USER_CONFIG[key]])) : undefined;
  return { fields, spec, userConfig };
}

function compileArtifacts(catalog) {
  const artifacts = [];

  const pluginJson = {
    name: "roblox-optimum",
    displayName: "Roblox Optimum",
    version: VERSION,
    description:
      "Role-focused Roblox and Luau standards for AI agents paired with deterministic validators.",
    author: AUTHOR,
    homepage: HOME_PAGE,
    repository: `${HOME_PAGE}.git`,
    license: "MIT",
    engines: { "claude-code": CLAUDE_CODE_RANGE },
    keywords: ["roblox", "luau", "best-practices", "code-review", "game-development", "mcp"],
    agents: (catalog?.agents ?? []).map((agent) => `./packs/${agent.pack}/agents/${agent.fileName}`),
    network: {
      hosts: ["raw.githubusercontent.com", "api.github.com"],
    },
    userConfig: USER_CONFIG,
  };

  const marketplaceJson = {
    name: "roblox-optimum",
    owner: AUTHOR,
    description: "Role-focused Roblox development tooling and deterministic validators for AI agents",
    plugins: [
      {
        name: "roblox-optimum",
        source: "./",
        engines: { "claude-code": CLAUDE_CODE_RANGE },
        description: "Unified Roblox Optimum bundle covering all role skills, subagents, validators, and MCP tools",
        category: "productivity",
        relevance: {
          topic: "Roblox Luau, Studio MCP, UGC, UI, economy, and publishing",
          signals: {
            cli: ["rojo", "argon", "azul", "wally", "luau-lsp"],
            filesRead: ["*.luau", "*.project.json", "sourcemap.json"],
          },
        },
      },
      ...marketplacePacks(catalog).map((pack) => {
        const { fields, spec, userConfig } = packPluginFields(pack);
        const entry = {
          name: fields.name,
          version: fields.version,
          source: `./packs/${pack.name}`,
          description: fields.description,
          author: fields.author,
          homepage: fields.homepage,
          repository: fields.repository,
          license: fields.license,
          engines: fields.engines,
          category: "productivity",
          relevance: spec.relevance,
          dependencies: spec.dependencies,
        };
        if (userConfig) entry.userConfig = userConfig;
        return entry;
      }),
    ],
  };

  const mcpJson = {
    mcpServers: {
      "roblox-optimum": {
        command: "node",
        args: ["${CLAUDE_PLUGIN_ROOT}/scripts/roblox-mcp.mjs"],
      },
    },
  };

  const lspJson = {
    luau: {
      command: "luau-lsp",
      args: ["lsp"],
      extensionToLanguage: {
        ".luau": "luau",
        ".lua": "luau",
      },
      restartOnCrash: false,
      maxRestarts: 0,
    },
  };

  const postWriteArgs = ["${CLAUDE_PLUGIN_ROOT}/scripts/roblox-optimum.mjs", "--hook", "claude-code"];

  const hooksJson = {
    hooks: {
      PreToolUse: [
        {
          matcher: "mcp__.*__open_cloud_invoke",
          hooks: [
            {
              type: "command",
              command: "node",
              args: ["${CLAUDE_PLUGIN_ROOT}/scripts/roblox-optimum.mjs", "--open-cloud", "--hook", "claude-code"],
              timeout: 10,
              onFailure: "block",
              statusMessage: "Checking Open Cloud safety tier...",
            },
          ],
        },
      ],
      PostToolUse: [
        {
          matcher: "Write",
          hooks: [
            {
              type: "command",
              if: "Write(**/*.luau)",
              command: "node",
              args: postWriteArgs,
              timeout: 10,
              statusMessage: "Checking Luau standards...",
            },
            {
              type: "command",
              if: "Write(**/*.lua)",
              command: "node",
              args: postWriteArgs,
              timeout: 10,
              statusMessage: "Checking Luau standards...",
            },
          ],
        },
        {
          matcher: "Edit",
          hooks: [
            {
              type: "command",
              if: "Edit(**/*.luau)",
              command: "node",
              args: postWriteArgs,
              timeout: 10,
              statusMessage: "Checking Luau standards...",
            },
            {
              type: "command",
              if: "Edit(**/*.lua)",
              command: "node",
              args: postWriteArgs,
              timeout: 10,
              statusMessage: "Checking Luau standards...",
            },
          ],
        },
        {
          matcher: "mcp__.*__(multi_edit|execute_luau)",
          hooks: [
            {
              type: "command",
              command: "node",
              args: postWriteArgs,
              timeout: 10,
              statusMessage: "Checking Studio Luau standards...",
            },
          ],
        },
      ],
      SessionStart: [
        {
          matcher: "startup|resume|clear",
          hooks: [
            {
              type: "command",
              command: "node",
              args: ["${CLAUDE_PLUGIN_ROOT}/scripts/roblox-optimum.mjs", "--session", "--hook", "claude-code"],
              timeout: 10,
              async: true,
            },
          ],
        },
        {
          matcher: "compact",
          hooks: [
            {
              type: "command",
              command: "node",
              args: ["${CLAUDE_PLUGIN_ROOT}/scripts/roblox-optimum.mjs", "--compact", "--hook", "claude-code"],
              timeout: 10,
              statusMessage: "Restoring Roblox Optimum invariants...",
            },
          ],
        },
      ],
    },
  };

  artifacts.push(
    { path: join(".claude-plugin", "plugin.json"), content: `${JSON.stringify(pluginJson, null, 2)}\n` },
    { path: join(".claude-plugin", "marketplace.json"), content: `${JSON.stringify(marketplaceJson, null, 2)}\n` },
    { path: ".mcp.json", content: `${JSON.stringify(mcpJson, null, 2)}\n` },
    { path: ".lsp.json", content: `${JSON.stringify(lspJson, null, 2)}\n` },
    { path: join("hooks", "hooks.json"), content: `${JSON.stringify(hooksJson, null, 2)}\n` },
  );

  for (const pack of marketplacePacks(catalog)) {
    const { fields, spec, userConfig } = packPluginFields(pack);
    const packOut = join("dist", "claude-code", pack.name);
    const packPlugin = { ...fields, dependencies: spec.dependencies };
    if (userConfig) packPlugin.userConfig = userConfig;
    artifacts.push({
      path: join(packOut, ".claude-plugin", "plugin.json"),
      content: `${JSON.stringify(packPlugin, null, 2)}\n`,
    });
    for (const skill of pack.skills) {
      for (const file of collectSkillFiles(skill.dir)) {
        artifacts.push({ path: join(packOut, "skills", skill.name, file.rel), content: file.content });
      }
    }
    for (const agent of pack.agents) {
      artifacts.push({ path: join(packOut, "agents", agent.fileName), content: agent.raw });
    }
  }

  return artifacts;
}

function handleHook(event, payload, helpers) {
  if (event === "open-cloud-error") {
    return {
      exitCode: 0,
      stdout: JSON.stringify({
        hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "ask", permissionDecisionReason: helpers?.reason ?? "roblox-optimum: Open Cloud safety check encountered an internal error; verify this call before allowing it." },
      }),
    };
  }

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

  if (event === "open-cloud") {
    if (!helpers.verdict) return { exitCode: 0, stdout: "" };
    return {
      exitCode: 0,
      stdout: JSON.stringify({
        hookSpecificOutput: {
          hookEventName: "PreToolUse",
          permissionDecision: helpers.verdict.decision,
          permissionDecisionReason: helpers.verdict.reason,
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
  id: "claude-code",
  name: "Claude Code",
  facets: { manifest: true, hook: true, subagent: true, mcp: true },
  compile: compileArtifacts,
  handleHook,
};
