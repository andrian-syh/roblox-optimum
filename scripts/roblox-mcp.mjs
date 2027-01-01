#!/usr/bin/env node
/**
 * Dual-Era MCP server (2026-07-28 and 2025-11-25) exposing deterministic Roblox validators,
 * reference resources, SEP-2640 skills-over-MCP, and the SEP-1865 UI inspector resource.
 */

import { createInterface } from "node:readline";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { CONTEXT_ERRORS, DEPRECATED, EXPLANATIONS, HAZARDS, keyFor } from "./lib/core/catalog.mjs";
import { loadOverlayOnce } from "./lib/core/overlay.mjs";
import { readLiveCurrencyResource } from "./lib/core/currency-sync.mjs";
import { loadPacks } from "./lib/core/pack-loader.mjs";
import { guardStdoutPipe, HOME_PAGE, PACKAGE_ROOT, ranAsScript, REFERENCE_BASE, VERSION } from "./lib/core/project.mjs";
import {
  GET_STANDARDS_UI_META,
  INSPECTOR_MIME_TYPE,
  INSPECTOR_RESOURCE_META,
  INSPECTOR_UI_URI,
  renderInspectorHtml,
} from "./lib/mcp/inspector-app.mjs";
import { notesText } from "./lib/core/report.mjs";
import { checkBuild, checkScreen } from "./lib/mcp/studio-checks.mjs";
import { getSkill, listSkillResources, listSkills, readSkillResource } from "./lib/mcp/skills-extension.mjs";
import { inspect, inspectStyle } from "./lib/validators/luau.mjs";
import { classify, decide } from "./lib/validators/open-cloud.mjs";
import { checkAssetSpec } from "./lib/validators/ugc-assets.mjs";
import { checkUiSpec } from "./lib/validators/ui-a11y.mjs";

export { EXPLANATIONS, keyFor, PACKAGE_ROOT };

export const MODERN_PROTOCOL = "2026-07-28";
export const PROTOCOL = "2025-11-25";
const ALSO_SPOKEN = ["2025-06-18", "2025-03-26", "2024-11-05"];
const SUPPORTED_VERSIONS = [MODERN_PROTOCOL, PROTOCOL, ...ALSO_SPOKEN];

const INSTRUCTIONS =
  "Roblox or Luau work: open the roblox-optimum skill that fits (eng-luau, eng-review, eng-debug, " +
  "studio-ops). Call get_standards once before writing Luau, check_luau after every edit, and " +
  "classify_open_cloud_call before an Open Cloud write. This holds whether or not the user names " +
  "this server, and for source read out of Studio. In Studio, call check_build after you build or move parts " +
  "(skill art-world), and check_screen after you build or change UI (skill ui-ux-systems). Findings are one " +
  "line each; explain_finding expands one into the rule behind it. When Roblox Studio MCP tools are connected, read the " +
  "Studio MCP guide (resource roblox-optimum://references/studio-mcp.md) before the first Studio " +
  "write, and read every write back. Read roblox-optimum://references/open-cloud.md before any " +
  "open_cloud_invoke call that is not a GET. Unsure an Open Cloud endpoint or scope exists: look " +
  "it up in Roblox docs before saying so or asking the user; ask only for a grant.";

/**
 * Extracts the invariant card block from root AGENTS.md.
 */
export function invariantCard(root = PACKAGE_ROOT) {
  try {
    const text = readFileSync(join(root, "AGENTS.md"), "utf8");
    return /```text\r?\n([\s\S]*?)```/.exec(text)?.[1]?.trim() ?? "";
  } catch {
    return "";
  }
}

/**
 * Returns the model script and the design rules that every new script follows.
 */
export function codeShape(root = PACKAGE_ROOT) {
  try {
    const text = readFileSync(join(root, "skills", "eng-luau", "SKILL.md"), "utf8").replace(/\r\n/g, "\n");
    return /\n## Shape of the code\n([\s\S]*?)\n## /.exec(text)?.[1]?.trim() ?? "";
  } catch {
    return "";
  }
}

const READ_ONLY_ANNOTATIONS = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
};

