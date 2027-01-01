/**
 * Finds purchase, saved data, remote, and leak bugs that need the shape of a whole file. Each
 * rule stays silent when a helper, another file, or an unusual form could make the code right.
 */

import { blockClose, matching, withoutClosures } from "./luau-blocks.mjs";

const NAME = "[A-Za-z_]\\w*";
const FUNCTION = new RegExp(`\\bfunction\\b\\s*(${NAME}(?:[.:]${NAME})*)?\\s*(?:<[^>()]*>)?\\s*\\(`, "g");
const RUN_SIGNAL = /\b(?:Heartbeat|Stepped|RenderStepped|PreSimulation|PostSimulation|PreAnimation|PreRender)\s*:\s*Connect\s*\(/g;
const GRANTED = /\.\s*(?:PurchaseGranted|Processed)\b/;
const REFUSED = /\bNotProcessedYet\b/;
const PLAYER_SIGNAL = /\b(?:PlayerAdded|CharacterAdded|OnServerEvent)\s*:\s*Connect$/;
const RUNS_BARE = /(?:[:.]\s*(?:Connect|Once|ConnectParallel)|\bBindToClose|\btask\s*\.\s*(?:spawn|defer|delay))$/;
/** A stored flag or fixed value, which has no newer progress to overwrite. */
const CONSTANT_VALUE = /,\s*(?:true|false|[\d.]+)?\s*$/;
const OVERWRITES = "DataStore:SetAsync() on player data overwrites whatever another server saved. Use UpdateAsync() and read the stored value in its callback";
const PLAYER_KEY = /\.\s*UserId\b|\buser_?id\b/i;
const HAS_LOCK = /\b[Ll]ock|[a-z_]Lock|\bLOCK|_LOCK|MemoryStore/;
const IGNORES_STORED =
  "UpdateAsync ignores the stored data: this overwrites whatever another server saved, like SetAsync(). Check in the callback that this server still owns the key, or change the value it receives";
const PROTECTED = /(?:^|[^\w.:])x?pcall$/;

function parameters(text) {
  const names = [];
  let depth = 0;
  let from = 0;
  for (let k = 0; k <= text.length; k++) {
    if ("([{".includes(text[k] ?? " ")) depth++;
    else if (")]}".includes(text[k] ?? " ")) depth--;
    else if (k === text.length || (text[k] === "," && depth === 0)) {
      const name = new RegExp(`^\\s*(${NAME})`).exec(text.slice(from, k))?.[1];
      if (name) names.push(name);
      from = k + 1;
    }
  }
  return names;
}

/**
 * Returns the text of the call a position is an argument of, such as `signal:Connect`.
 */
function hostCall(code, at) {
  let depth = 0;
  for (let k = at - 1; k >= 0 && at - k < 4000; k--) {
    if (")]}".includes(code[k])) depth++;
    else if ("([{".includes(code[k]) && depth-- === 0) {
      return code[k] === "(" ? code.slice(Math.max(0, k - 120), k).trimEnd() : "";
    }
  }
  return "";
}

/**
 * Lists every function with its name, parameters, body range, and the call it is passed to.
 */
function functionsIn(code) {
  const found = [];
  for (const match of code.matchAll(FUNCTION)) {
    const open = match.index + match[0].length - 1;
    const close = matching(code, open);
    const end = blockClose(code, match.index + "function".length);
    if (close === -1 || !end || end.token !== "end" || end.at < close) continue;
    const before = code.slice(Math.max(0, match.index - 200), match.index).trimEnd();
    const assigned = new RegExp(`(${NAME}(?:\\s*\\.\\s*${NAME})*)\\s*=$`).exec(before)?.[1]?.replace(/\s+/g, "");
    found.push({
      start: match.index,
      name: match[1] ?? assigned ?? "",
      parameters: parameters(code.slice(open + 1, close)),
      from: close + 1,
      to: end.at,
      host: match[1] || assigned ? "" : hostCall(code, match.index),
    });
  }
  return found;
}

const bodyOf = (code, fn) => code.slice(fn.from, fn.to);
const word = (name) => `(?<![\\w.:])${name}(?!\\w)`;

/**
 * Finds the functions given to a signal or callback, written in place or passed by name.
 */
function handlersOf(code, functions, pattern) {
  const found = functions.filter((fn) => pattern.test(fn.host) || pattern.test(`${fn.name}:Connect`));
  const byName = new RegExp(`${pattern.source.replace(/\$$/, "")}\\s*\\(\\s*(${NAME})\\s*\\)`, "g");
  for (const [, name] of code.matchAll(byName)) found.push(...functions.filter((fn) => fn.name === name));
  return [...new Set(found)];
}

function receiptHandlers(code, functions) {
  const inPlace = functions.filter((fn) => /\.ProcessReceipt$/.test(fn.name) || /:\s*BindReceiptHandler$/.test(fn.host));
  const named = [...code.matchAll(new RegExp(`\\.ProcessReceipt\\s*=(?!=)\\s*(${NAME})\\s*(?:\\n|;|$)`, "g"))].map(([, name]) => name);
  return [...inPlace, ...functions.filter((fn) => named.includes(fn.name))];
}

function receiptFindings(code, functions) {
  const found = [];
  for (const fn of receiptHandlers(code, functions)) {
    const body = bodyOf(code, fn);
    const own = withoutClosures(body);
    const players = [...body.matchAll(new RegExp(`(${NAME})\\s*(?::[^=\\n]+)?=\\s*[^\\n]*GetPlayerByUserId`, "g"))].map(([, name]) => name);
    const lost = players
      .map((name) => new RegExp(`\\bif\\s+(?:not\\s+${name}|${name}\\s*==\\s*nil)\\s+then\\s+return\\s+[\\w.\\s]*?\\.\\s*(?:PurchaseGranted|Processed)\\b`).exec(body))
      .find(Boolean);
    if (lost) {
      found.push([fn.from + lost.index, "ProcessReceipt grants without the player: the receipt is closed although the player is gone. Return NotProcessedYet"]);
      continue;
    }

    const returns = [...own.matchAll(/\breturn\b([^\n;]*)/g)].map(([, value]) => value);
    if (returns.length > 0 && returns.every((value) => GRANTED.test(value)) && !REFUSED.test(body)) {
      found.push([fn.start, "ProcessReceipt never refuses: every path reports the purchase as granted. Return NotProcessedYet when the player left or the grant was not saved"]);
    } else if (returns.length === 0 && /\w\s*\(/.test(own) && !/(?<![.:\w])error\s*\(/.test(own)) {
      found.push([fn.start, "ProcessReceipt returns nothing: Roblox calls it again and the player can get the item twice. Return a decision on every path"]);
    }
  }
  return found;
}

function storeNames(code) {
  const pattern = new RegExp(`\\b(?:local|const)\\s+(${NAME})\\s*(?::[^=\\n]+)?=\\s*[^\\n]*[:.]\\s*GetDataStore\\s*\\(`, "g");
  return [...new Set([...code.matchAll(pattern)].map(([, name]) => name))];
}

/**
 * Tells whether an error at this position surely reaches the engine: the code runs at the top
 * level, in an event handler, or in a local function that nothing guards or passes on.
 */
function runsUnguarded(code, functions, at) {
  const around = functions.filter((fn) => fn.from <= at && at < fn.to);
  if (around.some((fn) => PROTECTED.test(fn.host))) return false;
  const inner = around.sort((a, b) => b.start - a.start)[0];
  if (!inner || RUNS_BARE.test(inner.host)) return true;
  if (!new RegExp(`\\b(?:local|const)\\s+$`).test(code.slice(Math.max(0, inner.start - 8), inner.start))) return false;

  const uses = [...code.matchAll(new RegExp(word(inner.name), "g"))].map((use) => use.index).filter((use) => use < inner.start || use > inner.from);
  return uses.length > 0 && uses.every((use) => {
    const after = code.slice(use + inner.name.length).trimStart();
    if (!after.startsWith("(")) return RUNS_BARE.test(hostCall(code, use));
    return !functions.some((fn) => fn.from <= use && use < fn.to && !RUNS_BARE.test(fn.host) && fn !== inner);
  });
}

/**
 * Finds a shutdown handler that returns while a save still runs: it only spawns the saves, or
 * its save function returns at once because PlayerRemoving is already saving that player.
 */
function shutdownFindings(code, functions) {
  const found = [];
  const leaving = handlersOf(code, functions, /\bPlayerRemoving\s*:\s*Connect$/);
  const closing = functions.filter((fn) => /\bBindToClose$/.test(fn.host) || new RegExp(`\\bBindToClose\\s*\\(\\s*${fn.name || "-"}\\s*\\)`).test(code));
  const saves = functions.filter((fn) => fn.name && fn.parameters[0] && /[:.]\s*(?:Set|Update)Async\b/.test(bodyOf(code, fn)));

  for (const close of closing) {
    const body = bodyOf(code, close);
    const calls = functions.filter((fn) => fn.name && new RegExp(`${word(fn.name)}\\s*[(,)]`).test(body));
    const save = calls[0];
    if (calls.length !== 1 || !saves.includes(save)) continue;

    if (!/\b(?:wait|Wait|yield|while|repeat)\b/.test(body)) {
      const spawned = new RegExp(`\\btask\\s*\\.\\s*(?:spawn|defer)\\s*\\(\\s*${save.name}\\s*,`).exec(body);
      if (spawned) found.push([close.from + spawned.index, `BindToClose ends before a save: it starts ${save.name}() and returns at once. Count the running saves and wait until none is left`]);
      continue;
    }

    const player = save.parameters[0];
    const saveBody = bodyOf(code, save);
    const guard = new RegExp(`\\bif\\b[^\\n]*?(?<!\\bnot\\s+)(?<![\\w.:])(${NAME})\\s*\\[\\s*${player}\\s*\\]\\s*(?:or\\b[^\\n]*)?then\\s+return\\b`).exec(saveBody);
    const leaves = leaving.filter((fn) => fn === save || new RegExp(`${word(save.name)}\\s*\\(`).test(bodyOf(code, fn)));
    const endsWithDelay = /\bwait\s*\(\s*[^)\s][^)]*\)\s*$/.test(body);
    if (!guard || leaves.length === 0 || endsWithDelay) continue;
    if (!new RegExp(`${word(guard[1])}\\s*\\[\\s*${player}\\s*\\]\\s*=\\s*true\\b`).test(saveBody.slice(guard.index))) continue;

    const shared = [save, ...leaves].flatMap((fn) => [...bodyOf(code, fn).matchAll(new RegExp(`(?<!\\b(?:local|const)\\s+)${word(`(${NAME})`)}\\s*(?:\\[[^\\]\\n]*\\]\\s*)?[-+]?=(?!=)`, "g"))].map(([, name]) => name));
    if (shared.some((name) => new RegExp(word(name)).test(body))) continue;
    found.push([save.from + guard.index, `BindToClose ends before a save: ${save.name}() returns at once while ${guard[1]}[${player}] is set, so shutdown does not wait for the save PlayerRemoving started. Count the running saves and wait until none is left`]);
  }
  return found;
}

/**
 * Tells whether the callback written in place for a player key returns data without using any of
 * its parameters, or only looks at their type. A lock kept elsewhere in the file can make that right.
 */
function ignoresStored(code, functions, open, args) {
  if (HAS_LOCK.test(code)) return false;
  const callback = functions.find((fn) => fn.start > open && fn.start < open + args.length);
  if (!callback || !PLAYER_KEY.test(code.slice(open, callback.start))) return false;
  const body = bodyOf(code, callback);
  const returns = [...withoutClosures(body).matchAll(/\breturn\b([^\n;]*)/g)].map(([, value]) => value.trim());
  const isData = returns.some((value) => value !== "" && !/^(?:nil|true|false|[\d.]+)\b/.test(value));
  return isData && !callback.parameters.some((name) => {
    const kindOnly = new RegExp(`\\btype(?:of)?\\s*\\(\\s*${name}\\s*\\)|${word(name)}\\s*[~=]=\\s*nil\\b`, "g");
    return new RegExp(word(name)).test(body.replace(kindOnly, ""));
  });
}

/**
 * Lists the requests to a data store, called directly or handed to pcall as `store.SetAsync, store`.
 */
function storeCalls(code, stores) {
  const store = `(?<![\\w.:])(${stores.join("|")})`;
  const method = "(GetAsync|SetAsync|UpdateAsync|RemoveAsync|IncrementAsync)";
  const direct = [...code.matchAll(new RegExp(`${store}\\s*:\\s*${method}\\s*\\(`, "g"))].map((call) => ({ call, open: call.index + call[0].length - 1, isPassed: false }));
  const passed = [...code.matchAll(new RegExp(`${store}\\.${method}\\s*,\\s*\\1\\s*,`, "g"))].map((call) => ({ call, open: code.lastIndexOf("(", call.index), isPassed: true }));
  return [...direct, ...passed].map(({ call, open, isPassed }) => ({ index: call.index, method: call[2], open, isPassed, args: code.slice(open, matching(code, open)) }));
}

function dataFindings(code, functions) {
  const stores = storeNames(code);
  if (stores.length === 0) return [];
  const found = [];
  const calls = storeCalls(code, stores);

  for (const { index, method, open, args, isPassed } of calls) {
    if (method === "SetAsync" && PLAYER_KEY.test(args) && !CONSTANT_VALUE.test(args)) found.push([index, OVERWRITES]);
    if (method === "UpdateAsync" && ignoresStored(code, functions, open, args)) found.push([index, IGNORES_STORED]);
    if (!isPassed && runsUnguarded(code, functions, index)) {
      found.push([index, `DataStore call without pcall: ${method}() can fail, and the error stops this function. Wrap it in pcall and retry`]);
    }
  }

  const isModule = new RegExp(`(?:^|\\n)return\\b[^\\n]*\\s*$`).test(code.trimEnd());
  if (!isModule && !/\bBindToClose\b/.test(code)) {
    const saving = handlersOf(code, functions, /\bPlayerRemoving\s*:\s*Connect$/).find((fn) =>
      calls.some((call) => call.index >= fn.from && call.index < fn.to && /^(?:Set|Update)Async$/.test(call.method)),
    );
    if (saving) found.push([saving.start, "PlayerRemoving save without BindToClose: a shutdown can end the server before the save finishes. Add game:BindToClose() and wait for every save"]);
  }
  return found;
}

function remoteFindings(code, functions) {
  const found = [];
  const handlers = [...handlersOf(code, functions, /\bOnServerEvent\s*:\s*Connect$/), ...functions.filter((fn) => /\.OnServerInvoke$/.test(fn.name))];
  for (const fn of new Set(handlers)) {
    const body = bodyOf(code, fn);
    for (const value of fn.parameters.slice(1)) {
      const uses = [
        new RegExp(`(?:[-+*]|\\/)=[^\\n=]*${word(value)}`),
        new RegExp(`\\[\\s*${value}\\s*\\]\\s*=(?!=)`),
      ];
      const first = uses.map((use) => use.exec(body)?.index ?? Infinity).reduce((a, b) => Math.min(a, b));
      if (first === Infinity) continue;
      const before = body.slice(0, first);
      const passedOn = new RegExp(`[(,{]\\s*${value}\\s*[,)}]|${word(value)}\\s*(?:==|~=)|(?:==|~=)\\s*${value}\\b|\\[\\s*${value}\\s*\\]|${word(value)}\\s*=(?!=)`);
      if (passedOn.test(before)) continue;
      found.push([fn.from + first, `Unchecked client value: ${value} comes from the client and is used as is. Look it up on the server, or check type and range first`]);
    }
  }
  return found;
}

function leakFindings(code, functions) {
  const found = [];
  const handlers = handlersOf(code, functions, PLAYER_SIGNAL);
  for (const fn of handlers) {
    for (const signal of bodyOf(code, fn).matchAll(RUN_SIGNAL)) {
      const at = fn.from + signal.index;
      const statement = code.slice(code.lastIndexOf("\n", at) + 1, at);
      const close = matching(code, at + signal[0].length - 1);
      if (/^\s*(?:[\w.:]+|game\s*:\s*GetService\s*\([^)]*\))\s*[.]\s*$/.test(statement) && !/^\s*[:.]/.test(code.slice(close + 1)) && hostCall(code, at) === fn.host) {
        found.push([at, "RunService connection per player: nothing can disconnect it, so it keeps running after the player left. Use one connection for all players, or disconnect it"]);
      }
    }
  }

  if (!/\bPlayerRemoving\b/.test(code)) {
    for (const fn of handlersOf(code, functions, /\bPlayerAdded\s*:\s*Connect$/)) {
      const player = fn.parameters[0];
      if (!player) continue;
      for (const entry of bodyOf(code, fn).matchAll(new RegExp(`(?<![\\w.:])(${NAME})\\s*\\[\\s*${player}\\s*\\]\\s*=(?!=)`, "g"))) {
        const table = entry[1];
        const isPlain = new RegExp(`\\b(?:local|const)\\s+${table}\\s*(?::[^=\\n]+)?=\\s*\\{\\s*\\}`).test(code);
        const isCleared = new RegExp(`${word(table)}\\s*\\[[^\\]]*\\]\\s*=\\s*nil\\b|\\(\\s*${table}\\b|\\breturn\\b[^\\n]*\\b${table}\\b`).test(code);
        if (isPlain && !isCleared) found.push([fn.from + entry.index, `Player table without cleanup: ${table} keeps every player who ever joined. Clear the entry in PlayerRemoving`]);
      }
    }
  }
  return found;
}

/**
 * Returns the findings of every whole-file rule on stripped code, in reading order.
 */
export function flowFindings(code) {
  if (!/\b(?:ProcessReceipt|BindReceiptHandler|GetDataStore|OnServerEvent|OnServerInvoke|PlayerAdded|CharacterAdded)\b/.test(code)) return [];
  const functions = functionsIn(code);
  const found = [receiptFindings, dataFindings, shutdownFindings, remoteFindings, leakFindings].flatMap((rule) => rule(code, functions));
  return found.sort(([a], [b]) => a - b).map(([at, text]) => `Line ${code.slice(0, at).split("\n").length}: ${text}.`);
}
