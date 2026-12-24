/**
 * Fetches the mirrored Roblox API dump and latest Luau release with a 5-second timeout and
 * atomic cache writes, falling back silently to built-in rules and any cached overlay.
 */

import { existsSync, mkdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { join } from "node:path";

import { builtinDeprecatedNames, serviceReceiverPattern } from "./catalog.mjs";
import { applyOverlay, cacheDir, overlayEntries, overlayPath, readOverlay } from "./overlay.mjs";
import { readProjectConfig } from "./project.mjs";

const TRACKER_BASE = "https://raw.githubusercontent.com/MaximumADHD/Roblox-Client-Tracker/roblox";
const LUAU_LATEST_URL = "https://api.github.com/repos/luau-lang/luau/releases/latest";

const STALE_AFTER_MS = 24 * 60 * 60 * 1000;
const RETRY_AFTER_MS = 60 * 60 * 1000;
const ATTEMPT_FILE = "last-sync-attempt";
const MAX_RESPONSE_BYTES = 50 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 5000;
const IDENTIFIER = /^[A-Za-z_]\w*$/;

/**
 * Sanitizes a third-party release tag to digits and dots, or returns "unknown".
 */
export function releaseVersion(text) {
  const trimmed = typeof text === "string" ? text.trim() : "";
  return /^\d+(?:\.\d+){1,3}$/.test(trimmed) ? trimmed : "unknown";
}

/**
 * Replaces a file atomically via a process-unique temporary file rename.
 */
export function writeAtomic(file, text) {
  const temporary = `${file}.${process.pid}.tmp`;
  try {
    writeFileSync(temporary, text);
    renameSync(temporary, file);
  } finally {
    rmSync(temporary, { force: true });
  }
}

function readTags(tags) {
  if (!Array.isArray(tags)) return { deprecated: false, preferred: null };
  let deprecated = false;
  let preferred = null;

  for (const tag of tags) {
    if (tag === "Deprecated") deprecated = true;
    else if (tag && typeof tag === "object" && typeof tag.PreferredDescriptorName === "string") {
      preferred = tag.PreferredDescriptorName;
    }
  }
  return { deprecated, preferred };
}

/**
 * Extracts unambiguous deprecated service methods from Full-API-Dump.json.
 */
export function extractUnambiguousDeprecations(apiDump, existingNames = new Set()) {
  const classes = Array.isArray(apiDump?.Classes) ? apiDump.Classes : [];
  const activeMembers = new Set();
  const candidates = [];

  for (const cls of classes) {
    if (typeof cls?.Name !== "string" || !IDENTIFIER.test(cls.Name)) continue;
    const classTags = readTags(cls?.Tags);
    const isService = Array.isArray(cls?.Tags) && cls.Tags.includes("Service");
    const members = Array.isArray(cls?.Members) ? cls.Members : [];
    const classMethods = new Set();

    for (const member of members) {
      if (member?.MemberType === "Function" || member?.MemberType === "YieldFunction") {
        const mTags = readTags(member?.Tags);
        if (!mTags.deprecated) classMethods.add(member.Name);
      }
    }

    for (const member of members) {
      const memberName = member?.Name;
      if (typeof memberName !== "string" || !IDENTIFIER.test(memberName)) continue;

      const memberTags = readTags(member?.Tags);
      const isDeprecated = classTags.deprecated || memberTags.deprecated;
      if (!isDeprecated) {
        activeMembers.add(memberName);
        continue;
      }

      const preferred = memberTags.preferred;
      if (
        isService &&
        !classTags.deprecated &&
        (member.MemberType === "Function" || member.MemberType === "YieldFunction") &&
        typeof preferred === "string" &&
        IDENTIFIER.test(preferred) &&
        preferred !== memberName &&
        classMethods.has(preferred)
      ) {
        candidates.push({
          className: cls.Name,
          memberName,
          preferred,
        });
      }
    }
  }

  const seenMemberNames = new Map();
  for (const c of candidates) {
    seenMemberNames.set(c.memberName, (seenMemberNames.get(c.memberName) ?? 0) + 1);
  }

  const out = [];
  for (const { className, memberName, preferred } of candidates) {
    if (activeMembers.has(memberName)) continue;
    if ((seenMemberNames.get(memberName) ?? 0) !== 1) continue;
    if (memberName.length < 10) continue;

    const fullName = `${className}:${memberName}()`;
    if (existingNames.has(fullName)) continue;
    if ([...existingNames].some((existing) => existing.includes(memberName))) continue;

    const replacement = `${className}:${preferred}()`;
    const receiver = serviceReceiverPattern(className);

    out.push({
      pattern: `${receiver}:${memberName}\\s*\\(`,
      name: fullName,
      replacement,
      why: `${fullName} is marked Deprecated in the Roblox Engine API dump in favor of ${replacement}.`,
      instead: `${replacement}.`,
      read: "currency/engine-physics-world.md",
    });
  }

  return out;
}

/**
 * Renders the cached overlay into Markdown for MCP resource readers.
 */
export function renderLiveCurrencyMarkdown(overlay) {
  if (!overlay) {
    return (
      "# Live currency overlay\n\n" +
      "No local live currency overlay has been synced yet. Run `npx roblox-optimum sync` to fetch " +
      "the latest Roblox Engine API dump and Luau release metadata.\n"
    );
  }

  const entries = overlayEntries(overlay);
  const syncedAt = /^\d{4}-\d{2}-\d{2}$/.test(overlay.syncedAt ?? "") ? overlay.syncedAt : "unknown";
  const lines = [
    "# Live currency overlay",
    "",
    `- Engine Version: \`${releaseVersion(overlay.engineVersion)}\``,
    `- Luau Release: \`${releaseVersion(overlay.luauVersion)}\``,
    `- Synced At: \`${syncedAt}\``,
    `- Dynamic Unambiguous Deprecations Added: ${entries.length}`,
    "",
  ];

  if (entries.length > 0) {
    lines.push("## Newly detected unambiguous deprecations", "", "| Deprecated Member | Replacement |", "|---|---|");
    for (const d of entries) {
      lines.push(`| \`${d.name}\` | \`${d.replacement}\` |`);
    }
    lines.push("");
  }

  return lines.join("\n");
}

async function fetchWithTimeout(url, asJson = false, timeoutMs = FETCH_TIMEOUT_MS) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: { "User-Agent": "roblox-optimum-currency-sync" },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
  const tooLarge = () => new Error(`response from ${url} is larger than ${MAX_RESPONSE_BYTES} bytes`);
  if (Number(res.headers.get("content-length")) > MAX_RESPONSE_BYTES) throw tooLarge();
  const chunks = [];
  let size = 0;
  for await (const chunk of res.body ?? []) {
    size += chunk.byteLength;
    if (size > MAX_RESPONSE_BYTES) {
      await res.body.cancel().catch(() => {});
      throw tooLarge();
    }
    chunks.push(chunk);
  }
  const text = new TextDecoder().decode(Buffer.concat(chunks));
  return asJson ? JSON.parse(text) : text.trim();
}