export const TOOLS = [
  {
    name: "check_luau",
    title: "Check Luau against the Roblox standards",
    description:
      "Check Roblox Luau source for purchase, data loss, remote, and leak bugs, deprecated APIs, and " +
      "out-of-order section headers, with style notes for new code. Pass the whole script. Use it " +
      "after writing or editing any Roblox script, before handing the code back. Returns one " +
      "finding per rule that matched, each naming its line and the replacement to use. Takes the " +
      "source as text, so it reaches a script read out of Studio that was never written to disk.",
    annotations: READ_ONLY_ANNOTATIONS,
    _meta: {
      "anthropic/alwaysLoad": true,
    },
    inputSchema: {
      type: "object",
      properties: {
        source: { type: "string", description: "The Luau source to check." },
        path: {
          type: "string",
          description:
            "Optional name to label the findings with, such as a file path or Studio DataModel path.",
        },
        runContext: {
          type: "string",
          enum: ["server", "client", "shared"],
          description: "Optional explicit execution side ('server', 'client', or 'shared').",
        },
      },
      required: ["source"],
    },
    outputSchema: {
      type: "object",
      properties: {
        clean: { type: "boolean" },
        count: { type: "integer" },
        findings: { type: "array", items: { type: "string" } },
        notes: { type: "array", items: { type: "string" }, description: "Advice on layout, documentation, and types. It never makes a script unclean." },
      },
      required: ["clean", "count", "findings"],
    },
  },
  {
    name: "explain_finding",
    title: "Explain a finding and how to fix it",
    description:
      "Given a finding from check_luau or an API name, returns why the rule exists, what to use instead, and the reference page path.",
    annotations: READ_ONLY_ANNOTATIONS,
    inputSchema: {
      type: "object",
      properties: {
        finding: {
          type: "string",
          description: "A finding line from check_luau, or an API name such as \"tick()\".",
        },
      },
      required: ["finding"],
    },
  },
  {
    name: "get_standards",
    title: "The standards this server checks against",
    description:
      "Return the Roblox Luau invariant card and active pack catalog. Accepts empty arguments and populates the inspector UI pane when supported.",
    annotations: READ_ONLY_ANNOTATIONS,
    _meta: GET_STANDARDS_UI_META,
    inputSchema: { type: "object", properties: {} },
    outputSchema: {
      type: "object",
      properties: {
        version: { type: "string" },
        card: { type: "string" },
        packs: { type: "array", items: { type: "object" } },
      },
      required: ["version", "card", "packs"],
    },
  },
  {
    name: "classify_open_cloud_call",
    title: "Classify an Open Cloud call before sending it",
    description:
      "Given the method and endpoint of a planned open_cloud_invoke call, returns its tier (R, W, X, or deny) and dev-universe status.",
    annotations: READ_ONLY_ANNOTATIONS,
    inputSchema: {
      type: "object",
      properties: {
        method: { type: "string", description: "HTTP method: GET, POST, PUT, PATCH, or DELETE." },
        endpoint: { type: "string", description: "Path under https://apis.roblox.com." },
        files: { type: "array", description: "Optional files array for uploads." },
        scopes: { type: "array", items: { type: "string" }, description: "Optional Open Cloud scopes." },
        project_dir: { type: "string", description: "Absolute path of the project folder, whose settings list the dev universes. Pass it in Codex." },
      },
      required: ["method", "endpoint"],
    },
    outputSchema: {
      type: "object",
      properties: {
        tier: { type: "string" },
        reason: { type: "string" },
        decision: { type: "string" },
      },
      required: ["tier", "reason", "decision"],
    },
  },
  {
    name: "check_asset_spec",
    title: "Validate 3D, avatar, and world asset specification",
    description:
      "Checks caller-measured 3D asset metadata against Roblox rules: triangle caps (4,000 per accessory, 20,000 per mesh, character body caps per part, a 10,000 advisory target for repeated world meshes), 1 unit = 1 stud scale, the 1024px PBR budget and 2048px Marketplace cap, one material and one UV set per mesh, at most 4 bone influences, watertight edges, OpenGL normal maps, AlphaMode, layered clothing cages, the 17 dynamic head FACS poses, CollisionFidelity, and rbxassetid URIs. It never reads geometry.",
    annotations: READ_ONLY_ANNOTATIONS,
    inputSchema: {
      type: "object",
      properties: {
        kind: { type: "string", enum: ["accessory", "clothing", "layered-clothing", "body-part", "prop", "environment"], description: "Asset kind; defaults to accessory." },
        bodyPart: { type: "string", enum: ["head", "torso", "arm", "leg"], description: "Body asset for kind body-part; torso is UpperTorso plus LowerTorso, an arm or leg includes its hand or foot." },
        triangles: { type: "integer", description: "Mesh triangle count (alias triangleCount)." },
        scaleUnit: { type: "string", description: "Import scale unit; expected 'stud'." },
        scale: { type: "number", description: "Applied export scale; expected 1." },
        textureSize: { type: "integer", description: "Largest texture width or height in pixels (alias pbrMaxSize)." },
        marketplace: { type: "boolean", description: "Whether the avatar item will be sold on the Marketplace." },
        materialCount: { type: "integer", description: "Material slots on the mesh; expected 1." },
        uvSetCount: { type: "integer", description: "UV maps on the mesh; expected 1." },
        bonesPerVertex: { type: "integer", description: "Highest bone influence count on any vertex; at most 4." },
        nonManifoldEdges: { type: "integer", description: "Edges where an odd number of faces meets after welding, as at a hole or an inner wall; expected 0. Leave it out for an outer cage." },
        uvOverflow: { type: "number", description: "How far the UVs leave the 0 to 1 space; expected 0." },
        floatingShells: { type: "integer", description: "Connected pieces that touch nothing else in the model; expected 0." },
        insideOutShells: { type: "integer", description: "Closed pieces with faces turned inward; expected 0." },
        flickeringFaces: { type: "integer", description: "Visible faces that share a plane with a face of another color; expected 0." },
        normalMapConvention: { type: "string", enum: ["opengl", "directx"], description: "Normal map green channel convention." },
        alphaMode: { type: "string", enum: ["Opaque", "Overlay", "Transparency", "TintMask"], description: "SurfaceAppearance.AlphaMode." },
        innerCage: { type: "boolean", description: "Whether layered clothing includes an inner cage (alias hasInnerCage)." },
        outerCage: { type: "boolean", description: "Whether layered clothing includes an outer cage (alias hasOuterCage)." },
        collisionFidelity: { type: "string", description: "CollisionFidelity enum name: Default, Hull, Box, PreciseConvexDecomposition, or Tunable." },
        dynamic: { type: "boolean", description: "Whether the part moves." },
        facsPoses: { type: "array", items: { type: "string" }, description: "FACS pose names authored on a dynamic head." },
        assetIds: { type: "array", items: { type: "string" }, description: "Referenced rbxassetid://<id> URIs." },
      },
    },
    outputSchema: {
      type: "object",
      properties: {
        clean: { type: "boolean" },
        count: { type: "integer" },
        findings: { type: "array", items: { type: "object" } },
      },
      required: ["clean", "count", "findings"],
    },
  },
  {
    name: "check_build",
    title: "Check a build of parts in the open Studio",
    description:
      "Looks in the open Roblox Studio for the faults in a build of parts that a screenshot hides: parts that hang in the air with the size of the gap, faces that flicker because two parts share one plane, parts that are not anchored, parts in one place twice, and parts left below the map. Call it after you build or move parts with execute_luau, fix what it names, and call it again. It only reads the place.",
    annotations: READ_ONLY_ANNOTATIONS,
    inputSchema: {
      type: "object",
      properties: {
        container: { type: "string", description: "Path of the Model or Folder under Workspace, such as House or Map.Shops; defaults to all of Workspace." },
        studio_id: { type: "string", description: "Id from list_roblox_studios. Needed only when several places are open." },
      },
    },
  },
  {
    name: "check_screen",
    title: "Check the UI screens in the open Studio",
    description:
      "Measures the ScreenGuis in the open Roblox Studio on phones, a tablet, and a TV, closed screens too, and names the faults with their size: pieces cut off or out of reach, text that does not fit or has too little contrast, buttons that overlap or are too small for a thumb, texts on top of each other, pieces under Roblox's top bar, images that did not load, and leftover default text. Call it after you build or change UI, fix what it names, and call it again. It reads StarterGui, or the player's own screens while a playtest runs, which is the only way to reach UI that scripts build. Studio shows each device for a moment and returns to the view it had. Nothing in the place changes.",
    annotations: READ_ONLY_ANNOTATIONS,
    inputSchema: {
      type: "object",
      properties: {
        screen: { type: "string", description: "Name of one ScreenGui, such as Shop; defaults to all of them." },
        devices: { type: "boolean", description: "False measures only the view that Studio shows now; defaults to true." },
        studio_id: { type: "string", description: "Id from list_roblox_studios. Needed only when several places are open." },
      },
    },
  },
  {
    name: "check_ui_spec",
    title: "Validate 2D UI and accessibility specification",
    description:
      "Checks caller-measured Roblox UI values: mobile touch targets (44 px floor, 24 px WCAG 2.2 hard floor with its spacing exception), WCAG and XAG contrast (4.5:1 text, 3:1 large or inactive text), TextScaled bounds, text size against XAG 101, AutoLocalize, gamepad focus, ScreenInsets, BillboardGui MaxDistance, Reduce Motion, and UI image size. Heuristic rules report as Advisory.",
    annotations: READ_ONLY_ANNOTATIONS,
    inputSchema: {
      type: "object",
      properties: {
        platform: { type: "string", enum: ["all", "mobile", "console", "pc"], description: "Target platform; defaults to all." },
        textScaled: { type: "boolean" },
        hasTextSizeConstraint: { type: "boolean" },
        maxTextSize: { type: "number" },
        textSize: { type: "number", description: "TextSize in px." },
        width: { type: "number", description: "Hit area width in px (alias hitTargetWidth)." },
        height: { type: "number", description: "Hit area height in px (alias hitTargetHeight)." },
        targetGap: { type: "number", description: "Smallest gap in px to the nearest other touch target." },
        interactive: { type: "boolean", description: "False for decoration; skips touch and inset checks." },
        foreground: { type: "string", description: "Foreground hex color (#RRGGBB or #RGB)." },
        background: { type: "string", description: "Background hex color (#RRGGBB or #RGB)." },
        contrastRatio: { type: "number", description: "Measured ratio from 1 to 21; colors are used when absent." },
        largeText: { type: "boolean" },
        inactive: { type: "boolean", description: "Disabled text, held to 3:1 per XAG 102." },
        autoLocalize: { type: "boolean" },
        localizationExempt: { type: "boolean" },
        selectable: { type: "boolean" },
        hasFocusOrder: { type: "boolean" },
        ignoreGuiInset: { type: "boolean" },
        fullscreenBackdrop: { type: "boolean" },
        screenInsets: { type: "string", enum: ["CoreUISafeInsets", "DeviceSafeInsets", "TopbarSafeInsets", "None"] },
        worldUi: { type: "string", enum: ["billboard", "surface"], description: "World-space container type." },
        maxDistance: { type: "number", description: "BillboardGui.MaxDistance in studs; 0 means unlimited." },
        animates: { type: "boolean" },
        respectsReducedMotion: { type: "boolean" },
        imageSize: { type: "number", description: "Largest UI image dimension in px." },
      },
    },
    outputSchema: {
      type: "object",
      properties: {
        clean: { type: "boolean" },
        count: { type: "integer" },
        findings: { type: "array", items: { type: "object" } },
      },
      required: ["clean", "count", "findings"],
    },
  },
];

