/**
 * Shared subagent conversion for harness adapters: one body cleaner and one reading of the
 * cost tier each canonical agent declares in its own frontmatter.
 */

const EFFORTS = ["low", "medium", "high"];

/**
 * Removes Claude Code plugin paths and namespaced skill names from an agent body, for hosts
 * that load skills by their bare name.
 */
export function cleanAgentBody(body) {
  return String(body ?? "")
    .replaceAll("${CLAUDE_PLUGIN_ROOT}/", "")
    .replaceAll("roblox-optimum:code-review", "eng-review")
    .replaceAll("roblox-optimum:eng-review", "eng-review");
}

/**
 * Reads the agent's declared `effort` and `maxTurns`, throwing when either is missing so a new
 * agent never falls into the most expensive tier unnoticed.
 */
export function agentTier(fields) {
  const name = String(fields?.name ?? "agent");
  const effort = String(fields?.effort ?? "");
  const maxTurns = Number(fields?.maxTurns);
  if (!EFFORTS.includes(effort)) throw new Error(`agent ${name} must declare effort: ${EFFORTS.join(" | ")}`);
  if (!Number.isInteger(maxTurns) || maxTurns <= 0) throw new Error(`agent ${name} must declare a positive integer maxTurns`);
  return { effort, maxTurns, fast: effort === "low" };
}
