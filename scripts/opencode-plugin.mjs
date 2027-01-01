/**
 * Zero-dependency OpenCode V2 ESM server plugin exporting `{ id, setup }`: registers skills and
 * subagents, names the skills to the model, gates Open Cloud fail-closed, lints Luau after
 * writes, and restores compaction recall.
 */

import { applyOpenCodeResult, openCodeAgent } from "./lib/adapters/opencode.mjs";
import { loadOverlayOnce } from "./lib/core/overlay.mjs";
import { triggerBackgroundSyncIfStale } from "./lib/core/currency-sync.mjs";
import {
  buildSteps,
  COMPACT_POINTER,
  evaluateWritePayload,
  openCloudInputFromPayload,
  SKILL_GUIDE,
  STUDIO_CHECKS,
} from "./lib/core/hooks-handler.mjs";
import { loadPacks } from "./lib/core/pack-loader.mjs";
import { CLI_SCRIPT, PACKAGE_ROOT, isRobloxProject } from "./lib/core/project.mjs";
import { formatReport } from "./lib/core/report.mjs";
import { decide } from "./lib/validators/open-cloud.mjs";

const OPEN_CLOUD_ERROR_MSG =
  "roblox-optimum: Open Cloud safety check encountered an internal error; call blocked.";

/** Subagents that may not open every skill, so the guide would cost them a refused call. */
const READ_ONLY_AGENTS = ["scout", "auditor"];

function isWriteOrStudioTool(toolName) {
  return (
    toolName === "call_mcp_tool" ||
    /^(?:edit|write|patch)$/.test(toolName) ||
    /(?:^|__|_)(?:multi_edit|execute_luau)$/.test(toolName)
  );
}

function hasPointer(systemParts) {
  return systemParts.some((part) => {
    const text = typeof part === "string" ? part : part?.text;
    return typeof text === "string" && text.includes("Roblox Optimum active:");
  });
}

function extractPermissionArgs(metadata) {
  if (!metadata || typeof metadata !== "object") return null;
  const candidate = metadata.input ?? metadata.arguments ?? metadata;
  if (!candidate || typeof candidate !== "object") return null;
  if (!("method" in candidate) && !("endpoint" in candidate)) return null;
  return candidate;
}

/**
 * Registers the bundled skills and read-only subagents, because OpenCode does not scan
 * plugin packages for them. An ID the user already defines is left alone, and one entry
 * that fails to register does not stop the rest or the safety hooks.
 */
export async function registerContent(ctx, catalog = loadPacks(PACKAGE_ROOT)) {
  const failed = [];
  await ctx?.skill?.transform?.((editor) => {
    for (const skill of catalog.skills) {
      try {
        if (editor.get(skill.name)) continue;
        editor.add({
          id: skill.name,
          name: skill.name,
          description: skill.description,
          path: skill.file,
          content: skill.body,
        });
      } catch (err) {
        failed.push(`skill ${skill.name}: ${err.message}`);
      }
    }
  });
  await ctx?.agent?.transform?.((editor) => {
    for (const entry of catalog.agents) {
      try {
        const agent = openCodeAgent(entry.raw, PACKAGE_ROOT);
        if (editor.get(agent.id)) continue;
        editor.update(agent.id, (target) => {
          target.description = agent.description;
          target.mode = "subagent";
          target.steps = agent.steps;
          target.system = agent.system;
          target.permissions = agent.permissions;
        });
      } catch (err) {
        failed.push(`agent ${entry.name}: ${err.message}`);
      }
    }
  });
  if (failed.length > 0) console.error(`roblox-optimum: could not register ${failed.join("; ")}`);
  return failed;
}

/**
 * Creates a fresh OpenCode V2 plugin definition wired to roblox-optimum core validators.
 */