const RESOURCE_PREFIX = "roblox-optimum://references/";
const LIVE_CURRENCY_URI = `${RESOURCE_PREFIX}live-currency.md`;

function referenceRoots(root = PACKAGE_ROOT) {
  const roots = [
    join(root, "packs", "engineering", "skills", "eng-luau", "references"),
    join(root, "packs", "core", "skills", "studio-ops", "references"),
    join(root, "skills", "eng-luau", "references"),
    join(root, "skills", "studio-ops", "references"),
  ];
  return roots.filter((dir) => existsSync(dir));
}

function collectRefs(dir, prefix, seen, out) {
  for (const name of readdirSync(dir).sort()) {
    const full = join(dir, name);
    const rel = prefix ? `${prefix}/${name}` : name;
    if (statSync(full).isDirectory()) collectRefs(full, rel, seen, out);
    else if (name.endsWith(".md") && !seen.has(rel)) {
      seen.add(rel);
      out.push({
        uri: `${RESOURCE_PREFIX}${rel}`,
        name: rel,
        title: `Roblox Optimum reference: ${rel}`,
        mimeType: "text/markdown",
      });
    }
  }
}

function listResources(root = PACKAGE_ROOT) {
  const out = [
    {
      uri: INSPECTOR_UI_URI,
      name: "inspector.html",
      title: "Roblox Optimum Inspector",
      mimeType: INSPECTOR_MIME_TYPE,
      _meta: INSPECTOR_RESOURCE_META,
    },
  ];
  const seen = new Set();
  for (const dir of referenceRoots(root)) collectRefs(dir, "", seen, out);

  out.push({
    uri: LIVE_CURRENCY_URI,
    name: "live-currency.md",
    title: "Roblox Optimum reference: live-currency.md",
    mimeType: "text/markdown",
  });

  out.push(...listSkillResources(root));
  return out;
}

