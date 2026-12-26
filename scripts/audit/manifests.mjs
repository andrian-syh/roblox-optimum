/**
 * Audit checks for package.json and every harness manifest.
 */

import { existsSync } from "node:fs";
import { join, relative } from "node:path";

import { ROOT, ANTIGRAVITY_KEYS, PORTABLE_KEYS, problems, notes, readJson, readText } from "./context.mjs";

export function auditPackageAndManifests() {
  if (existsSync(join(ROOT, "bin"))) {
    problems.push("top-level bin/ directory is forbidden");
  }

  const pkg = readJson("package.json") ?? {};
  if (pkg.dependencies && Object.keys(pkg.dependencies).length > 0) {
    problems.push("package.json must have zero runtime dependencies");
  }
  for (const [name, target] of Object.entries(pkg.bin || {})) {
    if (!existsSync(join(ROOT, target))) {
      problems.push(`package.json bin ${name} points at ${target}, which does not exist`);
    }
  }

  if (!pkg.exports || typeof pkg.exports !== "object" || Array.isArray(pkg.exports)) {
    problems.push("package.json must define exports for OpenCode V2 plugin loading");
  } else {
    if (pkg.exports["./server"] !== "./scripts/opencode-plugin.mjs") {
      problems.push("package.json exports['./server'] must point to ./scripts/opencode-plugin.mjs");
    }
    if (pkg.exports["."] !== "./scripts/roblox-optimum.mjs") {
      problems.push("package.json exports['.'] must point to ./scripts/roblox-optimum.mjs");
    }
    for (const [subpath, target] of Object.entries(pkg.exports)) {
      if (typeof target === "string" && !existsSync(join(ROOT, target))) {
        problems.push(`package.json exports['${subpath}'] points at ${target}, which does not exist`);
      }
    }
  }

  const ocPluginPath = join(ROOT, "scripts", "opencode-plugin.mjs");
  if (!existsSync(ocPluginPath)) {
    problems.push("scripts/opencode-plugin.mjs is missing");
  } else {
    const ocSrc = readText(ocPluginPath);
    for (const match of ocSrc.matchAll(/\bfrom\s+["']([^"']+)["']/g)) {
      const spec = match[1];
      if (!spec.startsWith("node:") && !spec.startsWith(".")) {
        problems.push(`scripts/opencode-plugin.mjs must not import external package "${spec}"`);
      }
    }
  }

  const claude = readJson(".claude-plugin/plugin.json");
  if (claude) {
    if (!/^[a-z0-9-]+$/.test(claude.name || "")) problems.push(".claude-plugin/plugin.json name must be kebab-case");
    if (!/^\d+\.\d+\.\d+$/.test(claude.version || "")) problems.push(".claude-plugin/plugin.json version must be semver");
    if ("mcpServers" in claude) {
      problems.push(".claude-plugin/plugin.json must not duplicate mcpServers defined in .mcp.json");
    }
    const hosts = claude.network?.hosts;
    if (!Array.isArray(hosts) || !hosts.includes("raw.githubusercontent.com") || !hosts.includes("api.github.com")) {
      problems.push(".claude-plugin/plugin.json must declare network.hosts for GitHub sync endpoints");
    }
    const sup = claude.userConfig?.supervision;
    if (
      !sup ||
      sup.type !== "string" ||
      sup.default !== "bal" ||
      "enum" in sup ||
      !Array.isArray(sup.options) ||
      !["ask", "bal", "go"].every((opt) => sup.options.includes(opt))
    ) {
      problems.push(".claude-plugin/plugin.json must define userConfig.supervision with options ask/bal/go, default 'bal', and no enum key");
    }
    const lintMode = claude.userConfig?.lintMode;
    if (
      !lintMode ||
      lintMode.type !== "string" ||
      lintMode.default !== "standard" ||
      "enum" in lintMode ||
      !Array.isArray(lintMode.options) ||
      !["standard", "hazards-only", "off"].every((opt) => lintMode.options.includes(opt))
    ) {
      problems.push(".claude-plugin/plugin.json must define userConfig.lintMode with options standard/hazards-only/off and default 'standard'");
    }
    const offlineMode = claude.userConfig?.offlineMode;
    if (!offlineMode || offlineMode.type !== "boolean" || offlineMode.default !== false || "enum" in offlineMode) {
      problems.push(".claude-plugin/plugin.json must define userConfig.offlineMode as boolean with default false");
    }
  }

  const claudeMcp = readJson(".mcp.json");
  if (claudeMcp) {
    const served = claudeMcp.mcpServers?.["roblox-optimum"]?.args?.[0] ?? "";
    if (!served.includes("${CLAUDE_PLUGIN_ROOT}") || !existsSync(join(ROOT, served.replace("${CLAUDE_PLUGIN_ROOT}/", "")))) {
      problems.push(".mcp.json MCP server entrypoint is missing or invalid");
    }
  }

  const claudeLsp = readJson(".lsp.json");
  if (claudeLsp?.luau) {
    if ("enabled" in claudeLsp.luau) {
      problems.push(".lsp.json must not declare invalid 'enabled' key under strict Claude Code schema");
    }
    if (claudeLsp.luau.restartOnCrash !== false || claudeLsp.luau.maxRestarts !== 0) {
      problems.push(".lsp.json must set restartOnCrash: false and maxRestarts: 0");
    }
  }

  const market = readJson(".claude-plugin/marketplace.json");
  if (market) {
    const names = new Set((market.plugins ?? []).map((p) => p.name));
    for (const req of ["roblox-optimum", "roblox-optimum-core", "roblox-optimum-engineering", "roblox-optimum-art-3d-ugc", "roblox-optimum-ui-2d", "roblox-optimum-design-economy", "roblox-optimum-growth-pm"]) {
      if (!names.has(req)) problems.push(`.claude-plugin/marketplace.json is missing entry ${req}`);
    }
    for (const entry of market.plugins ?? []) {
      const rel = entry.relevance;
      if (!rel || typeof rel.topic !== "string" || rel.topic.length > 64 || !rel.signals || typeof rel.signals !== "object" || Object.keys(rel.signals).length === 0) {
        problems.push(`.claude-plugin/marketplace.json ${entry.name} relevance must have topic <= 64 chars and non-empty signals`);
      }
    }
  }

  const agy = readJson(".antigravity-plugin/plugin.json");
  if (agy) {
    if (agy.$schema !== "https://antigravity.google/schemas/v1/plugin.json") {
      problems.push(".antigravity-plugin/plugin.json $schema must be https://antigravity.google/schemas/v1/plugin.json");
    }
    if (agy.displayName !== "Roblox Optimum") {
      problems.push(".antigravity-plugin/plugin.json displayName must be 'Roblox Optimum'");
    }
    if (!agy.logo || !existsSync(join(ROOT, agy.logo))) {
      problems.push(".antigravity-plugin/plugin.json logo asset does not exist");
    }
    if (agy.license !== "MIT") {
      problems.push(".antigravity-plugin/plugin.json must declare license: MIT");
    }
    if (!Array.isArray(agy.keywords) || agy.keywords.length === 0) {
      problems.push(".antigravity-plugin/plugin.json must declare non-empty keywords");
    }
    if (Array.isArray(agy.suggestedPrompts) && agy.suggestedPrompts.length > 3) {
      problems.push(".antigravity-plugin/plugin.json suggestedPrompts exceeds 3");
    }
    for (const key of Object.keys(agy)) {
      if (!ANTIGRAVITY_KEYS.has(key)) problems.push(`.antigravity-plugin/plugin.json has unsupported key "${key}"`);
    }
  }

  const portable = readJson("plugin.json");
  if (portable) {
    if (portable.$schema !== "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json") {
      problems.push("plugin.json $schema must match agent-plugins.org v1.0.0");
    }
    for (const key of Object.keys(portable)) {
      if (!PORTABLE_KEYS.has(key)) problems.push(`plugin.json has non-portable key "${key}"`);
    }
    const ext = portable.extensions;
    if (ext && typeof ext === "object" && !Array.isArray(ext)) {
      for (const extKey of Object.keys(ext)) {
        if (!/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(extKey)) {
          problems.push(`plugin.json extensions key "${extKey}" must use reverse-DNS format`);
        }
      }
      const openai = ext["com.openai"];
      if (!openai || typeof openai !== "object") {
        problems.push("plugin.json must define extensions['com.openai'] for Tier-1 Codex support");
      } else {
        const ui = openai.interface;
        if (!ui || typeof ui !== "object") {
          problems.push("plugin.json extensions['com.openai'].interface is required");
        } else {
          if (typeof ui.displayName !== "string" || ui.displayName.length === 0 || ui.displayName.length > 30) {
            problems.push("plugin.json com.openai.interface.displayName must be 1 to 30 chars");
          }
          if (typeof ui.shortDescription !== "string" || ui.shortDescription.length === 0 || ui.shortDescription.length > 30) {
            problems.push("plugin.json com.openai.interface.shortDescription must be 1 to 30 chars");
          }
          if (!Array.isArray(ui.defaultPrompt) || ui.defaultPrompt.length > 3) {
            problems.push("plugin.json com.openai.interface.defaultPrompt must have at most 3 prompts");
          } else {
            for (const p of ui.defaultPrompt) {
              if (typeof p !== "string" || p.length > 128 || p.includes("@")) {
                problems.push("plugin.json com.openai.interface.defaultPrompt entries must be <= 128 chars with no @mentions");
              }
            }
          }
          for (const iconKey of ["logo", "composerIcon"]) {
            const val = ui[iconKey];
            if (typeof val !== "string" || !val.startsWith("./") || !existsSync(join(ROOT, val.slice(2)))) {
              problems.push(`plugin.json com.openai.interface.${iconKey} must be a ./-relative existing file`);
            }
          }
        }
        if (openai.hooks !== "./hooks/codex-hooks.json" || !existsSync(join(ROOT, "hooks", "codex-hooks.json"))) {
          problems.push("plugin.json com.openai.hooks must point to existing ./hooks/codex-hooks.json");
        }
        if (
          typeof openai.onboardingSkill !== "string" ||
          !openai.onboardingSkill.startsWith("./") ||
          !existsSync(join(ROOT, openai.onboardingSkill.slice(2)))
        ) {
          problems.push("plugin.json com.openai.onboardingSkill must be a ./-relative existing SKILL.md");
        }
        if (openai.requires_local_executor !== true) {
          problems.push("plugin.json com.openai.requires_local_executor must be true");
        }
      }
    } else {
      problems.push("plugin.json must define extensions['com.openai'] for Tier-1 Codex support");
    }
  }

  const logoPath = join(ROOT, "assets", "logo.svg");
  if (existsSync(logoPath)) {
    const svg = readText(logoPath);
    const vb = /viewBox="\s*0\s+0\s+(\d+)\s+(\d+)\s*"/.exec(svg);
    if (!vb || Number(vb[1]) !== Number(vb[2]) || Number(vb[1]) < 48) {
      problems.push("assets/logo.svg must have a square viewBox of at least 48x48");
    }
  }

  const codexMarket = readJson(join(".agents", "plugins", "marketplace.json"));
  if (codexMarket) {
    if (!codexMarket.name || !codexMarket.interface?.displayName) {
      problems.push(".agents/plugins/marketplace.json requires name and interface.displayName");
    }
    const entries = codexMarket.plugins;
    if (!Array.isArray(entries) || entries.length === 0) {
      problems.push(".agents/plugins/marketplace.json must declare at least one plugin");
    } else {
      for (const entry of entries) {
        const srcPath = entry?.source?.path;
        if (typeof srcPath !== "string" || !srcPath.startsWith("./") || srcPath.includes("..")) {
          problems.push(`.agents/plugins/marketplace.json (${entry?.name}) source.path must start with ./ and omit ..`);
        }
        if (!["AVAILABLE", "INSTALLED_BY_DEFAULT", "NOT_AVAILABLE"].includes(entry?.policy?.installation)) {
          problems.push(`.agents/plugins/marketplace.json (${entry?.name}) has invalid policy.installation`);
        }
        if (!["ON_INSTALL", "ON_USE"].includes(entry?.policy?.authentication)) {
          problems.push(`.agents/plugins/marketplace.json (${entry?.name}) has invalid policy.authentication`);
        }
      }
    }
  }

  const mcpCfg = readJson("mcp_config.json");
  if (mcpCfg) {
    for (const [serverName, server] of Object.entries(mcpCfg.mcpServers ?? {})) {
      const env = server?.env ?? {};
      if ("PLUGIN_ROOT" in env || "PLUGIN_DATA" in env) {
        problems.push(`mcp_config.json (${serverName}) must not duplicate PLUGIN_ROOT or PLUGIN_DATA in env`);
      }
      if (serverName === "roblox-optimum") {
        problems.push("mcp_config.json server name must stay short (e.g. 'ro') so Antigravity tool prefixes fit 64 chars");
      }
      if (server?.tools?.check_luau?.eager !== true) {
        problems.push(`mcp_config.json (${serverName}) must mark tools.check_luau.eager: true`);
      }
      if (server?.timeoutSeconds !== 30) {
        problems.push(`mcp_config.json (${serverName}) must set timeoutSeconds: 30`);
      }
    }
  }

  const portableMcp = readJson("mcp.json");
  if (portableMcp) {
    const { command, args = [] } = portableMcp.mcpServers?.["roblox-optimum"] ?? {};
    const served = String(args[0] ?? "");
    if (command !== "node" || !served.startsWith("${PLUGIN_ROOT}/") || !existsSync(join(ROOT, served.replace("${PLUGIN_ROOT}/", "")))) {
      problems.push("mcp.json must run an existing script under ${PLUGIN_ROOT} with node; npx fails from the plugin folder");
    }
  }

  notes.push(`manifests verified for v${pkg.version ?? "unknown"}`);
}
