/**
 * Deterministic static validator for Roblox Luau source files and directory trees.
 * Supports full standards checking, probe-lenient hazard mode, and > 1 MiB / vendor skips.
 */

import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, sep } from "node:path";

import {
  BLOCK_WORDS,
  EXPRESSION_IF_BEFORE,
  CONTEXT_ERRORS,
  DEPRECATED,
  EXITS,
  HAZARDS,
  LOOP_START,
  NEVER_YIELDS,
  NOT_CALLS,
  ROBLOX_MARKERS,
  SECTIONS,
  YIELDS,
} from "../core/catalog.mjs";
import { VENDOR as VENDOR_DIRS } from "../core/project.mjs";
import { applySuppressions } from "../core/suppress.mjs";

export const MAX_SYNC_FILE_BYTES = 1024 * 1024;
const ALL_VENDOR = VENDOR_DIRS;

function serviceCall(name) {
  return new RegExp(`(?:Get|Find)Service\\s*\\(\\s*["'\`]${name}["'\`]`);
}

/**
 * Pairs every block opener with its closing keyword in one pass, skipping the `then` of an
 * if-expression, which has no `end`.
 */
function blockPairs(code) {
  const words = new RegExp(BLOCK_WORDS.source, "g");
  const open = [];
  const pairs = new Map();
  let continues = false;
  let expressionThens = 0;
  let word;

  while ((word = words.exec(code)) !== null) {
    const token = word[0];
    const end = word.index + token.length;
    if (token === "if") {
      if (EXPRESSION_IF_BEFORE.test(code.slice(Math.max(0, word.index - 16), word.index))) expressionThens++;
    } else if (token === "elseif") {
      continues = true;
    } else if (token === "then" && continues) {
      continues = false;
    } else if (token === "then" && expressionThens > 0) {
      expressionThens--;
    } else if (token === "end" || token === "until") {
      const opener = open.pop();
      if (opener !== undefined) pairs.set(opener, { at: word.index, end, token });
    } else {
      open.push(end);
    }
  }

  return pairs;
}

let pairsCache = { code: null, pairs: new Map(), openers: [] };

/**
 * Returns the keyword that closes the block opened by the last keyword before `from`, or null
 * when that block never closes.
 */