function readResource(uri, root = PACKAGE_ROOT) {
  if (uri === INSPECTOR_UI_URI) {
    return {
      uri,
      mimeType: INSPECTOR_MIME_TYPE,
      text: renderInspectorHtml(VERSION),
      _meta: INSPECTOR_RESOURCE_META,
    };
  }
  if (uri === LIVE_CURRENCY_URI) {
    return { uri, mimeType: "text/markdown", text: readLiveCurrencyResource() };
  }
  if (typeof uri === "string" && uri.startsWith("skill://roblox-optimum/")) {
    return readSkillResource(root, uri);
  }
  if (typeof uri !== "string" || !uri.startsWith(RESOURCE_PREFIX)) return null;
  const rel = uri.slice(RESOURCE_PREFIX.length);
  if (!rel || rel.includes("..") || rel.startsWith("/") || rel.startsWith("\\")) return null;

  for (const base of referenceRoots(root)) {
    const full = resolve(base, rel);
    if (full.startsWith(base) && existsSync(full) && !statSync(full).isDirectory()) {
      return { uri, mimeType: "text/markdown", text: readFileSync(full, "utf8") };
    }
  }
  return null;
}

/**
 * Returns any rule names in catalog validators that lack an entry in EXPLANATIONS.
 */
export function uncovered() {
  const sides = CONTEXT_ERRORS.flatMap(({ members }) => members.map(([, name]) => name));
  const missing = [...DEPRECATED, ...HAZARDS]
    .map(([, name]) => name)
    .concat(sides)
    .filter((name) => keyFor(name) === null);

  const loop = inspect("while true do\nend")[0];
  if (keyFor(loop) !== "while true do") missing.push("while true do");
  const yieldUpdate = inspect("store:UpdateAsync(k, function(v)\n\ttask.wait()\n\treturn v\nend)")[0];
  if (keyFor(yieldUpdate) !== "DataStore:UpdateAsync() callback") missing.push("DataStore:UpdateAsync() callback");
  return missing;
}

