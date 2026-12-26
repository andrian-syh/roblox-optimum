/**
 * Audit checks for the hook files of each harness.
 */

import { existsSync } from "node:fs";
import { join, relative } from "node:path";

import { ROOT, problems, notes, readJson } from "./context.mjs";

export function auditHooks() {
  const claudeHooks = readJson("hooks/hooks.json");
  if (claudeHooks) {
    if ("UserPromptSubmit" in (claudeHooks.hooks ?? {})) {
      problems.push("hooks/hooks.json must not register UserPromptSubmit");
    }
    for (const entry of claudeHooks.hooks?.PreToolUse ?? []) {
      for (const hook of entry.hooks ?? []) {
        if (hook.onFailure !== "block") {
          problems.push(`hooks/hooks.json PreToolUse guard (${entry.matcher}) must set onFailure: "block" so a crash or timeout does not allow the call`);
        }
      }
    }
    for (const entries of Object.values(claudeHooks.hooks ?? {})) {
      for (const entry of entries) {
        for (const hook of entry.hooks ?? []) {
          for (const arg of hook.args ?? []) {
            if (arg === "--prompt" || arg === "--pre-write") {
              problems.push(`hooks/hooks.json must not invoke retired flag ${arg}`);
            }
            const local = arg.replace("${CLAUDE_PLUGIN_ROOT}/", "");
            if (local !== arg && !existsSync(join(ROOT, local))) {
              problems.push(`hooks/hooks.json points at ${local}, which does not exist`);
            }
          }
        }
      }
    }
  }

  const agyHooks = readJson("hooks.json");
  if (agyHooks) {
    const entry = agyHooks["roblox-optimum"];
    if (!entry || entry.enabled !== true) {
      problems.push("hooks.json must wrap handlers under 'roblox-optimum' with enabled: true");
    } else {
      for (const flatEvent of ["SessionStart", "PreInvocation", "Stop"]) {
        if (!Array.isArray(entry[flatEvent]) || entry[flatEvent].some((h) => !h.command?.startsWith("node ./scripts/"))) {
          problems.push(`hooks.json ${flatEvent} handlers must be a flat array using relative ./scripts/ commands`);
        }
      }
    }
  }

  const codexHooks = readJson(join("hooks", "codex-hooks.json"));
  if (codexHooks) {
    const events = codexHooks.hooks ?? {};
    if ("UserPromptSubmit" in events) {
      problems.push("hooks/codex-hooks.json must not register UserPromptSubmit");
    }
    for (const reqEvent of ["SessionStart", "PreToolUse", "PostToolUse"]) {
      if (!Array.isArray(events[reqEvent]) || events[reqEvent].length === 0) {
        problems.push(`hooks/codex-hooks.json is missing ${reqEvent} handlers`);
      }
    }
    if ((events.PreToolUse ?? []).some((group) => (group.hooks ?? []).some((hook) => hook.onFailure !== "block"))) {
      problems.push("hooks/codex-hooks.json PreToolUse handlers must set onFailure to 'block', or a crashed gate lets the call through");
    }
    for (const [eventName, groups] of Object.entries(events)) {
      for (const group of groups) {
        for (const hook of group.hooks ?? []) {
          if (hook.type !== "command") {
            problems.push(`hooks/codex-hooks.json (${eventName}) handler type must be 'command'`);
          }
          if ("args" in hook) {
            problems.push(`hooks/codex-hooks.json (${eventName}) must not use exec-form args arrays`);
          }
          if (typeof hook.command !== "string" || !hook.command.includes("${PLUGIN_ROOT}") || !hook.command.includes("--hook codex")) {
            problems.push(`hooks/codex-hooks.json (${eventName}) command must use \${PLUGIN_ROOT} and --hook codex`);
          }
          if ("commandWindows" in hook) {
            problems.push(`hooks/codex-hooks.json (${eventName}) must not set commandWindows; Codex fills \${PLUGIN_ROOT} on Windows too`);
          }
          if (/--prompt|--pre-write/.test(hook.command)) {
            problems.push(`hooks/codex-hooks.json (${eventName}) must not invoke retired flags`);
          }
        }
      }
    }
  }

  notes.push("Claude Code, Antigravity, and Codex hook schemas verified");
}
