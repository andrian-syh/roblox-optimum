/**
 * Block structure of stripped Luau code: which keyword closes a block, and a body without its
 * nested functions.
 */

import { BLOCK_WORDS, EXPRESSION_IF_BEFORE } from "../core/catalog.mjs";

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
export function blockClose(code, from) {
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

/**
 * Returns a block body with every nested function removed.
 */
export function withoutClosures(body) {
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

/**
 * Returns the position of the bracket that closes the one at `open`, or -1 when none does.
 */
export function matching(code, open) {
  let depth = 0;
  for (let k = open; k < code.length; k++) {
    if ("([{".includes(code[k])) depth++;
    else if (")]}".includes(code[k]) && --depth === 0) return k;
  }
  return -1;
}