function text(body) {
  return { content: [{ type: "text", text: body }], isError: false };
}

function fail(body) {
  return { content: [{ type: "text", text: body }], isError: true };
}

/**
 * The project whose `.roblox-optimum.json` lists dev universes. Claude Code passes it to stdio
 * servers as `CLAUDE_PROJECT_DIR`. Codex starts the server in the plugin folder and names no
 * project, so there the caller passes it.
 */
function projectRoot(given) {
  return [given, process.env.CLAUDE_PROJECT_DIR].find((dir) => typeof dir === "string" && dir.trim() !== "") ?? process.cwd();
}

/**
 * Executes one MCP tool call and returns `{ content, structuredContent?, isError }`, or a
 * promise of it from a tool that has to ask Studio.
 */
export function runTool(name, args) {
  const given = args ?? {};

  if (name === "check_luau") {
    if (typeof given.source !== "string") {
      return fail("check_luau needs a `source` string holding the Luau to check.");
    }

    const named = typeof given.path === "string" ? given.path : "";
    const runContext = typeof given.runContext === "string" ? given.runContext : "";
    const label = named !== "" ? named : "the source";
    const problems = inspect(given.source, named, runContext);
    const notes = inspectStyle(given.source);
    const structuredContent = { clean: problems.length === 0, count: problems.length, findings: problems, notes };
    const style = notes.length === 0 ? "" : `\n\n${notesText({ path: label, notes }, { wholeScript: true })}`;

    if (problems.length === 0) {
      return { ...text(`No findings in ${label}.${style}`), structuredContent };
    }

    return {
      ...text(
        `Roblox standards check failed for ${label}:\n` +
          problems.map((p) => `  - ${p}`).join("\n") +
          `${style}\n\nCall explain_finding on any line above for the rule behind it.`,
      ),
      structuredContent,
    };
  }

  if (name === "explain_finding") {
    if (typeof given.finding !== "string") {
      return fail("explain_finding needs a `finding` string.");
    }

    const key = keyFor(given.finding);
    if (key === null) {
      return fail(`No rule matches that. Known findings: ${Object.keys(EXPLANATIONS).join(", ")}.`);
    }

    const { why, instead, read } = EXPLANATIONS[key];
    return text(
      `${key}\n\nWhy: ${why}\n\nUse instead: ${instead}\n\n` +
        `Full pattern: ${read}, in references/, or at ${REFERENCE_BASE}/${read}`,
    );
  }

  if (name === "classify_open_cloud_call") {
    if (typeof given.method !== "string" || typeof given.endpoint !== "string") {
      return fail("classify_open_cloud_call needs `method` and `endpoint` strings.");
    }

    const { tier, reason } = classify(given.method, given.endpoint, given);
    const verdict = decide(given, projectRoot(given.project_dir));
    const structuredContent = { tier, reason, decision: verdict?.decision ?? "allow" };
    return {
      ...text(verdict?.reason ?? `${given.method.toUpperCase()} ${given.endpoint} ${reason}: tier R, send it.`),
      structuredContent,
    };
  }

  if (name === "get_standards") {
    const card = invariantCard();
    if (card === "") {
      return fail(`The rules file did not ship with this server. Read them at ${HOME_PAGE}.`);
    }
    const { packs } = loadPacks(PACKAGE_ROOT);
    const structuredContent = {
      version: VERSION,
      card,
      packs: packs.map((p) => ({ name: p.name, skills: p.skills.map((s) => s.name) })),
    };

    return {
      ...text(
        `${card}\n\n${codeShape()}\n\nThese are the rules check_luau judges against. It catches only the ones a ` +
          `pattern can settle, so the rest are yours to hold.`,
      ),
      structuredContent,
    };
  }

  if (name === "check_asset_spec") {
    const result = checkAssetSpec(given);
    const summary = result.clean
      ? "Asset specification passed all 3D/UGC checks."
      : `Asset specification has ${result.count} finding(s):\n` +
        result.findings.map((f) => `  - [${f.severity}] ${f.field}: ${f.message} Fix: ${f.fix}`).join("\n");
    return { ...text(summary), structuredContent: result };
  }

  if (name === "check_build" || name === "check_screen") {
    const named = (value) => (typeof value === "string" && value.trim() !== "" ? value.trim() : undefined);
    const studioId = named(given.studio_id);
    const result =
      name === "check_build"
        ? checkBuild({ container: named(given.container), studioId })
        : checkScreen({ screen: named(given.screen), devices: given.devices !== false, studioId });
    return result.then(text, (problem) => fail(`Nothing was checked: ${problem.message}.`));
  }

  if (name === "check_ui_spec") {
    const result = checkUiSpec(given);
    const summary = result.clean
      ? "UI specification passed all accessibility and layout checks."
      : `UI specification has ${result.count} finding(s):\n` +
        result.findings.map((f) => `  - [${f.severity}] ${f.field}: ${f.message} Fix: ${f.fix}`).join("\n");
    return { ...text(summary), structuredContent: result };
  }

  return null;
}

