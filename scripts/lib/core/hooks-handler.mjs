/**
 * Session-isolated, loop-guarded hook dispatcher with SHA-256 finding deduplication,
 * 24-hour stale session cleanup, Studio MCP post-write checks, and fail-open pipe safety.
 */

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";

import { isSerious } from "./catalog.mjs";
import { triggerBackgroundSyncIfStale, writeAtomic } from "./currency-sync.mjs";
import { CLI_SCRIPT, guardStdoutPipe, isRobloxProject, normalizePath, pluginDataDir, projectDirs, readProjectConfig, readStdin, VENDOR } from "./project.mjs";

export { guardStdoutPipe };
import { formatReport } from "./report.mjs";
import { checkFile, inspect, inspectHazardsOnly, inspectStyle } from "../validators/luau.mjs";
import { SHORT_SCRIPT } from "../validators/luau-style.mjs";
import { decide } from "../validators/open-cloud.mjs";

const PATCH_TARGET = /^\*\*\* (?:Add File|Update File|Move to):\s*(.+?)\s*$/gm;
const PATH_KEYS = ["file_path", "filePath", "path", "Path", "TargetFile", "target_file"];
const SAMPLED_FOLDERS = 200;
const SAMPLED_SCRIPTS = 20;
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

/** Lists which skill fits which request, for agents that would otherwise start without one. */
export const SKILL_GUIDE =
  "Roblox project. First open the roblox-optimum skill that fits the request, also for a small one, before you read files, edit, or answer:\n" +
  "- New game, whole feature, what next: build-game.\n" +
  "- Luau code: eng-luau. Bug, lag, lost data: eng-debug. Review: eng-review.\n" +
  "- UI layout: ui-ux-design. UI build: ui-ux-systems. Icons, thumbnails: art-2d.\n" +
  "- Studio, sync, Open Cloud, playtest: studio-ops.\n" +
  "- Game loop, progression: design-systems. Prices, passes: economy-monetization.\n" +
  "- 3D models outside Studio: ugc-3d. Building with parts in Studio, maps, lighting, VFX: art-world.\n" +
  "- Store page: growth-publishing. Metrics: data-analytics. Release: pm-production.";

export const COMPACT_POINTER =
  "Roblox Optimum active: re-read loaded skill invariants (server authority, cleanup, layout) before editing.\n" +
  "Run check_luau or `npx roblox-optimum --check <files>` before reporting Luau work done.";

