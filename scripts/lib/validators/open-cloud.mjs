/**
 * Classifies Open Cloud API calls into R (read), W (reversible write), X (irreversible or
 * outward), and deny (break-glass) tiers, including Analytics, Experience Events, and Creator Store.
 */

import { readProjectConfig } from "../core/project.mjs";

const BREAK_GLASS = [
  [/memory-?stores?(?::flush|\/flush)$/i, "flushes every memory store in the universe"],
  [/\/secrets\b/i, "changes a universe secret"],
  [/\/assets\/.*\/permissions|asset-permissions/i, "changes who may use an asset"],
  [/^\/cloud\/v2\/groups\/\d+\/(?:memberships|join-requests)/i, "changes group membership or roles"],
  [/^\/service-efficiency-api\/v1\/(?:payments|payment_profiles|accounts|configurations)\//i, "changes or pays for billed Roblox services"],
  [/^\/core-content\/v1\/transaction\//i, "charges or refunds a publishing deposit"],
  [/^\/ownership-transfer\//i, "settles who owns a game"],
  [/^\/ads-management\/v\d+\/campaigns/i, "creates or changes an ad campaign, which spends Robux"],
  [/^\/v\d+\/sponsored-(?:campaigns|games)\/create$/i, "creates a sponsored ad, which spends Robux"],
];

const IRREVERSIBLE = [
  [/:publishMessage$|messaging-service\/v1\/.*\/topics\//i, "publishes to every live server"],
  [/user-restrictions/i, "bans or unbans a player"],
  [/\/queues\/[^/]+\/items:discard$/i, "discards memory store queue items, which cannot be restored"],
  [/luau-execution-session-tasks/i, "runs Luau on a server"],
  [/^\/game-runtime\/v1\//i, "starts, stops, or runs Luau on a Team Test or Team Create server"],
  [/\/places\/\d+\/versions/i, "publishes a place version"],
  [/^\/game-passes\/.*:revokeOwnership$/i, "takes a game pass away from a player"],
  [/developer-products|game-passes/i, "changes a product or its price"],
  [/^\/legacy-badges\/v1\/universes\/\d+\/badges$/i, "creates a badge, which can charge Robux"],
  [/\/notifications\b|user-notifications/i, "sends a notification to a player"],
  [/:restartServers\b/i, "restarts live servers"],
  [/^\/assets\/v1\/(?:assets(?::multipartUpload)?|operations\/[^/]+:multipartUpload\w+)$/i, "creates a permanent asset; Open Cloud cannot delete it"],
  [/^\/creator-asset-tooling-api\/v1\/deep-copy$|:generateSpeechAsset$|^\/material-generation\/v2\/upload-material-async$/i, "creates a permanent asset; Open Cloud cannot delete it"],
  [/^\/server-management\/v1\/universes\/\d+\/restarts$/i, "restarts live servers"],
  [/^\/matchmaking-api\/v1\/game-instances\/(?:shutdown|launch-update)$/i, "shuts down or updates live servers"],
  [/\/repositories\/(?!JourneysConfig\/)[^/]+\/publish$/i, "publishes config to live servers"],
  [/experiments\/[^/]+:(?:start|complete|schedule)$/i, "changes a live experiment"],
  [/^\/cloud\/v2\/universes\/\d+\/experience-events\/[^/]+:publish$/i, "publishes a scheduled Experience Event to players"],
  [/^\/cloud\/v2\/creator-store-products\b/i, "modifies a Creator Store product listing or price"],
  [/^\/cloud\/v2\/universes\/\d+(?:\/places\/\d+)?$/i, "changes the settings of a live game or place"],
  [/^\/universes\/v1\/(?:universes\/create|user\/universes\/\d+\/places)$/i, "creates a game or place"],
  [/^\/legacy-develop\/v1\/universes\/\d+\/(?:de)?activate$/i, "opens or closes the game to players"],
  [/^\/legacy-develop\/v1\/universes\/\d+\/teamcreate/i, "changes Team Create for every collaborator"],
  [/^\/experience-guidelines-service\/.*\/creator-controls-/i, "changes which players can join"],
  [/^\/legacy-game-internationalization\/v1\/(?:name-description|source-language|supported-languages|game-icon)\/games\//i, "changes what the game page shows players"],
  [/^\/legacy-localization-tables\/v1\/autolocalization\/games\/\d+\/autolocalizationtable$/i, "returns the localization table, or creates it when missing"],
  [/^\/thumbnail-personalization-api\/.*\/personalization\/(?:create|update)$/i, "replaces the thumbnails players see on Home"],
  [/^\/virtual-events\/v3\//i, "creates or changes an event players can see"],
  [/^\/game-update-notifications\/v1\/publish\//i, "sends a game update to players"],
  [/^\/webhook-configuration\//i, "sends game events to an outside URL"],
  [/\/custom-dashboards\/[^/]+\/delete$/i, "deletes an analytics dashboard"],
];

const GET_WRITES = [[/\/queues\/[^/]+\/items:read$/i, "dequeues memory store items, hiding them from other readers"]];

const NOTES = [
  [/^\/analytics-alert-control-plane\/|data-stores:snapshot$|data-stores\/[^/]+:undelete$/i, "it needs a scope Studio never grants to MCP clients; use the Creator Dashboard or an API key"],
  [/data-stores|memory-stores?/i, "Studio routes data stores through execute_luau, so this call is likely refused"],
];

const HIGH_SCOPES = /^(?:legacy-universe\.badge:manage-and-spend-robux|universe:write|universe-places:write|universe:publish|developer-product:|game-pass:|ad\.|universe\.subscription-product|universe\.user-restriction:|universe\.secret:|universe\.place\.luau-execution-session:|creator-store-product:write)/i;
const WRITE_SCOPES = /:(?:write|publish|flush|delete|dequeue|discard|add|create|update)$/i;

const REVERSIBLE = [
  [/\/data-stores\/.*\/entries|standard-datastores\/datastore\/entries/i, "writes a data store entry; record its version first"],
  [/ordered-data-stores\/.*\/entries/i, "writes an ordered data store entry"],
  [/^\/assets\/v1\/assets\/\d+(?:[/:]|$)/i, "uploads or updates an asset"],
  [/\/instances\//i, "edits a place's scripts with no documented undo; GET the instance first as the backup"],
  [/\/configs?\b/i, "edits experience config"],
  [/thumbnails/i, "changes a thumbnail"],
  [/memory-stores?\/(?:sorted-maps|queues|hash-maps)\//i, "writes a memory store item"],
  [/^\/cloud\/v2\/universes\/\d+\/experience-events(?:\/[^/]+)?$/i, "creates or updates a draft Experience Event"],
  [/^\/creator-configs-public-api\/v1\/experimentation\/universes\/\d+\/experiments$/i, "creates a draft experiment"],
  [/\/data-stores:snapshot$/i, "takes the one data store snapshot of the UTC day"],
  [/^\/legacy-localization-tables\/v1\/localization-table\/tables\/[^/]+$/i, "edits a localization table; save its entries first"],
  [/^\/log-attribute-http-service\/v1\/universe-regexes(?:\/|$)/i, "edits an error grouping rule"],
  [/^\/analytics-custom-dashboards\/v1\/universes\/\d+\/custom-dashboards(?:$|\/)/i, "edits an analytics dashboard"],
  [/^\/analytics-alert-control-plane\/.*\/alerts(?:\/[^/]+)?$/i, "edits an analytics alert"],
  [/^\/legacy-badges\/v1\/badges\/\d+$/i, "edits a badge"],
  [/^\/place-version-history-api\/v1\/\d+\/version\/\d+\/notes$/i, "edits the notes of a place version"],
  [/^\/universe-analytics-insights\/.*\/insights\/snooze$/i, "snoozes an insight"],
];

const READ_QUERIES = [
  /^\/universe-session-metadata-service\/v1\/universes\/\d+\/play-sessions\/query$/i,
  /^\/universe-analytics-insights\/v2\/universes\/\d+\/insights\/metrics-summary$/i,
  /^\/analytics-custom-dashboards\/v1\/universes\/\d+\/custom-dashboard-documents\/validate$/i,
  /^\/ads-management\/v1\/(?:audience-estimates|performance-estimates|campaign-recommendations|campaigns:validate)$/i,
  /^\/creator-asset-tooling-api\/v1\/(?:dependencies|status)$/i,
  /^\/packages-api\/v1\/(?:canPublish|packages\/assets\/versions\/(?:metadata|notes)\/get)$/i,
  /^\/legacy-localization-tables\/v1\/localization-table\/tables\/[^/]+\/entries\/translation-history$/i,
  /^\/legacy-game-internationalization\/v1\/name-description\/games\/translation-history$/i,
];

const READS =
  /(?::query|:batchGet\w*|:search\w*|:calculateMde)$|^\/analytics-query-api\/v1\/universes\/\d+\/(?:metrics|dimension-values)$|^\/analytics-benchmark\/v1\/universes\/\d+\/benchmarks$|^\/cloud\/v2\/universes\/\d+\/analytics/i;

function normalize(endpoint) {
  const raw = String(endpoint ?? "");
  if (!raw.startsWith("/") || raw.startsWith("//")) return undefined;
  try {
    const url = new URL(raw, "https://apis.roblox.com");
    if (url.host !== "apis.roblox.com") return undefined;
    return decodeURIComponent(url.pathname).replace(/\/+$/, "") || "/";
  } catch {
    return undefined;
  }
}

function tierOf(verb, path, uploads) {
  const match = (rules) => rules.find(([pattern]) => pattern.test(path));

  if (verb === "GET" && !uploads) {
    const write = match(GET_WRITES);
    return write ? { tier: "W", reason: write[1] } : { tier: "R", reason: "reads" };
  }
  if (verb === "POST" && !uploads && (READS.test(path) || READ_QUERIES.some((query) => query.test(path)))) return { tier: "R", reason: "reads" };

  const glass = match(BREAK_GLASS);
  if (glass) return { tier: "deny", reason: glass[1] };
  if (verb === "DELETE") return { tier: "X", reason: "deletes" };

  const outward = match(IRREVERSIBLE);
  if (outward) return { tier: "X", reason: outward[1] };
  if (uploads) return { tier: "X", reason: "uploads files, which Open Cloud cannot delete" };

  const write = match(REVERSIBLE);
  return write ? { tier: "W", reason: write[1] } : { tier: "X", reason: "is not a known call (look the path up in openapi.json before sending it)" };
}

/**
 * Returns `{ tier, reason }` for an Open Cloud HTTP method, endpoint path, and options.
 */
export function classify(method, endpoint, { files, scopes } = {}) {
  const path = normalize(endpoint);
  if (path === undefined) return { tier: "X", reason: "is not a path on apis.roblox.com" };
  const base = tierOf(String(method ?? "").toUpperCase(), path, Array.isArray(files) ? files.length > 0 : Boolean(files));
  const note = NOTES.find(([pattern]) => pattern.test(path));
  const result = note ? { ...base, reason: `${base.reason}; ${note[1]}` } : base;

  const declared = [scopes].flat().filter((s) => typeof s === "string").flatMap((s) => s.split(/[\s,]+/)).filter(Boolean);
  const rank = { R: 0, W: 1, X: 2, deny: 3 };
  const floor = declared.some((s) => HIGH_SCOPES.test(s) && !/:read$/i.test(s)) ? "X" : declared.some((s) => WRITE_SCOPES.test(s)) ? "W" : "R";
  return rank[floor] > rank[result.tier] ? { tier: floor, reason: `${result.reason}; it declares a ${floor === "X" ? "high-impact" : "write"} scope` } : result;
}

/**
 * Extracts the numeric universe ID from a normalized Open Cloud endpoint path.
 */
export function universeOf(endpoint) {
  return /\/universes\/(?:v1\/)?(\d+)/i.exec(normalize(endpoint) ?? "")?.[1];
}

/**
 * Reads safe development universe IDs from `.roblox-optimum.json` in the project root.
 */
export function devUniverses(root) {
  const listed = readProjectConfig(root).openCloud?.devUniverses;
  return Array.isArray(listed) ? listed.filter((id) => typeof id === "string" || typeof id === "number").map(String) : [];
}

/**
 * Returns undefined on silent reads, or `{ decision: "ask" | "deny", reason }` on writes.
 */
export function decide(input, root) {
  const { method, endpoint } = input ?? {};
  if (typeof method !== "string" || typeof endpoint !== "string") {
    return { decision: "ask", tier: "X", reason: "roblox-optimum: this open_cloud_invoke call has no readable method and endpoint, so its effect is unknown. Check it before allowing it." };
  }
  const { tier, reason } = classify(method, endpoint, input);
  if (tier === "R") return undefined;

  const universe = universeOf(endpoint);
  const where =
    universe === undefined
      ? "no universe in the path"
      : devUniverses(root).includes(universe)
        ? `dev universe ${universe}`
        : `universe ${universe}, treated as production (not in openCloud.devUniverses)`;
  const call = `${String(method).toUpperCase()} ${endpoint} ${reason}, on ${where}.`;

  if (tier === "deny") {
    return { decision: "deny", tier: "deny", reason: `roblox-optimum: ${call} The agent never sends this; the user runs it with their own key.` };
  }
  const weight = tier === "X" ? "It is outward or cannot be undone." : "Record the rollback point first.";
  return { decision: "ask", tier, reason: `roblox-optimum: ${call} ${weight}` };
}