function reply(id, result) {
  return {
    jsonrpc: "2.0",
    id,
    result: {
      resultType: "complete",
      _meta: { "io.modelcontextprotocol/serverInfo": { name: "roblox-optimum", version: VERSION } },
      ...result,
    },
  };
}

function error(id, code, message, data) {
  return {
    jsonrpc: "2.0",
    id: id ?? null,
    error: data === undefined ? { code, message } : { code, message, data },
  };
}

/**
 * Handles one JSON-RPC message across 2026-07-28, 2025-11-25, SEP-2640, and SEP-1865.
 */
export function handle(message) {
  if (message === null || typeof message !== "object" || Array.isArray(message)) {
    return error(null, -32600, "Invalid Request");
  }

  const { id, method, params } = message;
  if (id === undefined) return null;

  const idValid = id === null || typeof id === "string" || typeof id === "number";
  if (message.jsonrpc !== "2.0" || !idValid || typeof method !== "string") {
    return error(idValid ? id : null, -32600, "Invalid Request");
  }
  if (id === null) return null;

  const metaVersion = params?._meta?.["io.modelcontextprotocol/protocolVersion"];
  if (metaVersion !== undefined && !SUPPORTED_VERSIONS.includes(metaVersion)) {
    return error(id, -32022, "Unsupported protocol version", {
      supported: [MODERN_PROTOCOL, PROTOCOL],
      requested: metaVersion,
    });
  }

  const capabilities = {
    tools: {},
    resources: {},
    experimental: {
      "io.modelcontextprotocol/skills": { list: true, get: true },
    },
  };

  if (method === "server/discover") {
    return reply(id, {
      supportedVersions: [MODERN_PROTOCOL, PROTOCOL],
      capabilities,
      instructions: INSTRUCTIONS,
      ttlMs: 3600000,
      cacheScope: "public",
    });
  }

  if (method === "initialize") {
    const asked = params?.protocolVersion;
    const speaks = SUPPORTED_VERSIONS.includes(asked);

    return reply(id, {
      protocolVersion: speaks ? asked : PROTOCOL,
      capabilities,
      serverInfo: { name: "roblox-optimum", title: "Roblox Optimum standards", version: VERSION },
      instructions: INSTRUCTIONS,
    });
  }

  if (method === "tools/list") {
    return reply(id, { tools: TOOLS, ttlMs: 3600000, cacheScope: "public" });
  }

  if (method === "tools/call") {
    const result = runTool(params?.name, params?.arguments);
    if (result instanceof Promise) return result.then((late) => reply(id, late));
    return result === null
      ? error(id, -32602, `Unknown tool: ${params?.name}`)
      : reply(id, result);
  }

  if (method === "resources/list") {
    return reply(id, { resources: listResources(), ttlMs: 3600000, cacheScope: "public" });
  }

  if (method === "resources/read") {
    const found = readResource(params?.uri);
    return found === null
      ? error(id, -32602, `Unknown resource URI: ${params?.uri}`)
      : reply(id, { contents: [found], ttlMs: 3600000, cacheScope: "public" });
  }

  if (method === "skills/list") {
    return reply(id, listSkills(PACKAGE_ROOT, params));
  }

  if (method === "skills/get") {
    const found = getSkill(PACKAGE_ROOT, params);
    return found === null
      ? error(id, -32602, `Unknown skill: ${params?.uri ?? params?.name}`)
      : reply(id, found);
  }

  if (method === "ping") return reply(id, {});

  return error(id, -32601, `Unknown method: ${method}`);
}

