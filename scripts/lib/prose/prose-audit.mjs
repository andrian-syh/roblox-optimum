/**
 * Deterministic prose linter that strips frontmatter, code blocks, inline code, and URLs, then
 * flags AI writing tells, formatting ticks, non-sentence-case headings, and informal terms.
 */

const FORBIDDEN_TERMS = [
  { pattern: /\bbiji\s+kopi\b/i, rule: "forbidden-term", message: "forbidden informal term 'biji kopi'" },
  { pattern: /\baturan\s+baku\b/i, rule: "forbidden-term", message: "forbidden informal term 'aturan baku'" },
];

const DASH_PATTERNS = [
  { pattern: /—/, rule: "no-em-dash", message: "em dash in prose" },
  { pattern: /–/, rule: "no-en-dash", message: "en dash in prose" },
  { pattern: /(?:^|\s)--(?:\s|$)/, rule: "no-double-hyphen", message: "double-hyphen dash in prose" },
];

const DECORATION_PATTERNS = [
  { pattern: /\p{Extended_Pictographic}/u, rule: "no-emoji", message: "emoji in prose" },
  { pattern: /[→←⇒➔➜]/, rule: "no-arrow-symbol", message: "decorative arrow symbol in prose" },
];

const AI_PHRASES = [
  /\bdelve\b/i,
  /\btapestry\b/i,
  /\btestament\b/i,
  /\bpivotal\b/i,
  /\bcrucial\b/i,
  /\bunderscore[sd]?\b/i,
  /\bshowcase[sd]?\b/i,
  /\bgarner(?:ed|s|ing)?\b/i,
  /\binterplay\b/i,
  /\bintricacies\b/i,
  /\blet's dive\b/i,
  /\bhere's what you need to know\b/i,
  /\bwithout further ado\b/i,
  /\bi hope this helps\b/i,
  /\bgreat question\b/i,
  /\bstands as a\b/i,
  /\bserves as a\b/i,
  /\bfunctions as a\b/i,
  /\bnot just\b[^.\n]{1,80}\bbut\b/i,
  /\bit's not\b[^.\n]{1,80}\bit's\b/i,
  /\bseamless(?:ly)?\b/i,
  /\bblazing\b/i,
  /\bgroundbreaking\b/i,
  /\bbreathtaking\b/i,
  /\bin summary,/i,
  /\bto summarize,/i,
];

const META_OPENERS = [
  /\bthis section is organized by\b/i,
  /\bthe table below compares\b/i,
  /\bin this document,? we will\b/i,
  /\bwas added to replace\b/i,
];

const TITLE_CASE_STOP = new Set([
  "A", "An", "And", "Are", "As", "At", "Be", "Best", "By", "Checklist", "Comparison",
  "Conclusion", "Configuration", "Details", "Examples", "Features", "For", "From", "Getting",
  "Guide", "How", "In", "Into", "Introduction", "Is", "Migration", "Notes", "Of", "On",
  "Options", "Or", "Our", "Over", "Overview", "Practices", "Rules", "Setup", "Standards",
  "Started", "Structure", "Summary", "The", "To", "Troubleshooting", "Under", "Using",
  "What", "When", "Where", "Why", "With", "Workflow", "Your",
]);

const PROPER_ALLOWLIST = new Set([
  "AI", "AnalyticsService", "Android", "Antigravity", "API", "App", "ARPDAU", "Argon",
  "AssetService", "AudioEmitter", "AudioListener", "AutoLocalize", "Azul", "BadgeService",
  "BindToClose", "BindToSimulation", "CLI", "Cline", "Claude", "Code", "CollectionService",
  "Connected", "Console", "Context", "Creator", "CTR", "Cursor", "D1", "D7", "D30",
  "DataModel", "DataStore", "DataStoreService", "Default", "Developer", "DevEx", "Dual-Era",
  "EditableImage", "EditableMesh", "Engine", "Evidence", "Experience", "Events", "Facebook",
  "Figma", "Functions", "Fusion", "GA", "Gate", "GitHub", "Google", "GuiObject", "HUD",
  "HttpService", "Humanoid", "IDE", "IK", "Impact", "Initialization", "InsertService",
  "Instance", "Invariant", "JetBrains", "JSON", "Kids", "Knit", "Linux", "LocalScript",
  "LOD", "LSP", "Luau", "macOS", "Marketplace", "MarketplaceService", "MCP", "MemoryStore",
  "MemoryStoreService", "MeshPart", "MessagingService", "Mobile", "ModuleScript", "Multi-Domain",
  "Node.js", "Open", "OpenCode", "OpenAPI", "Optimum", "Packet", "Pass", "PBR", "PC",
  "PlayerRemoving", "Players", "Plugin", "Plugins", "PolicyService", "Portable", "Ports",
  "PR", "ProcessReceipt", "ProfileStore", "QPTR", "React-Lua", "Recommended", "RemoteEvent",
  "RemoteFunction", "ReplicatedStorage", "Roblox", "Rojo", "Routing", "RunService", "SARIF",
  "ScreenInsets", "Script", "Scripts", "Select", "Server", "ServerScriptService",
  "ServerStorage", "Session", "SOLID", "SSH", "StarterGui", "StarterPlayer", "StreamingEnabled",
  "Studio", "StyleDerive", "StyleRule", "StyleSheet", "Sync", "Telemetry", "Terrain",
  "TextChatService", "TextService", "Tier", "Tiers", "Triple-Manifest", "Trove", "UI",
  "UGC", "UpdateAsync", "UX", "Variables", "VFX", "VS", "WCAG", "Windows", "Workspace",
  "WSL", "YAGNI",
]);

