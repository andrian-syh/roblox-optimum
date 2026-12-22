/**
 * Claude Code adapter: compiles `.claude-plugin/{plugin,marketplace}.json`, `.mcp.json`,
 * `.lsp.json`, and `hooks/hooks.json`, and formats structured JSON hook replies.
 */

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

import { HOME_PAGE, VERSION } from "../core/project.mjs";

const AUTHOR = {
  name: "andrian-syh",
  url: "https://github.com/andrian-syh",
};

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

const ALL_PACK_SPECS = [
  {
    pack: "core",
    name: "roblox-optimum-core",
    description: "Studio MCP safety, sync toolchains (Rojo, Argon, Script Sync, Azul), Open Cloud tiers, and read-only scout.",
    relevance: {
      topic: "Roblox Studio MCP, sync toolchains, and Open Cloud",
      signals: {
        cli: ["rojo", "argon", "azul"],
        filesRead: ["*.project.json", "sourcemap.json"],
      },
    },
    dependencies: [],
  },
  {
    pack: "engineering",
    name: "roblox-optimum-engineering",
    description: "Luau standards, security and leak code review, state-ownership debugging, and read-only architecture auditor.",
    relevance: {
      topic: "Roblox Luau engineering, security review, and debugging",
      signals: {
        cli: ["luau-lsp", "selene", "stylua", "wally"],
        filesRead: ["*.luau", "*.lua", "wally.toml"],
      },
    },
    dependencies: ["roblox-optimum-core"],
  },
  {
    pack: "art-3d-ugc",
    name: "roblox-optimum-art-3d-ugc",
    description: "Blender and Studio 3D accessories, layered clothing cages, LOD streaming, lighting, and spatial audio.",
    relevance: {
      topic: "Roblox 3D UGC accessories, layered clothing, and world art",
      signals: {
        cli: ["blender"],
        filesRead: ["*.fbx", "*.gltf", "*.glb"],
      },
    },
    dependencies: ["roblox-optimum-core"],
  },
  {
    pack: "ui-2d",
    name: "roblox-optimum-ui-2d",
    description: "Cross-platform HUD ergonomics, WCAG contrast, StyleSheet tokens, 2D icons, and high-CTR thumbnails.",
    relevance: {
      topic: "Roblox 2D UI systems, accessibility, and HUD icons",
      signals: {
        filesRead: ["*.luau", "*.svg", "*.png"],
      },
    },
    dependencies: ["roblox-optimum-core"],
  },
  {
    pack: "design-economy",
    name: "roblox-optimum-design-economy",
    description: "Core loops, retention pacing, sink and faucet economy math, regional pricing, and PolicyService compliance.",
    relevance: {
      topic: "Roblox game loops, economy math, and monetization policy",
      signals: {
        filesRead: ["*.luau", "*.project.json"],
      },
    },
    dependencies: ["roblox-optimum-core"],
  },
  {
    pack: "growth-pm",
    name: "roblox-optimum-growth-pm",
    description: "Store listing, audience tiers, discovery signals, analytics triage, and milestone release gates.",
    relevance: {
      topic: "Roblox publishing, discovery analytics, and milestone production",
      signals: {
        filesRead: ["*.project.json", "*.md"],
      },
    },
    dependencies: ["roblox-optimum-core"],
  },
];

function collectPackFiles(dir, out = [], base = dir) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir).sort()) {
    if (name === "evals") continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) collectPackFiles(full, out, base);
    else out.push({ rel: relative(base, full), content: readFileSync(full, "utf8") });
  }
  return out;
}

function compileArtifacts(catalog) {
  const packMap = new Map((catalog?.packs ?? []).map((p) => [p.name, p]));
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
    keywords: ["roblox", "luau", "best-practices", "code-review", "game-development", "mcp"],
    agents: ["./packs/core/agents/scout.md", "./packs/engineering/agents/auditor.md"],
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
      ...ALL_PACK_SPECS.map((spec) => {
        const entry = {
          name: spec.name,
          version: VERSION,
          source: `./packs/${spec.pack}`,
          description: spec.description,
          author: AUTHOR,
          homepage: HOME_PAGE,
          repository: `${HOME_PAGE}.git`,
          license: "MIT",
          category: "productivity",
          relevance: spec.relevance,
          dependencies: spec.dependencies,
        };
        if (spec.pack === "core") entry.userConfig = USER_CONFIG;
        else if (spec.pack === "engineering") entry.userConfig = { supervision: USER_CONFIG.supervision };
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

  for (const spec of ALL_PACK_SPECS) {
    const pack = packMap.get(spec.pack);
    if (!pack) continue;
    const packOut = join("dist", "claude-code", spec.pack);
    const packPlugin = {
      name: spec.name,
      version: VERSION,
      description: spec.description,
      author: AUTHOR,
      homepage: HOME_PAGE,
      repository: `${HOME_PAGE}.git`,
      license: "MIT",
      dependencies: spec.dependencies,
    };
    if (spec.pack === "core") packPlugin.userConfig = USER_CONFIG;
    else if (spec.pack === "engineering") packPlugin.userConfig = { supervision: USER_CONFIG.supervision };
    artifacts.push({
      path: join(packOut, ".claude-plugin", "plugin.json"),
      content: `${JSON.stringify(packPlugin, null, 2)}\n`,
    });
    for (const skill of pack.skills) {
      for (const file of collectPackFiles(skill.dir)) {
        artifacts.push({ path: join(packOut, "skills", skill.name, file.rel), content: file.content });
      }
    }
    for (const agent of pack.agents) {
      const packAgent = agent.raw.replaceAll("roblox-optimum:eng-review", `${spec.name}:eng-review`);
      artifacts.push({ path: join(packOut, "agents", agent.fileName), content: packAgent });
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