export function createOpenCodePlugin() {
  return {
    id: "roblox-optimum",
    async setup(ctx) {
      if (process.env.ROBLOX_OPTIMUM === "off") return;
      loadOverlayOnce();
      const root =
        typeof ctx?.location?.directory === "string" ? ctx.location.directory : process.cwd();

      try {
        await registerContent(ctx);
      } catch (err) {
        console.error(`roblox-optimum: skills and agents not registered: ${err.message}`);
      }

      const isRoblox = isRobloxProject(root);
      const toldToCheck = new Set();
      try {
        if (isRoblox) triggerBackgroundSyncIfStale(CLI_SCRIPT, undefined, root);
      } catch {}

      await ctx?.session?.hook?.("context", (event) => {
        if (process.env.ROBLOX_OPTIMUM === "off" || !isRoblox || !Array.isArray(event?.system)) return;
        if (READ_ONLY_AGENTS.includes(event.agent?.id ?? event.agent)) return;
        event.system.push({ type: "text", text: SKILL_GUIDE });
      });

      await ctx?.tool?.hook?.("execute.before", (event) => {
        if (process.env.ROBLOX_OPTIMUM === "off") return;
        const payload = {
          cwd: root,
          tool_name: event?.tool ?? "",
          tool_input: event?.input,
          session_id: event?.sessionID,
        };
        let matched = false;
        let input = null;
        let verdict = undefined;
        try {
          const parsed = openCloudInputFromPayload(payload);
          matched = parsed.matched;
          input = parsed.input;
          if (!matched) return;
          verdict = decide(input, root);
        } catch {
          throw new Error(OPEN_CLOUD_ERROR_MSG);
        }
        if (!verdict) return;
        const unreadable =
          !input || typeof input.method !== "string" || typeof input.endpoint !== "string";
        if (verdict.decision === "deny" || verdict.tier === "X" || unreadable) {
          throw new Error(verdict.reason || "roblox-optimum: Open Cloud call blocked.");
        }
      });

      await ctx?.permission?.hook?.("evaluate", (event) => {
        if (process.env.ROBLOX_OPTIMUM === "off") return;
        if (event?.effect !== "allow") return;
        const action = String(event?.action ?? "");
        if (!/open_cloud_invoke$/.test(action)) return;
        const rawArgs = extractPermissionArgs(event?.metadata);
        if (!rawArgs) return;
        try {
          const verdict = decide(rawArgs, root);
          if (verdict?.decision === "deny") {
            event.effect = "deny";
            event.message = verdict.reason;
          } else if (verdict?.decision === "ask") {
            event.effect = "ask";
            event.message = verdict.reason;
          }
        } catch {
          event.effect = "ask";
          event.message = "roblox-optimum: Open Cloud safety check encountered an internal error; verify this call before allowing it.";
        }
      });

      await ctx?.tool?.hook?.("execute.after", (event) => {
        if (process.env.ROBLOX_OPTIMUM === "off") return;
        if (event?.status !== "completed") return;
        if (!isWriteOrStudioTool(String(event?.tool ?? ""))) return;
        try {
          const payload = {
            cwd: root,
            tool_name: event.tool,
            tool_input: event.input,
            session_id: event.sessionID,
          };
          const { reports } = evaluateWritePayload(payload);
          const built = buildSteps(payload).filter(([tool, step]) => step === "open" && !toldToCheck.has(`${event.sessionID} ${tool}`));
          for (const [tool] of built) toldToCheck.add(`${event.sessionID} ${tool}`);
          const notes = [...(reports.length > 0 ? [formatReport(reports)] : []), ...built.map(([tool]) => STUDIO_CHECKS[tool].note)];
          if (notes.length > 0) event.result = applyOpenCodeResult(event.result, notes.join("\n"), reports.length);
        } catch {}
      });

      await ctx?.session?.hook?.("compaction", (event) => {
        if (process.env.ROBLOX_OPTIMUM === "off") return;
        if (!isRoblox) return;
        if (!Array.isArray(event?.system)) return;
        if (hasPointer(event.system)) return;
        if (event.system.length > 0 && typeof event.system[0] === "string") {
          event.system.push(COMPACT_POINTER);
        } else {
          event.system.push({ type: "text", text: COMPACT_POINTER });
        }
      });
    },
  };
}

export default createOpenCodePlugin();