/**
 * Syncs engine version, Luau release, and API dump into cache; returns the cached fallback on
 * error, and in offline mode without sending a request.
 */
export async function syncCurrency(dir = cacheDir(), options = {}) {
  const timeoutMs = options.timeoutMs ?? FETCH_TIMEOUT_MS;
  try {
    if (offlineRequested()) throw new Error("offline mode is on, so no request was sent");
    const [versionText, luauRelease, apiDump] = await Promise.all([
      fetchWithTimeout(`${TRACKER_BASE}/version.txt`, false, timeoutMs),
      fetchWithTimeout(LUAU_LATEST_URL, true, timeoutMs).catch(() => null),
      fetchWithTimeout(`${TRACKER_BASE}/Full-API-Dump.json`, true, timeoutMs),
    ]);

    if (!Array.isArray(apiDump?.Classes) || apiDump.Classes.length === 0) {
      throw new Error("the API dump has no classes; keeping the cached overlay");
    }
    const existingNames = builtinDeprecatedNames();
    const deprecated = extractUnambiguousDeprecations(apiDump, existingNames);
    const overlay = {
      engineVersion: releaseVersion(versionText),
      luauVersion: releaseVersion(luauRelease?.tag_name),
      syncedAt: new Date().toISOString().slice(0, 10),
      deprecated,
    };

    mkdirSync(dir, { recursive: true });
    writeAtomic(overlayPath(dir), `${JSON.stringify(overlay, null, 2)}\n`);
    writeAtomic(join(dir, "live-currency.md"), renderLiveCurrencyMarkdown(overlay));
    applyOverlay(overlay);
    return { ...overlay, fallback: false };
  } catch (error) {
    if (options.strict) throw error;
    const cached = readOverlay(dir);
    if (cached) applyOverlay(cached);
    return {
      engineVersion: cached?.engineVersion ?? "builtin",
      luauVersion: cached?.luauVersion ?? "builtin",
      syncedAt: cached?.syncedAt ?? "none",
      deprecated: cached?.deprecated ?? [],
      fallback: true,
      error: error.message,
    };
  }
}

function isOverlayStale(dir = cacheDir()) {
  const file = overlayPath(dir);
  if (!existsSync(file)) return true;
  try {
    const age = Date.now() - statSync(file).mtimeMs;
    return age < 0 || age > STALE_AFTER_MS;
  } catch {
    return true;
  }
}

/**
 * Returns whether a background sync started within the retry cooldown window.
 */
export function attemptedRecently(dir = cacheDir()) {
  try {
    const age = Date.now() - statSync(join(dir, ATTEMPT_FILE)).mtimeMs;
    return age >= 0 && age < RETRY_AFTER_MS;
  } catch {
    return false;
  }
}

/**
 * Reports whether the environment, the Claude Code plugin option, or the project config turns
 * network access off; "0", "false", "off", and "no" leave it on.
 */
export function offlineRequested(root = null, env = process.env) {
  const flag = String(env.ROBLOX_OPTIMUM_OFFLINE ?? "").trim().toLowerCase();
  return (
    !["", "0", "false", "off", "no"].includes(flag) ||
    String(env.CLAUDE_PLUGIN_OPTION_OFFLINEMODE ?? "").trim().toLowerCase() === "true" ||
    Boolean(root && readProjectConfig(root)?.offlineMode === true)
  );
}

/**
 * Spawns a detached quiet sync process when the cache is stale and offline mode is unset.
 */
export function triggerBackgroundSyncIfStale(scriptPath, dir = cacheDir(), root = null) {
  if (offlineRequested(root) || !isOverlayStale(dir) || attemptedRecently(dir)) return false;
  try {
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, ATTEMPT_FILE), `${new Date().toISOString()}\n`);
    const child = spawn(process.execPath, [scriptPath, "sync", "--quiet"], {
      detached: true,
      stdio: "ignore",
    });
    child.unref();
    return true;
  } catch {
    return false;
  }
}

/**
 * Renders live-currency.md from the cached overlay on disk.
 */
export function readLiveCurrencyResource(dir = cacheDir()) {
  return renderLiveCurrencyMarkdown(readOverlay(dir));
}