/** What an agent builds in Studio that a screenshot cannot judge, and the tool that checks it. */
export const STUDIO_CHECKS = {
  check_build: {
    builds: /["'](?:Part|WedgePart|CornerWedgePart|TrussPart|SpawnLocation)["']/,
    note:
      "You built parts in Studio. When the build is done, call check_build of roblox-optimum with its container. It finds " +
      "parts that hang in the air, faces that flicker, and parts that fall, which a screenshot hides. Fix what it names, then check again.",
    reminder:
      "Nobody checked the parts you built in Studio. Call check_build of roblox-optimum with their container now, fix what it " +
      "names, and tell the user what is left. This reminder comes once.",
  },
  check_screen: {
    builds: /["']ScreenGui["']|\bStarterGui\b/,
    note:
      "You built UI in Studio. When the screen is done, call check_screen of roblox-optimum. It measures your screens on a phone, a " +
      "tablet, and a TV, and finds text that does not fit, buttons that overlap or are too small for a thumb, and pieces off the screen. " +
      "Fix what it names, then check again.",
    reminder:
      "Nobody checked the screens you built in Studio. Call check_screen of roblox-optimum now, fix what it names, and tell the user " +
      "what is left. This reminder comes once.",
  },
};

function fromToolArgs(args) {
  let read = args;
  if (typeof read === "string") {
    try {
      read = JSON.parse(read);
    } catch {
      return undefined;
    }
  }
  return PATH_KEYS.map((key) => read?.[key]).find((value) => typeof value === "string");
}

/**
 * Resolves the workspace root directory from a hook payload across host shapes.
 */
export function payloadRoot(payload) {
  return typeof payload?.cwd === "string"
    ? payload.cwd
    : (payload?.workspacePaths?.[0] ?? payload?.workspaceRoots?.[0] ?? process.cwd());
}

function patchText(payload) {
  const input = payload?.tool_input;
  return typeof input === "string" ? input : (input?.command ?? input?.patch ?? input?.patchText ?? input?.input);
}

const trimmedLines = (text) => String(text ?? "").split("\n").map((line) => line.trim());

function createsFile(payload) {
  const { args } = unwrapToolCall(payload);
  if (payload?.tool_response?.type === "create") return true;
  if (typeof args?.CodeContent === "string") return args.Overwrite !== true;
  const patch = patchText(payload);
  return typeof patch === "string" && patch.includes("*** Add File:") && !patch.includes("*** Update File:");
}

/**
 * Returns the trimmed lines a call added to files, or an empty set when the payload does not
 * tell new lines from old ones, so that notes never reach the code of someone else.
 */
export function writtenLines(payload) {
  const { args } = unwrapToolCall(payload);
  const reply = payload?.tool_response;
  const patch = patchText(payload);
  const plusLines = (lines) => lines.filter((line) => String(line).startsWith("+")).map((line) => line.slice(1));

  if (Array.isArray(reply?.structuredPatch) && reply.structuredPatch.length > 0) {
    return new Set(trimmedLines(plusLines(reply.structuredPatch.flatMap((hunk) => hunk?.lines ?? [])).join("\n")));
  }
  if (typeof patch === "string" && patch.includes("*** ")) return new Set(trimmedLines(plusLines(patch.split("\n")).join("\n")));

  const chunks = Array.isArray(args?.ReplacementChunks) ? args.ReplacementChunks : [args];
  const edits = createsFile(payload)
    ? [["", args?.content ?? args?.CodeContent]]
    : chunks.map((edit) => [
        edit?.old_string ?? edit?.oldString ?? edit?.TargetContent,
        edit?.new_string ?? edit?.newString ?? edit?.ReplacementContent,
      ]);
  return new Set(
    edits
      .filter(([before, after]) => typeof before === "string" && typeof after === "string")
      .flatMap(([before, after]) => trimmedLines(after).filter((line) => !trimmedLines(before).includes(line))),
  );
}

/**
 * Tells whether a project shows a house style without the three sections: at least three scripts
 * long enough to need headers, and none that has them. Looks no further than the repository.
 */
function hasOwnLayout(path, root) {
  const top = projectDirs(dirname(path)).at(-1);
  const folders = new Set([dirname(path), existsSync(join(top, ".git")) ? top : resolve(root)]);
  let sampled = 0;
  let longScripts = 0;
  for (const folder of folders) {
    if (sampled++ >= SAMPLED_FOLDERS || longScripts >= SAMPLED_SCRIPTS) break;
    try {
      for (const entry of readdirSync(folder, { withFileTypes: true })) {
        const full = join(folder, entry.name);
        if (entry.isDirectory() && !entry.name.startsWith(".") && !VENDOR.includes(entry.name)) folders.add(full);
        if (!entry.isFile() || !/\.luau?$/i.test(entry.name) || normalizePath(full) === normalizePath(path)) continue;
        const text = readFileSync(full, "utf8");
        if (/^-- (?:\/\/|\|) /m.test(text)) return false;
        if (text.split("\n").length > SHORT_SCRIPT) longScripts++;
      }
    } catch {}
  }
  return longScripts >= 3;
}

function styleOf(path, written, isNewFile, root) {
  if (written.size === 0) return [];
  try {
    return inspectStyle(readFileSync(path, "utf8"), { written, isNewScript: isNewFile && !hasOwnLayout(path, root) });
  } catch {
    return [];
  }
}

/**
 * Extracts file paths written by a tool call across Claude Code, Antigravity, and patch tools.
 */
export function targetsFromPayload(payload) {
  const direct =
    fromToolArgs(payload?.tool_input) ??
    fromToolArgs(payload) ??
    fromToolArgs(payload?.toolCall?.args) ??
    fromToolArgs(payload?.toolArgs) ??
    fromToolArgs(payload?.postToolUse?.parameters);
  const base = payloadRoot(payload);
  if (typeof direct === "string") return [isAbsolute(direct) ? direct : resolve(base, direct)];

  const patchSource = patchText(payload);
  if (typeof patchSource !== "string") return [];

  return [...new Set([...patchSource.matchAll(PATCH_TARGET)].map((m) => resolve(base, m[1])))];
}

function parseArgsObject(raw) {
  if (typeof raw !== "string") return raw && typeof raw === "object" ? raw : null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/**
 * Reports whether an adapter's reply to an Open Cloud error stops the call or asks the user,
 * so an empty or allowing reply can never let an unchecked call through.
 */
export function blocksCall(reply) {
  if (!reply || typeof reply !== "object") return false;
  if (typeof reply.exitCode === "number" && reply.exitCode !== 0) return true;
  let parsed;
  try {
    parsed = JSON.parse(String(reply.stdout ?? ""));
  } catch {
    return false;
  }
  const verdict = parsed?.hookSpecificOutput?.permissionDecision ?? parsed?.decision ?? parsed?.action;
  return ["ask", "deny", "force_ask", "block"].includes(verdict);
}

/**
 * Returns the called tool's name and arguments for every host shape, looking through an
 * Antigravity `call_mcp_tool` wrapper and arguments sent as a JSON string.
 */
export function unwrapToolCall(payload) {
  const toolName = String(payload?.tool_name ?? payload?.toolCall?.name ?? "");
  const args = parseArgsObject(payload?.tool_input ?? payload?.toolCall?.args ?? payload?.toolArgs);
  if (toolName === "call_mcp_tool" && args?.ToolName) {
    return { name: String(args.ToolName), args: parseArgsObject(args.Arguments) ?? {} };
  }
  if (args?.Arguments && typeof args.Arguments === "object") return { name: toolName, args: args.Arguments };
  return { name: toolName, args };
}

/**
 * Extracts Studio MCP source from multi_edit or execute_luau payloads when present.
 */
export function studioSourceFromPayload(payload) {
  const { name: effectiveName, args } = unwrapToolCall(payload);

  const isMultiEdit = /(?:^|__|_)(?:multi_edit)$/.test(effectiveName);
  const isExecuteLuau = /(?:^|__|_)(?:execute_luau)$/.test(effectiveName);
  if (!isMultiEdit && !isExecuteLuau) return null;

  const edits = isMultiEdit && Array.isArray(args?.edits) ? args.edits.filter((e) => typeof e?.new_string === "string") : null;
  const source = edits ? edits.map((e) => e.new_string).join("\n") : (args?.new_source ?? args?.source ?? args?.code ?? args?.script ?? "");
  if (typeof source !== "string" || source.trim() === "") return null;
  const fragment = Boolean(edits) && !(edits.length === 1 && edits[0].old_string === "");

  const path = String(args?.path ?? args?.script_path ?? args?.file_path ?? (isExecuteLuau ? "Studio.execute_luau" : "Studio.multi_edit"));
  return {
    kind: isExecuteLuau ? "execute_luau" : "multi_edit",
    source,
    fragment,
    path,
    runContext: typeof args?.runContext === "string" ? args.runContext : "",
  };
}

/**
 * Extracts Open Cloud arguments and matching state from Claude or Antigravity hook payloads.
 */
export function openCloudInputFromPayload(payload) {
  const { name, args } = unwrapToolCall(payload);
  if (/open_cloud_invoke$/.test(name)) return { matched: true, input: args ?? parseArgsObject(payload?.input) };
  if (name !== "" || payload?.toolCall !== undefined) return { matched: false, input: null };
  return { matched: true, input: parseArgsObject(payload?.tool_input) };
}

/**
 * Returns the session ID sanitized for file paths.
 */
export function sessionIdOf(payload) {
  const raw = payload?.conversationId ?? payload?.session_id ?? "default";
  return String(raw).replace(/[^\w-]/g, "_") || "default";
}

/**
 * Returns the per-session queue file path under `${PLUGIN_DATA}/sessions/<id>.json`.
 */
export function sessionQueuePath(payload, sessionsDir = pluginDataDir("sessions")) {
  return join(sessionsDir, `${sessionIdOf(payload)}.json`);
}

/**
 * Removes session queue files whose modification time exceeds 24 hours.
 */
export function cleanupStaleSessions(sessionsDir = pluginDataDir("sessions"), maxAgeMs = SESSION_TTL_MS) {
  if (!existsSync(sessionsDir)) return 0;
  let removed = 0;
  const now = Date.now();
  try {
    for (const entry of readdirSync(sessionsDir)) {
      if (!entry.endsWith(".json")) continue;
      const full = join(sessionsDir, entry);
      try {
        if (now - statSync(full).mtimeMs > maxAgeMs) {
          rmSync(full, { force: true });
          removed++;
        }
      } catch {}
    }
  } catch {}
  return removed;
}

/**
 * Computes a SHA-256 deduplication key over sessionId, normalized path, and findings list.
 */
export function findingsDigest(sessionId, targetPath, problems) {
  return createHash("sha256")
    .update(`${sessionId}\n${normalizePath(targetPath)}\n${problems.join("\n")}`)
    .digest("hex");
}

function readSessionState(file) {
  try {
    const parsed = JSON.parse(readFileSync(file, "utf8"));
    return {
      pending: Array.isArray(parsed.pending) ? parsed.pending : [],
      touched: Array.isArray(parsed.touched) ? parsed.touched : [],
      seenHashes: Array.isArray(parsed.seenHashes) ? parsed.seenHashes : [],
      stopped: Array.isArray(parsed.stopped) ? parsed.stopped : [],
      created: Array.isArray(parsed.created) ? parsed.created : [],
      built: parsed.built && typeof parsed.built === "object" ? parsed.built : {},
    };
  } catch {
    return { pending: [], touched: [], seenHashes: [], stopped: [], created: [], built: {} };
  }
}

function writeSessionState(file, state) {
  mkdirSync(resolve(file, ".."), { recursive: true });
  writeAtomic(file, `${JSON.stringify(state)}\n`);
}

/**
 * Appends deduplicated findings and touched paths to the session queue file.
 */
export function queueSessionReports(payload, checkedPaths, reports, sessionsDir = pluginDataDir("sessions"), advice = "") {
  cleanupStaleSessions(sessionsDir);
  const file = sessionQueuePath(payload, sessionsDir);
  const state = readSessionState(file);
  const sid = sessionIdOf(payload);
  const reported = new Set(reports.map((r) => normalizePath(r.path)));

  for (const p of checkedPaths) {
    const norm = normalizePath(p);
    if (!state.touched.includes(norm)) state.touched.push(norm);
    if (!reported.has(norm)) state.seenHashes = state.seenHashes.filter((entry) => !entry.startsWith(`${norm}\t`));
  }

  const seen = new Set(state.seenHashes);
  let added = 0;
  for (const report of reports) {
    const key = `${normalizePath(report.path)}\t${findingsDigest(sid, report.path, [...report.problems, ...(report.notes ?? [])])}`;
    if (seen.has(key)) continue;
    seen.add(key);
    state.seenHashes.push(key);
    state.pending.push(formatReport([report]));
    added++;
  }

  if (advice !== "") state.pending.push(advice);
  if (checkedPaths.length > 0 || added > 0 || advice !== "") writeSessionState(file, state);
  return { added, file };
}

/**
 * Reads and clears queued pending advisory messages for this session.
 */
export function drainSessionPending(payload, sessionsDir = pluginDataDir("sessions")) {
  const file = sessionQueuePath(payload, sessionsDir);
  if (!existsSync(file)) return [];
  const state = readSessionState(file);
  const pending = state.pending;
  if (pending.length > 0) {
    state.pending = [];
    writeSessionState(file, state);
  }
  return pending;
}

/**
 * Reads touched files not yet stopped on, and records newly stopped files.
 */
export function checkUnstoppedTouched(payload, sessionsDir = pluginDataDir("sessions")) {
  const file = sessionQueuePath(payload, sessionsDir);
  if (!existsSync(file)) return [];
  const state = readSessionState(file);
  const stoppedSet = new Set(state.stopped);
  const remaining = state.touched.filter((p) => !stoppedSet.has(p));
  const reports = remaining.map(checkFile).filter((r) => r.status === "problems");

  if (reports.length === 0) {
    if (Object.keys(state.built).length === 0) rmSync(file, { force: true });
    return [];
  }

  for (const r of reports) {
    const norm = normalizePath(r.path);
    if (!stoppedSet.has(norm)) state.stopped.push(norm);
  }
  writeSessionState(file, state);
  return reports;
}

/**
 * Notes which checked files hold a serious finding, so the end of the turn can look at them
 * again. A file that is clean once more starts over.
 */
export function rememberSerious(payload, checkedPaths, reports, sessionsDir = pluginDataDir("sessions")) {
  const file = sessionQueuePath(payload, sessionsDir);
  const open = new Set(reports.filter((r) => r.problems.some(isSerious)).map((r) => normalizePath(r.path)));
  if (open.size === 0 && !existsSync(file)) return;
  cleanupStaleSessions(sessionsDir);
  const state = readSessionState(file);
  const clean = new Set(checkedPaths.map(normalizePath).filter((path) => !open.has(path)));
  const touched = [...new Set([...state.touched, ...open])].filter((path) => !clean.has(path));
  if (touched.length === 0 && state.created.length === 0 && Object.keys(state.built).length === 0) rmSync(file, { force: true });
  else writeSessionState(file, { ...state, touched, stopped: state.stopped.filter((path) => !clean.has(path)) });
}

/**
 * Notes which scripts the agent created with open style notes, for one reminder at the end of
 * the turn.
 */
export function rememberCreated(payload, reports, sessionsDir = pluginDataDir("sessions")) {
  const created = reports.filter((r) => r.isNewFile && r.notes?.length > 0).map((r) => normalizePath(r.path));
  if (created.length === 0) return;
  const file = sessionQueuePath(payload, sessionsDir);
  const state = readSessionState(file);
  writeSessionState(file, { ...state, created: [...new Set([...state.created, ...created])] });
}

/** Lists the checks that a tool call asks for because it built something in Studio, or that it just ran. */
export function buildSteps(payload) {
  const ran = Object.keys(STUDIO_CHECKS).find((tool) => new RegExp(`(?:^|_)${tool}$`).test(unwrapToolCall(payload).name));
  if (ran) return [[ran, "checked"]];
  const studio = studioSourceFromPayload(payload);
  if (studio?.kind !== "execute_luau" || !studio.source.includes("Instance.new(") || resolveLintMode(payloadRoot(payload)) !== "standard") return [];
  return Object.keys(STUDIO_CHECKS).filter((tool) => STUDIO_CHECKS[tool].builds.test(studio.source)).map((tool) => [tool, "open"]);
}

/**
 * Keeps whether the parts and screens an agent built are checked, and returns the note for the
 * first build of each kind in a session.
 */
export function rememberBuild(payload, sessionsDir = pluginDataDir("sessions")) {
  const steps = buildSteps(payload);
  if (steps.length === 0) return "";
  const file = sessionQueuePath(payload, sessionsDir);
  const state = readSessionState(file);
  writeSessionState(file, { ...state, built: { ...state.built, ...Object.fromEntries(steps) } });
  return steps.filter(([tool, step]) => step === "open" && state.built[tool] === undefined).map(([tool]) => STUDIO_CHECKS[tool].note).join("\n");
}

/** Returns the reminder for parts and screens that were built and never checked, once per build. */
export function takeOpenBuild(payload, sessionsDir = pluginDataDir("sessions")) {
  const file = sessionQueuePath(payload, sessionsDir);
  if (!existsSync(file)) return "";
  const state = readSessionState(file);
  const open = Object.keys(STUDIO_CHECKS).filter((tool) => state.built[tool] === "open");
  if (open.length === 0) return "";
  writeSessionState(file, { ...state, built: { ...state.built, ...Object.fromEntries(open.map((tool) => [tool, "reminded"])) } });
  return open.map((tool) => STUDIO_CHECKS[tool].reminder).join("\n");
}

/**
 * Returns the style notes still open in scripts the agent created, and forgets those scripts.
 */
export function takeOpenNotes(payload, sessionsDir = pluginDataDir("sessions")) {
  const file = sessionQueuePath(payload, sessionsDir);
  if (!existsSync(file)) return [];
  const state = readSessionState(file);
  if (state.created.length === 0) return [];
  writeSessionState(file, { ...state, created: [] });
  return state.created
    .filter((path) => existsSync(path))
    .map((path) => ({ path, status: "clean", problems: [], notes: inspectStyle(readFileSync(path, "utf8"), { isNewScript: true }) }))
    .filter(({ notes }) => notes.length > 0);
}

/**
 * Returns the serious findings that are still open in files changed this session, once per file.
 */
export function takeOpenSerious(payload, sessionsDir = pluginDataDir("sessions")) {
  const file = sessionQueuePath(payload, sessionsDir);
  if (!existsSync(file)) return [];
  const state = readSessionState(file);
  const root = payloadRoot(payload);
  const reports = state.touched
    .filter((path) => !state.stopped.includes(path))
    .map((path) => checkTarget(path, root))
    .map((report) => ({ ...report, problems: (report?.problems ?? []).filter(isSerious) }))
    .filter((report) => report.problems.length > 0);
  if (reports.length > 0) writeSessionState(file, { ...state, stopped: [...state.stopped, ...reports.map((r) => normalizePath(r.path))] });
  return reports;
}

function resolveLintMode(...dirs) {
  const envVal = process.env.CLAUDE_PLUGIN_OPTION_LINTMODE || process.env.ROBLOX_OPTIMUM_LINT_MODE;
  const configured = dirs.map((dir) => readProjectConfig(dir).lintMode).find((mode) => mode !== undefined);
  const raw = String(envVal ?? configured ?? "standard").trim().toLowerCase();
  if (raw === "off" || raw === "hazards-only") return raw;
  return "standard";
}

/**
 * Checks one file in the lint mode of the project it lies in, or returns null when that is off.
 */
function checkTarget(target, root) {
  const mode = resolveLintMode(dirname(target), root);
  return mode === "off" ? null : checkFile(target, { hazardsOnly: mode === "hazards-only" });
}

/**
 * Evaluates disk targets and Studio MCP script edits from a hook payload. The project a file
 * lies in decides its lint mode, ahead of the workspace the agent started in.
 */
export function evaluateWritePayload(payload) {
  const root = payloadRoot(payload);
  const diskResults = targetsFromPayload(payload)
    .map((target) => checkTarget(target, root))
    .filter((result) => result !== null);
  const checkedPaths = diskResults
    .filter((r) => r.status === "clean" || r.status === "problems")
    .map((r) => r.path);
  const written = writtenLines(payload);
  const isNewFile = createsFile(payload);
  const wantsNotes = (path) => checkedPaths.includes(path) && resolveLintMode(dirname(path), root) === "standard";
  const reports = diskResults
    .map((r) => (wantsNotes(r.path) ? { ...r, isNewFile, notes: styleOf(r.path, written, isNewFile, root) } : r))
    .filter((r) => r.status === "problems" || r.notes?.length > 0);

  const lintMode = resolveLintMode(root);
  const studio = lintMode === "off" ? null : studioSourceFromPayload(payload);
  const studioServer = String(payload?.toolCall?.args?.ServerName ?? payload?.tool_name ?? "");
  if (studio && (isRobloxProject(root) || studio.kind === "execute_luau" || /roblox|studio/i.test(studioServer))) {
    const problems =
      lintMode === "hazards-only" || studio.kind === "execute_luau" || studio.fragment
        ? inspectHazardsOnly(studio.source, studio.path, studio.runContext)
        : inspect(studio.source, studio.path, studio.runContext);
    const notes = lintMode === "standard" && studio.kind === "multi_edit" && !studio.fragment ? inspectStyle(studio.source, { isNewScript: true }) : [];
    if (problems.length > 0 || notes.length > 0) {
      reports.push({ path: studio.path, status: problems.length > 0 ? "problems" : "clean", problems, notes });
    }
  }

  return { checkedPaths, reports };
}

/**
 * Builds the reply to an Open Cloud call the gate could not evaluate: the adapter's own
 * blocking verdict when it gives one, otherwise an ask.
 */
function openCloudErrorReply(adapter, payload) {
  const reason = "roblox-optimum: Open Cloud safety check encountered an internal error; verify this call before allowing it.";
  if (adapter?.handleHook) {
    try {
      const reply = adapter.handleHook("open-cloud-error", payload, { reason });
      if (blocksCall(reply)) return { exitCode: reply.exitCode ?? 0, stdout: reply.stdout ?? "", stderr: reply.stderr ?? "" };
    } catch {}
  }
  return {
    exitCode: 0,
    stdout: JSON.stringify({
      hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "ask", permissionDecisionReason: reason },
    }),
    stderr: "",
  };
}

/**
 * Runs a hook mode against an injected adapter and stdin text, returning exit code and output.
 */
export async function runHook({ mode = "post-tool-use", adapter = null, stdinText = null, sessionsDir = pluginDataDir("sessions") } = {}) {
  guardStdoutPipe();
  const raw = stdinText ?? (await readStdin());

  let payload;
  try {
    payload = JSON.parse(raw || "{}");
  } catch {
    payload = undefined;
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return mode === "open-cloud" ? openCloudErrorReply(adapter, {}) : { exitCode: 0, stdout: "", stderr: "" };
  }

  try {
    const root = payloadRoot(payload);
    const helpers = {
      root,
      hookMode: mode,
      isRoblox: isRobloxProject(root),
      compactPointer: COMPACT_POINTER,
      skillGuide: SKILL_GUIDE,
      sessionsDir,
      evaluateWritePayload: () => {
        const result = evaluateWritePayload(payload);
        rememberCreated(payload, result.reports, sessionsDir);
        return result;
      },
      takeOpenNotes: () => takeOpenNotes(payload, sessionsDir),
      rememberBuild: () => rememberBuild(payload, sessionsDir),
      takeOpenBuild: () => takeOpenBuild(payload, sessionsDir),
      queueSessionReports: (checkedPaths, reports, advice) => queueSessionReports(payload, checkedPaths, reports, sessionsDir, advice),
      drainSessionPending: () => drainSessionPending(payload, sessionsDir),
      rememberSerious: (checkedPaths, reports) => rememberSerious(payload, checkedPaths, reports, sessionsDir),
      takeOpenSerious: () => takeOpenSerious(payload, sessionsDir),
      checkUnstoppedTouched: () => checkUnstoppedTouched(payload, sessionsDir),
      formatReport,
      openCloudInput: () => openCloudInputFromPayload(payload),
      decideOpenCloud: (input) => decide(input, root),
    };

    if (process.env.ROBLOX_OPTIMUM === "off") {
      if (adapter?.handleHook) {
        const reply = adapter.handleHook("disabled", payload, helpers);
        return { exitCode: reply?.exitCode ?? 0, stdout: reply?.stdout ?? "", stderr: reply?.stderr ?? "" };
      }
      return { exitCode: 0, stdout: "", stderr: "" };
    }

    if (mode === "session") {
      if (helpers.isRoblox) triggerBackgroundSyncIfStale(CLI_SCRIPT, undefined, root);
      if (adapter?.handleHook) {
        const reply = adapter.handleHook("session", payload, helpers);
        return { exitCode: reply?.exitCode ?? 0, stdout: reply?.stdout ?? "", stderr: reply?.stderr ?? "" };
      }
      return { exitCode: 0, stdout: "", stderr: "" };
    }

    if (mode === "compact") {
      if (!helpers.isRoblox) return { exitCode: 0, stdout: "", stderr: "" };
      if (adapter?.handleHook) {
        const reply = adapter.handleHook("compact", payload, helpers);
        return { exitCode: reply?.exitCode ?? 0, stdout: reply?.stdout ?? "", stderr: reply?.stderr ?? "" };
      }
      return {
        exitCode: 0,
        stdout: JSON.stringify({ hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: COMPACT_POINTER } }),
        stderr: "",
      };
    }

    if (mode === "open-cloud") {
      const { matched, input } = helpers.openCloudInput();
      const verdict = matched ? helpers.decideOpenCloud(input) : undefined;
      if (adapter?.handleHook) {
        const reply = adapter.handleHook("open-cloud", payload, { ...helpers, matched, verdict });
        return { exitCode: reply?.exitCode ?? 0, stdout: reply?.stdout ?? "", stderr: reply?.stderr ?? "" };
      }
      if (!verdict) return { exitCode: 0, stdout: "", stderr: "" };
      return {
        exitCode: 0,
        stdout: JSON.stringify({
          hookSpecificOutput: {
            hookEventName: "PreToolUse",
            permissionDecision: verdict.decision,
            permissionDecisionReason: verdict.reason,
          },
        }),
        stderr: "",
      };
    }

    if (adapter?.handleHook) {
      const reply = adapter.handleHook(mode, payload, helpers);
      return { exitCode: reply?.exitCode ?? 0, stdout: reply?.stdout ?? "", stderr: reply?.stderr ?? "" };
    }

    const { reports } = evaluateWritePayload(payload);
    if (reports.length === 0) return { exitCode: 0, stdout: "", stderr: "" };
    return { exitCode: 2, stdout: "", stderr: formatReport(reports) };
  } catch {
    if (mode === "open-cloud") return openCloudErrorReply(adapter, payload);
    return { exitCode: 0, stdout: "", stderr: "" };
  }
}