/**
 * Processes a single message or a JSON-RPC batch array, filtering out notifications.
 */
export function answer(message) {
  if (!Array.isArray(message)) return handle(message);
  if (message.length === 0) return error(null, -32600, "Invalid Request");

  const given = (answers) => (answers.length === 0 ? null : answers);
  const answers = message.map((one) => handle(one)).filter((one) => one !== null);
  return answers.some((one) => one instanceof Promise) ? Promise.all(answers).then(given) : given(answers);
}

function send(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

function serve() {
  guardStdoutPipe();
  const lines = createInterface({ input: process.stdin });

  lines.on("line", (line) => {
    if (line.trim() === "") return;

    let message;
    try {
      message = JSON.parse(line);
    } catch {
      send(error(null, -32700, "Parse error"));
      return;
    }

    let written;
    try {
      written = answer(message);
    } catch (e) {
      written = error(message?.id, -32603, `Internal error: ${e.message}`);
    }

    if (written instanceof Promise) written.then(send);
    else if (written !== null) send(written);
  });
}

if (ranAsScript(import.meta.url)) {
  loadOverlayOnce();
  if (process.argv[2] === undefined) serve();
  else {
    process.stderr.write(
      `roblox-mcp: unknown option ${process.argv[2]}\n\n` +
        `Usage: roblox-mcp.mjs\nIt takes no options and speaks MCP over stdio.\n`,
    );
    process.exit(2);
  }
}