/**
 * Replaces YAML frontmatter, fenced code blocks, HTML comments, inline code, and URLs with
 * whitespace of matching line count so line numbers remain exact during prose checks.
 */
export function stripCodeAndMeta(raw) {
  let text = String(raw ?? "").replace(/\r\n/g, "\n");

  text = text.replace(/^---\n[\s\S]*?\n---\n/, (m) => m.replace(/[^\n]/g, " "));
  text = text.replace(/^[ \t]*(`{3,}|~{3,})[^\n]*\n[\s\S]*?^[ \t]*\1[`~]*[ \t]*$/gm, (m) => m.replace(/[^\n]/g, " "));
  text = text.replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, " "));

  return text
    .split("\n")
    .map((line) =>
      line
        .replace(/`[^`]*`/g, (m) => " ".repeat(m.length))
        .replace(/\[([^[\]]*)\]\([^)]+\)/g, "$1")
        .replace(/https?:\/\/[^\s)>]+/g, ""),
    )
    .join("\n");
}

/**
 * Checks a heading line for title-cased English common words outside the first word or after a
 * colon, while allowing acronyms and known domain proper nouns.
 */
function checkHeadingCase(line, lineNum, violations) {
  const m = /^#{1,6}\s+(.*?)\s*$/.exec(line);
  if (!m) return;
  const heading = m[1].trim();
  if (!heading) return;

  const words = heading.split(/\s+/).filter(Boolean);
  let afterColon = false;
  for (let i = 0; i < words.length; i++) {
    const rawWord = words[i];
    const clean = rawWord.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9.+-]+$/g, "");
    const endsColon = rawWord.endsWith(":");
    if (i > 0 && !afterColon && clean.length > 1) {
      const isAcronym = /^[A-Z0-9.-]+$/.test(clean);
      const isAllowed = PROPER_ALLOWLIST.has(clean);
      if (!isAcronym && !isAllowed && TITLE_CASE_STOP.has(clean)) {
        violations.push({
          line: lineNum,
          rule: "sentence-case-heading",
          message: `heading word "${clean}" uses title case instead of sentence case`,
        });
      }
    }
    afterColon = endsColon;
  }
}

/**
 * Audits one Markdown document and returns line-indexed prose violations for AI tells, dashes,
 * decorative emojis or arrows, meta-narration, non-sentence-case headings, and banned terms.
 */
export function auditProse(raw, filePath = "") {
  const text = String(raw ?? "");
  const violations = [];

  for (const [idx, line] of text.replace(/\r\n/g, "\n").split("\n").entries()) {
    for (const rule of FORBIDDEN_TERMS) {
      if (rule.pattern.test(line)) {
        violations.push({ line: idx + 1, rule: rule.rule, message: rule.message, file: filePath });
      }
    }
  }

  const stripped = stripCodeAndMeta(text);
  const lines = stripped.split("\n");

  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx];
    const lineNum = idx + 1;
    const isTableRule = /^\s*\|(?:\s*:?-+:?\s*\|)+\s*$/.test(line);

    if (!isTableRule) {
      for (const { pattern, rule, message } of DASH_PATTERNS) {
        if (pattern.test(line)) violations.push({ line: lineNum, rule, message, file: filePath });
      }
    }

    for (const { pattern, rule, message } of DECORATION_PATTERNS) {
      if (pattern.test(line)) violations.push({ line: lineNum, rule, message, file: filePath });
    }

    for (const pattern of AI_PHRASES) {
      if (pattern.test(line)) {
        violations.push({
          line: lineNum,
          rule: "no-ai-phrases",
          message: `stock AI phrasing matches ${pattern.source}`,
          file: filePath,
        });
      }
    }

    for (const pattern of META_OPENERS) {
      if (pattern.test(line)) {
        violations.push({
          line: lineNum,
          rule: "no-meta-narration",
          message: `meta-narration opener matches ${pattern.source}`,
          file: filePath,
        });
      }
    }

    checkHeadingCase(line, lineNum, violations);
  }

  return violations;
}