function blockClose(code, from) {
  if (pairsCache.code !== code) {
    const pairs = blockPairs(code);
    pairsCache = { code, pairs, openers: [...pairs.keys()].sort((a, b) => a - b) };
  }
  const { openers, pairs } = pairsCache;
  let low = 0;
  let high = openers.length - 1;
  let opener = -1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (openers[mid] <= from) {
      opener = openers[mid];
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  if (opener < 0 || new RegExp(BLOCK_WORDS.source).test(code.slice(opener, from))) return null;
  return pairs.get(opener);
}

function withoutClosures(body) {
  const opener = /\bfunction\b/g;
  let out = "";
  let last = 0;
  let found;

  while ((found = opener.exec(body)) !== null) {
    const close = blockClose(body, found.index + found[0].length);
    if (close === null) return out + body.slice(last, found.index);

    out += `${body.slice(last, found.index)} `;
    last = close.end;
    opener.lastIndex = close.end;
  }

  return out + body.slice(last);
}

function mayYieldOrLeave(body) {
  if (YIELDS.test(body) || EXITS.test(body)) return true;

  const calls = body.matchAll(/(?<![\w.:])([A-Za-z_]\w*(?:\s*[.:]\s*[A-Za-z_]\w*)*)\s*\(/g);
  for (const [, callee] of calls) {
    const name = callee.replace(/\s+/g, "");
    if (!NOT_CALLS.test(name) && !NEVER_YIELDS.test(name)) return true;
  }

  return false;
}

function frozenLoops(lines) {
  const code = lines.join("\n");
  const found = [];
  const starts = new RegExp(LOOP_START.source, "g");
  let line = 1;
  let counted = 0;
  let loop;

  while ((loop = starts.exec(code)) !== null) {
    for (; counted < loop.index; counted++) if (code[counted] === "\n") line++;

    const isRepeat = loop[0] === "repeat";
    const close = blockClose(code, loop.index + loop[0].length);
    if (close === null || close.token !== (isRepeat ? "until" : "end")) continue;
    if (isRepeat && !/^\s*(?:\(\s*)?false\b/.test(code.slice(close.end))) continue;

    const body = withoutClosures(code.slice(loop.index + loop[0].length, close.at));
    if (mayYieldOrLeave(body)) continue;

    const shape = isRepeat ? "repeat ... until false, like a while true do," : "while true do";
    found.push(
      `Line ${line}: this ${shape} never yields and never exits, which freezes the thread. ` +
        `Add task.wait(), or a condition that breaks.`,
    );
  }

  return found;
}

function yieldingUpdates(code) {
  const found = [];
  const calls = /:UpdateAsync\s*\([^{};]*?\bfunction\s*\([^)]*\)/g;
  let line = 1;
  let counted = 0;
  let match;

  while ((match = calls.exec(code)) !== null) {
    for (; counted < match.index; counted++) if (code[counted] === "\n") line++;

    const close = blockClose(code, match.index + match[0].length);
    if (close === null || close.token !== "end") continue;

    const body = withoutClosures(code.slice(match.index + match[0].length, close.at));
    if (YIELDS.test(body)) {
      found.push(
        `Line ${line}: DataStore:UpdateAsync() callback is unsafe: yielding inside an UpdateAsync ` +
          `transform function is forbidden by Roblox and aborts the write. Compute synchronously.`,
      );
    }
  }

  return found;
}

const NOT_CREATABLE_INSTANCE =
  /(?<![.:\w])Instance\.new\s*\(\s*["'`](EditableMesh|EditableImage|BasePart|Light|PVInstance|JointInstance|FaceInstance|TriangleMeshPart|BevelMesh)["'`]\s*(?:,|\))/g;

const CONTENT_STRING_ASSIGN =
  /\.(Mesh|Texture|Image|ColorMap|NormalMap|RoughnessMap|MetalnessMap|EmissiveMask)Content\s*=(?!=)\s*(?:["'`]|\[=*\[)/g;

function instanceFindings(raw, lines) {
  const found = [];

  for (let k = 0; k < raw.length; k++) {
    const rawLine = raw[k];
    const strippedLine = lines[k] ?? "";

    for (const hit of rawLine.matchAll(NOT_CREATABLE_INSTANCE)) {
      if (strippedLine[hit.index] !== rawLine[hit.index]) continue;
      found.push({
        line: k + 1,
        text:
          `Line ${k + 1}: NotCreatable Instance.new() ("${hit[1]}") fails at runtime: ` +
          `use AssetService or a concrete subclass.`,
      });
    }

    for (const hit of rawLine.matchAll(CONTENT_STRING_ASSIGN)) {
      if (strippedLine[hit.index] !== rawLine[hit.index]) continue;
      found.push({
        line: k + 1,
        text:
          `Line ${k + 1}: Content property string assignment (.${hit[1]}Content) fails at runtime: ` +
          `use Content.fromAssetId()/fromUri() or AssetService:CreateMeshPartAsync().`,
      });
    }
  }

  return found;
}

/**
 * Blanks comments and string literals while keeping interpolated expressions intact.
 */
export function stripNonCode(rawSource, keepLineComments = false) {
  const source = String(rawSource ?? "").replace(/\r\n/g, "\n");
  const out = source.split("");
  const n = source.length;
  let i = 0;

  const blank = (from, to) => {
    for (let k = from; k < to && k < n; k++) {
      if (out[k] !== "\n") out[k] = " ";
    }
  };

  const longOpen = /(--)?\[(=*)\[/y;

  while (i < n) {
    const two = source.slice(i, i + 2);
    longOpen.lastIndex = i;
    const long = longOpen.exec(source);

    if (long && (two === "--" || source[i] === "[")) {
      const close = "]" + long[2] + "]";
      const end = source.indexOf(close, i + long[0].length);
      const stop = end === -1 ? n : end + close.length;
      blank(i, stop);
      i = stop;
      continue;
    }

    if (two === "--") {
      const end = source.indexOf("\n", i);
      const stop = end === -1 ? n : end;
      if (!keepLineComments) blank(i, stop);
      i = stop;
      continue;
    }

    if (source[i] === '"' || source[i] === "'") {
      const quote = source[i];
      let j = i + 1;
      while (j < n && source[j] !== quote && source[j] !== "\n") {
        if (source[j] === "\\" && source[j + 1] === "z") {
          j += 2;
          while (j < n && /\s/.test(source[j])) j++;
          continue;
        }
        j += source[j] === "\\" ? 2 : 1;
      }
      blank(i, Math.min(j + 1, n));
      i = Math.min(j + 1, n);
      continue;
    }

    if (source[i] === "`") {
      let j = i + 1;
      let from = i;
      while (j < n && source[j] !== "`" && source[j] !== "\n") {
        if (source[j] === "\\" && source[j + 1] === "z") {
          j += 2;
          while (j < n && /\s/.test(source[j])) j++;
          continue;
        }
        if (source[j] === "\\") {
          j += 2;
          continue;
        }
        if (source[j] !== "{") {
          j++;
          continue;
        }

        blank(from, j + 1);
        let depth = 1;
        j++;
        while (j < n && depth > 0 && source[j] !== "\n") {
          const quote = source[j];
          if (quote === '"' || quote === "'" || quote === "`") {
            let k = j + 1;
            while (k < n && source[k] !== quote && source[k] !== "\n") k += source[k] === "\\" ? 2 : 1;
            blank(j, Math.min(k + 1, n));
            j = Math.min(k + 1, n);
            continue;
          }
          if (quote === "{") depth++;
          else if (quote === "}") depth--;
          j++;
        }
        from = j - 1;
      }
      blank(from, Math.min(j + 1, n));
      i = Math.min(j + 1, n);
      continue;
    }

    i++;
  }

  return out.join("");
}

function shadowed(code, name) {
  const global = /^(\w+)\(\)$/.exec(name)?.[1];
  if (global === undefined) return false;

  return new RegExp(`\\b(?:local\\s+function\\s+|function\\s+|local\\s+)${global}\\b`).test(code);
}

function usesThisLayout(names) {
  return new Set(names).size >= 2;
}

/**
 * Returns the section a comment line names when the name is all the comment says, ignoring
 * decoration such as `// --`, so prose that mentions a section is not taken for a header.
 */
function sectionHeaderName(line) {
  const text = line.replace(/[-/=*#[\]\s]+/g, " ").trim().toUpperCase();
  return SECTIONS.includes(text) ? text : null;
}

function findingsIn(rawSource, path, runContext, { hazardsOnly = false } = {}) {
  const source = String(rawSource ?? "").replace(/\r\n/g, "\n");
  const problems = [];
  const code = stripNonCode(source);

  if (!hazardsOnly && /\bfunction\b/.test(code)) {
    const seen = [];
    stripNonCode(source, true).split("\n").forEach((line, idx) => {
      if (!line.trimStart().startsWith("--")) return;
      for (const name of SECTIONS) {
        if (sectionHeaderName(line) === name) seen.push({ name, line: idx + 1 });
      }
    });

    const order = seen.map((s) => s.name);

    if (usesThisLayout(order)) {
      const present = SECTIONS.map((s) => seen.find((x) => x.name === s)).filter(Boolean);
      for (let k = 1; k < present.length; k++) {
        if (present[k].line < present[k - 1].line) {
          problems.push(
            `Section order is wrong: ${present[k].name} (line ${present[k].line}) appears before ` +
              `${present[k - 1].name} (line ${present[k - 1].line}). Required order: ${SECTIONS.join(" > ")}.`,
          );
          break;
        }
      }
    }
  }

  const lines = code.split("\n");
  const deprecated = [];

  for (const [pattern, name, replacement, status] of DEPRECATED) {
    if (shadowed(code, name)) continue;
    for (let k = 0; k < lines.length; k++) {
      if (pattern.test(lines[k])) {
        deprecated.push({ line: k + 1, text: `Line ${k + 1}: ${name} is ${status}. Use ${replacement}.` });
      }
    }
  }

  for (const [pattern, name, why] of HAZARDS) {
    for (let k = 0; k < lines.length; k++) {
      if (pattern.test(lines[k])) {
        deprecated.push({ line: k + 1, text: `Line ${k + 1}: ${name} is unsafe: ${why}.` });
      }
    }
  }

  const raw = source.split("\n");

  for (const { suffix, runContext: sideContext, side, members } of CONTEXT_ERRORS) {
    const matchesSide = runContext ? runContext === sideContext : suffix.test(path);
    if (!matchesSide) continue;
    for (const [pattern, name, why] of members) {
      const call = /^[A-Za-z]+$/.test(name) ? serviceCall(name) : null;
      for (let k = 0; k < lines.length; k++) {
        const hit = call ? call.exec(raw[k] ?? "") : null;
        if (pattern.test(lines[k]) || (hit && lines[k]?.[hit.index] === raw[k][hit.index])) {
          deprecated.push({
            line: k + 1,
            text: `Line ${k + 1}: ${name} in ${side}. The filename says which side this runs on, and ${why}.`,
          });
        }
      }
    }
  }

  deprecated.push(...instanceFindings(raw, lines));
  deprecated.sort((a, b) => a.line - b.line);
  problems.push(...deprecated.map((d) => d.text));
  problems.push(...yieldingUpdates(code));
  problems.push(...frozenLoops(lines));

  return problems;
}

/**
 * Returns standards violations in one Luau source string in reading order.
 */
export function inspect(source, path = "", runContext = "") {
  return inspectDetailed(source, path, runContext).problems;
}

/**
 * Returns findings after applying suppression directives plus suppression metadata.
 */
export function inspectDetailed(source, path = "", runContext = "", options = {}) {
  const normalized = String(source ?? "").replace(/\r\n/g, "\n");
  return applySuppressions(
    stripNonCode(normalized, true),
    findingsIn(normalized, path, runContext, options),
  );
}

/**
 * Runs hazard and deprecation checks without section-layout requirements for Studio probes.
 */
export function inspectHazardsOnly(source, path = "", runContext = "") {
  return inspectDetailed(source, path, runContext, { hazardsOnly: true }).problems;
}

/**
 * Validates one Luau or Lua file on disk, skipping vendored trees and files above 1 MiB.
 */
export function checkFile(path, options = {}) {
  if (typeof path !== "string") return { path: String(path), status: "unreadable", problems: [] };
  if (!/\.luau?$/i.test(path)) return { path, status: "not-luau", problems: [] };

  const parts = path.split(sep).flatMap((p) => p.split("/"));
  if (parts.some((p) => ALL_VENDOR.includes(p))) return { path, status: "vendored", problems: [] };

  let st;
  try {
    st = statSync(path);
  } catch {
    return { path, status: "unreadable", problems: [] };
  }
  if (st.size > MAX_SYNC_FILE_BYTES) return { path, status: "too-large", problems: [] };

  let source;
  try {
    source = readFileSync(path, "utf8");
  } catch {
    return { path, status: "unreadable", problems: [] };
  }

  if (!/\.luau$/i.test(path) && !ROBLOX_MARKERS.test(source)) {
    return { path, status: "not-roblox", problems: [] };
  }

  const inspectOpts = options && typeof options === "object" ? options : {};
  const { problems, suppressed, fileAllows } = inspectDetailed(source, path, "", inspectOpts);
  const hasProcessReceipt = /\.ProcessReceipt\s*=(?!=)/.test(stripNonCode(source));
  return { path, status: problems.length === 0 ? "clean" : "problems", problems, suppressed, fileAllows, hasProcessReceipt };
}

/**
 * Expands directory arguments recursively into Luau and Lua file paths, skipping vendor trees.
 */
export function expandPaths(paths) {
  const out = [];
  const visit = (target, fromDir) => {
    let st;
    try {
      st = statSync(target);
    } catch {
      if (!fromDir) out.push(target);
      return;
    }
    if (!st.isDirectory()) {
      if (!fromDir || /\.luau?$/i.test(target)) out.push(target);
      return;
    }
    for (const entry of readdirSync(target, { withFileTypes: true })) {
      if (entry.name.startsWith(".") || ALL_VENDOR.includes(entry.name)) continue;
      visit(join(target, entry.name), true);
    }
  };
  for (const p of paths) visit(p, false);
  return out;
}

/**
 * Checks multiple paths and flags duplicate ProcessReceipt assignments across files.
 */
export function checkBatch(paths) {
  const expanded = expandPaths(paths);
  const results = expanded.map(checkFile);
  const receiptOwners = results.filter((r) => r.hasProcessReceipt);

  if (receiptOwners.length > 1) {
    const names = receiptOwners.map((r) => r.path).join(", ");
    for (const owner of receiptOwners) {
      if (owner.fileAllows?.has("marketplaceservice-processreceipt")) {
        owner.suppressed++;
        continue;
      }
      owner.problems.push(
        `MarketplaceService.ProcessReceipt is assigned in multiple files (${names}): Roblox allows ` +
          `only one callback per place, so the last assignment overwrites the others.`,
      );
      owner.status = "problems";
    }
  }

  return results;
}
