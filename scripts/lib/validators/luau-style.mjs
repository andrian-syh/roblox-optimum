/**
 * Style notes for scripts that use the three-section layout: documentation, comments inside
 * functions, types, and headers. They advise on new code and never fail a check.
 */

import { SECTIONS } from "../core/catalog.mjs";
import { blockClose, matching } from "./luau-blocks.mjs";

const NAMED_FUNCTION = /^[ \t]*(?:(?:local|const)[ \t]+)?function[ \t]+([\w.:]+)[ \t]*(?:<[^>()\n]*>)?[ \t]*\(/gm;
const HEADER = /^\s*--\s*(?:\/\/.*\/\/|\|.*\||\[(?!=*\[).*\]|\{.*\}|\/.*\/)\s*--\s*$/;
const DIRECTIVE = /^--\s*(?:!|selene:|stylua:|luacheck:|roblox-optimum:)/;
const UNTYPED_NAMES = new Set(["", "...", "self", "_"]);
/** Up to this many lines, a script may leave out the headers. */
export const SHORT_SCRIPT = 40;
const TYPE_CHECK = /\btype(?:of)?\([^()\n]*\)\s*[=~]=\s*$/;
const GROUP = /^-- \| (?:Services|Modules|Objects|Configuration|State Management|Private|Public|Functions) \| --\s*$/;
const CATALOG = /^(?:local|const)[ \t]+(\w+)[ \t]*(?::[^=\n]+)?=[ \t]*(?:table\.freeze\()?\{/gm;

const lineAt = (code, at) => code.slice(0, at).split("\n").length;

/**
 * Returns the section a comment line names when the name is all the comment says, ignoring
 * decoration such as `// --`, so prose that mentions a section is not taken for a header.
 */
export function sectionHeaderName(line) {
  const text = line.replace(/[-/=*#[\]\s]+/g, " ").trim().toUpperCase();
  return SECTIONS.includes(text) ? text : null;
}

function topLevelParts(text) {
  const parts = [];
  let depth = 0;
  let from = 0;
  for (let k = 0; k <= text.length; k++) {
    if (k === text.length || (text[k] === "," && depth === 0)) {
      parts.push(text.slice(from, k).trim());
      from = k + 1;
    } else if ("([{<".includes(text[k])) depth++;
    else if (")]}".includes(text[k]) || (text[k] === ">" && text[k - 1] !== "-")) depth--;
  }
  return parts;
}

function namedFunctions(code) {
  const found = [];
  for (const match of code.matchAll(NAMED_FUNCTION)) {
    const close = matching(code, match.index + match[0].length - 1);
    const end = blockClose(code, code.indexOf("function", match.index) + "function".length);
    if (close === -1 || !end || end.token !== "end" || end.at < close) continue;
    const parameters = topLevelParts(code.slice(match.index + match[0].length, close));
    found.push({
      name: match[1],
      line: lineAt(code, match.index),
      isNested: /^[ \t]/.test(match[0]),
      endLine: lineAt(code, end.at),
      untyped: parameters.some((part) => !part.includes(":") && !UNTYPED_NAMES.has(part)),
      returnsUntyped: !/^\s*:/.test(code.slice(close + 1)) && returnsValue(code, close + 1, end.at),
    });
  }
  return found;
}

/**
 * Tells whether a body returns a value of its own, leaving out nested functions.
 */
function returnsValue(code, from, to) {
  const inner = [];
  for (const match of code.slice(from, to).matchAll(/\bfunction\b/g)) {
    const at = from + match.index;
    const end = blockClose(code, at + "function".length);
    if (end) inner.push([at, end.at]);
  }
  return [...code.slice(from, to).matchAll(/\breturn\b[ \t]*(?!end\b|else\b|elseif\b|nil[ \t]*$)[^\s;]/gm)].some(
    ({ index }) => !inner.some(([start, end]) => start < from + index && from + index < end),
  );
}

/**
 * Finds logic that names two or more entries of a table it also loops over, so that the next
 * entry needs an edit there. One named entry, or a table that is only looked up, is fine.
 */
function entriesNamedInLogic(raw, code, withComments) {
  const source = raw.join("\n");
  return [...code.matchAll(CATALOG)].flatMap((match) => {
    const open = match.index + match[0].length - 1;
    const close = matching(code, open);
    if (close === -1 || !new RegExp(`\\bin[ \\t]+(?:pairs\\(|ipairs\\()?${match[1]}\\b`).test(code.slice(close))) return [];

    const names = topLevelParts(code.slice(open + 1, close)).filter((part) => /^(?:[\w]+|\[[^\]]*\])?\s*=?\s*(?:table\.freeze\()?\{/.test(part));
    if (names.length < 2) return [];
    const body = source.slice(open, close);
    const ids = [...body.matchAll(/\b(?:id|Id|ID)\s*=\s*"(\w+)"/g)].map(([, id]) => id);
    const keys = names.flatMap((part) => /^(\w+)\s*=/.exec(part)?.[1] ?? []);
    const uses = (ids.length > 0 ? ids : keys).flatMap((id) => {
      const lines = [...source.matchAll(new RegExp(`"${id}"`, "g"))]
        .filter(({ index }) => index > close && withComments[index] === " " && !TYPE_CHECK.test(source.slice(Math.max(0, index - 80), index)) && !/^(?:local|const)[ \t]+[A-Z_]+\b/.test(raw[lineAt(source, index) - 1]))
        .map(({ index }) => lineAt(source, index));
      return lines.length > 0 ? [{ id, lines }] : [];
    });
    return uses.length < 2 ? [] : uses.flatMap(({ lines }) => lines);
  });
}

function hasComment(raw, code, line) {
  let above = line - 2;
  while (above >= 0 && /^\s*@\w+/.test(raw[above])) above--;
  return above >= 0 && code[above].trim() === "" && raw[above].trim() !== "" && !HEADER.test(raw[above]);
}

/**
 * Returns the comment that starts on a line outside a string, or an empty string.
 */
function commentOn(raw, kept, code) {
  const at = kept.search(/--/);
  if (at === -1 || code.slice(at).trim() !== "") return "";
  return raw.slice(at).trim();
}

/**
 * Lists the notes for one script as `{ rule, lines }`. `written` limits them to lines the agent
 * just wrote, compared by their text. `isNewScript` judges a script without any header as well.
 */
export function styleNotes(source, { code, withComments }, { written = null, isNewScript = false } = {}) {
  const raw = source.split("\n");
  const stripped = code.split("\n");
  const kept = withComments.split("\n");
  const sections = raw.flatMap((text, index) => {
    const name = text.startsWith("--") ? sectionHeaderName(text) : null;
    return name === null ? [] : [{ name, line: index + 1 }];
  });
  const usesLayout = new Set(sections.map(({ name }) => name)).size >= 2 || raw.some((text) => GROUP.test(text));
  const functions = namedFunctions(code);
  if (!usesLayout && !(isNewScript && functions.length > 0)) return [];

  const isNew = (line) => written === null || written.has(raw[line - 1].trim());
  const notes = [];
  const add = (rule, lines) => {
    const own = [...new Set(lines)].filter(isNew);
    if (own.length > 0) notes.push({ rule, lines: own });
  };

  const startup = sections.find(({ name }) => name === "INITIALIZATION")?.line ?? Infinity;
  add(
    "Function without documentation",
    functions.filter((fn) => !fn.isNested && fn.line < startup && !hasComment(raw, stripped, fn.line)).map((fn) => fn.line),
  );
  add("Function without types", functions.filter((fn) => fn.untyped || fn.returnsUntyped).map((fn) => fn.line));

  const inBody = (line) => functions.some((fn) => line > fn.line && line < fn.endLine);
  add(
    "Comment inside a function",
    raw.flatMap((text, index) => {
      const comment = inBody(index + 1) ? commentOn(text, kept[index], stripped[index]) : "";
      return comment === "" || DIRECTIVE.test(comment) || HEADER.test(comment) ? [] : [index + 1];
    }),
  );

  add("Blank line after a header", raw.flatMap((text, index) => (HEADER.test(text) && raw[index + 1]?.trim() === "" && raw[index + 2] !== undefined ? [index + 1] : [])));

  if (sections.length === 0 && raw.length > SHORT_SCRIPT && functions.length > 0) {
    add("Script without section headers", [raw.findIndex((text, index) => stripped[index].trim() !== "") + 1]);
  }
  add("Entry named in the logic", entriesNamedInLogic(raw, code, withComments));

  const variables = sections.find(({ name }) => name === "VARIABLES");
  const next = sections.find(({ line }) => line > (variables?.line ?? Infinity));
  if (variables && next && raw.length > SHORT_SCRIPT && !raw.slice(variables.line, next.line - 1).some((text) => HEADER.test(text))) {
    add("Variables without group headers", [variables.line]);
  }

  return notes;
}
