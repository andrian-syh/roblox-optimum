/**
 * Shared replies after a write and at the end of a turn, for hosts that take `additionalContext`
 * from PostToolUse and a `block` decision from Stop.
 */

const REMINDER =
  "Serious problems are still open in files you changed. Fix what your change caused or the user asked for, " +
  "and tell the user about the rest. When you already told them, end with one short line. This reminder comes once.";

export const STYLE_REMINDER =
  "Style notes are still open in scripts you created. Fix them now, unless the project has its own style or the user " +
  "asked for something else, and end with one short line. This reminder comes once.";

/**
 * Reports the findings of a write, and notes the serious ones for the end of the turn.
 */
export function writeReply(helpers) {
  const { checkedPaths, reports } = helpers.evaluateWritePayload();
  helpers.rememberSerious(checkedPaths, reports);
  const advice = helpers.rememberBuild();
  const context = [...(reports.length > 0 ? [helpers.formatReport(reports)] : []), ...(advice === "" ? [] : [advice])].join("\n");
  if (context === "") return { exitCode: 0, stdout: "" };
  return {
    exitCode: 0,
    stdout: JSON.stringify({ hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: context } }),
  };
}

/**
 * Lets the agent go on once when a serious finding is open, a style note in a script it created,
 * or a build in Studio that nobody checked, and never twice in a row.
 */
export function stopReply(payload, helpers) {
  if (payload?.stop_hook_active === true) return { exitCode: 0, stdout: "" };
  const serious = helpers.takeOpenSerious();
  const notes = helpers.takeOpenNotes();
  const build = helpers.takeOpenBuild();
  const reports = [...serious, ...notes];
  const reason = [
    ...(build === "" ? [] : [build]),
    ...(serious.length > 0 ? [REMINDER] : []),
    ...(notes.length > 0 ? [STYLE_REMINDER] : []),
    ...(reports.length > 0 ? [helpers.formatReport(reports)] : []),
  ];
  if (reason.length === 0) return { exitCode: 0, stdout: "" };
  return { exitCode: 0, stdout: JSON.stringify({ decision: "block", reason: reason.join("\n\n") }) };
}
