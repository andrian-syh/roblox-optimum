/**
 * Verifies that currency sync never replaces a good cache with an empty or oversized
 * response, survives clock skew, and reads the offline switch the same way everywhere.
 */

import assert from "node:assert/strict";
import { mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { overlayPath, readOverlay } from "../scripts/lib/core/overlay.mjs";
import { attemptedRecently, offlineRequested, syncCurrency } from "../scripts/lib/core/currency-sync.mjs";

const realFetch = globalThis.fetch;

const withFetch = async (responder, run, offline = "0") => {
  const setting = process.env.ROBLOX_OPTIMUM_OFFLINE;
  process.env.ROBLOX_OPTIMUM_OFFLINE = offline;
  globalThis.fetch = async (url, init) => responder(String(url), init);
  try {
    await run();
  } finally {
    globalThis.fetch = realFetch;
    if (setting === undefined) delete process.env.ROBLOX_OPTIMUM_OFFLINE;
    else process.env.ROBLOX_OPTIMUM_OFFLINE = setting;
  }
};

const tempDir = () => mkdtempSync(join(tmpdir(), "ro-currency-"));

test("an API dump with no classes keeps the cached overlay", async () => {
  const dir = tempDir();
  try {
    const cached = { engineVersion: "0.750.0", luauVersion: "0.749", syncedAt: "2026-12-10", deprecated: [] };
    writeFileSync(overlayPath(dir), JSON.stringify(cached));
    await withFetch(
      (url) => new Response(url.endsWith(".json") && !url.includes("api.github") ? "{}" : "version-0.751.0.1"),
      async () => {
        const result = await syncCurrency(dir, { timeoutMs: 1000 });
        assert.equal(result.fallback, true);
        assert.match(result.error, /no classes/);
      },
    );
    assert.equal(readOverlay(dir).engineVersion, "0.750.0");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a response without a length header is cut off once it passes the size cap", async () => {
  const dir = tempDir();
  let pulled = 0;
  const chunk = new Uint8Array(4 * 1024 * 1024);
  try {
    await withFetch(
      () =>
        new Response(
          new ReadableStream({
            pull(controller) {
              pulled++;
              controller.enqueue(chunk);
            },
          }),
        ),
      async () => {
        const result = await syncCurrency(dir, { timeoutMs: 5000 });
        assert.equal(result.fallback, true);
        assert.match(result.error, /larger than/);
      },
    );
    assert.ok(pulled < 64, `pulled ${pulled} chunks before stopping`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("offline mode stops a requested sync before any request and keeps the cached overlay", async () => {
  const dir = tempDir();
  const requested = [];
  try {
    const cached = { engineVersion: "0.750.0", luauVersion: "0.749", syncedAt: "2026-12-10", deprecated: [] };
    writeFileSync(overlayPath(dir), JSON.stringify(cached));
    await withFetch(
      (url) => {
        requested.push(url);
        return new Response("{}");
      },
      async () => {
        const result = await syncCurrency(dir);
        assert.equal(result.fallback, true);
        assert.equal(result.engineVersion, "0.750.0");
        assert.match(result.error, /offline mode/);
        await assert.rejects(syncCurrency(dir, { strict: true }), /offline mode/);
      },
      "1",
    );
    assert.deepEqual(requested, []);
    assert.deepEqual(readOverlay(dir), cached);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a request that never answers times out and falls back", async () => {
  const dir = tempDir();
  const keepAlive = setTimeout(() => {}, 5000);
  try {
    await withFetch(
      (_url, { signal }) => new Promise((_resolve, reject) => signal.addEventListener("abort", () => reject(signal.reason))),
      async () => {
        const result = await syncCurrency(dir, { timeoutMs: 10 });
        assert.equal(result.fallback, true);
        assert.equal(result.engineVersion, "builtin");
        assert.match(result.error, /timeout/i);
      },
    );
  } finally {
    clearTimeout(keepAlive);
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a retry marker dated in the future does not block syncing forever", () => {
  const dir = tempDir();
  try {
    const marker = join(dir, "last-sync-attempt");
    writeFileSync(marker, "");
    const future = new Date(Date.now() + 365 * 24 * 3600 * 1000);
    utimesSync(marker, future, future);
    assert.equal(attemptedRecently(dir), false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the offline switch treats 0, false, off, and no as online", () => {
  for (const value of ["", "0", "false", "off", "no", " FALSE "]) {
    assert.equal(offlineRequested(null, { ROBLOX_OPTIMUM_OFFLINE: value }), false, JSON.stringify(value));
  }
  for (const value of ["1", "true", "yes"]) assert.equal(offlineRequested(null, { ROBLOX_OPTIMUM_OFFLINE: value }), true, value);
  assert.equal(offlineRequested(null, { CLAUDE_PLUGIN_OPTION_OFFLINEMODE: "true" }), true);
  assert.equal(offlineRequested(null, { CLAUDE_PLUGIN_OPTION_OFFLINEMODE: "false" }), false);
});
