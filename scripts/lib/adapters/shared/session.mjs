/**
 * Shared session-start reply for hosts that take `additionalContext` from a SessionStart hook.
 */

/**
 * Names the skills at the start of a Roblox session, and restores the core rules with them after
 * a compaction. A resumed session still holds the guide, so it stays silent there.
 */
export function sessionReply(event, payload, helpers, pointer = helpers.compactPointer) {
  if (!helpers.isRoblox || payload?.source === "resume") return { exitCode: 0, stdout: "" };
  const additionalContext = event === "compact" ? `${pointer}\n\n${helpers.skillGuide}` : helpers.skillGuide;
  return {
    exitCode: 0,
    stdout: JSON.stringify({ hookSpecificOutput: { hookEventName: "SessionStart", additionalContext } }),
  };
}
