/**
 * Manifest fields more than one adapter emits, kept in one place so every harness publishes
 * the same author, OpenAI extension, and skill files.
 */

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

import { HOME_PAGE } from "../../core/project.mjs";

export const AUTHOR = {
  name: "andrian-syh",
  url: "https://github.com/andrian-syh",
};

/** The `extensions["com.openai"]` block both the Codex manifest and the portable root manifest carry. */
export const CODEX_OPENAI_EXTENSION = {
  interface: {
    displayName: "Roblox Optimum",
    shortDescription: "Roblox and Luau AI standards",
    longDescription:
      "Roblox and Luau skills for AI coding agents, with checks for Luau, 3D and UGC assets, UI accessibility, and Open Cloud calls.",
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

/**
 * Lists a skill or pack directory's text files with paths relative to it, in sorted order,
 * leaving out evals and Python caches, which never ship to a host.
 */
export function collectSkillFiles(dir, out = [], base = dir) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir).sort()) {
    if (name === "evals" || name === "__pycache__") continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) collectSkillFiles(full, out, base);
    else out.push({ rel: relative(base, full), content: readFileSync(full, "utf8") });
  }
  return out;
}
