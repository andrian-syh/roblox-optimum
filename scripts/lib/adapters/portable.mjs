/**
 * Tier-2 portable adapter emitting `agent-plugins.org` v1.0.0 root `plugin.json` and
 * `mcp.json` manifests with zero host-specific keys or hook scripts.
 */

import { join } from "node:path";

import { CODEX_OPENAI_EXTENSION, collectSkillFiles } from "./shared/manifest.mjs";
import { HOME_PAGE, VERSION } from "../core/project.mjs";

function compileArtifacts(catalog) {
  const pluginJson = {
    $schema: "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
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
    keywords: ["roblox", "luau", "game-development", "code-review", "mcp"],
    extensions: {
      "com.openai": CODEX_OPENAI_EXTENSION,
    },
  };

  const mcpJson = {
    $schema: "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json",
    mcpServers: {
      "roblox-optimum": {
        type: "stdio",
        command: "node",
        args: ["${PLUGIN_ROOT}/scripts/roblox-mcp.mjs"],
      },
    },
  };

  const artifacts = [
    { path: "plugin.json", content: `${JSON.stringify(pluginJson, null, 2)}\n` },
    { path: "mcp.json", content: `${JSON.stringify(mcpJson, null, 2)}\n` },
  ];

  for (const pack of catalog?.packs ?? []) {
    const packOut = join("dist", "packs", pack.name);
    const packPlugin = {
      $schema: "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
      name: `roblox-optimum-${pack.name}`,
      version: VERSION,
      description: pack.meta?.description ?? `Roblox Optimum ${pack.name} pack`,
      license: "MIT",
    };
    artifacts.push({
      path: join(packOut, "plugin.json"),
      content: `${JSON.stringify(packPlugin, null, 2)}\n`,
    });
    for (const skill of pack.skills) {
      for (const file of collectSkillFiles(skill.dir)) {
        artifacts.push({ path: join(packOut, "skills", skill.name, file.rel), content: file.content });
      }
    }
  }

  return artifacts;
}

export default {
  id: "portable",
  name: "Portable",
  facets: { manifest: true, hook: false, subagent: false, mcp: true },
  compile: compileArtifacts,
};
