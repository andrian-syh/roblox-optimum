# Architecture

Roblox Optimum v2.0 separates domain logic from harness integration using a Ports and Adapters boundary. Core modules have zero runtime npm dependencies and run on Node.js 22 or newer.

## Layered system design

| Layer | Responsibility | Location |
| :--- | :--- | :--- |
| Core kernel | Pack discovery, currency cache sync, session hook queue, project detection, reports | `scripts/lib/core/` |
| Domain validators | Deterministic checks for Luau, Open Cloud calls, 3D/UGC assets, and UI accessibility | `scripts/lib/validators/` |
| Dual-Era MCP server | Tools, reference resources, `io.modelcontextprotocol/skills`, and `ui://` inspector app | `scripts/roblox-mcp.mjs`, `scripts/lib/mcp/` |
| Role packs | Six composable domain packs holding skills, references, and subagents | `packs/` |
| Host adapters | Independent capability facets translating packs and hook events per harness | `scripts/lib/adapters/` |

Core modules never import from `scripts/lib/adapters/`. Every adapter implements `compile(catalog, outDir)` and an optional `handleHook(event, payload, helpers)` handler.

## Ports and adapters

Adding native hook or manifest support for another host requires one adapter module under `scripts/lib/adapters/` and one contract test under `test/hosts/`. Each adapter uses four optional facets (`manifest`, `hook`, `subagent`, `mcp`) instead of a monolithic profile object.

Hosts that support `AGENTS.md`, six-field `SKILL.md` skills, and stdio MCP servers use the `portable` adapter directly without host-specific adapter code.

## Collision-free triple-manifest layout

The repository root isolates three manifest ecosystems so native package managers do not reject unknown properties:

| Harness | Isolated files | Isolation rule |
| :--- | :--- | :--- |
| Claude Code | `.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`, `.mcp.json`, `.lsp.json`, `hooks/hooks.json` | Reads `.claude-plugin/` and `hooks/hooks.json`; ignores `.antigravity-plugin/`. |
| Google Antigravity | `.antigravity-plugin/plugin.json`, `mcp_config.json`, `hooks.json`, `agents/*.md`, `rules/roblox-luau.md` | Overrides root `plugin.json` using `.antigravity-plugin/plugin.json` to respect strict schema validation. |
| Portable floor | `plugin.json`, `mcp.json`, `AGENTS.md`, `skills/` | Conforms to the `agent-plugins.org` v1.0.0 schema without client-specific keys. |

## Dual-Era MCP server

`scripts/roblox-mcp.mjs` speaks both the stateless `2026-07-28` revision (`server/discover` and per-request `_meta`) and the handshake `2025-11-25` revision (`initialize`). It serves:

- Deterministic tool listings with `anthropic/alwaysLoad` enabled only on `check_luau`.
- On-demand skills via `io.modelcontextprotocol/skills` (`skills/list` with SHA-256 digests, `skills/get`, and `skill://roblox-optimum/<pack>/<skill>` resources).
- A self-contained HTML inspector at `ui://roblox-optimum/inspector.html` (`text/html;profile=mcp-app`) for Antigravity side-pane rendering, paired with plain-text `content` and JSON `structuredContent` outputs for every client.

## Build and sync pipeline

Running `node scripts/sync-rules.mjs` mirrors pack skills from `packs/` into top-level `skills/` and generates glob-scoped `rules/roblox-luau.md` from `AGENTS.md`. Running `node scripts/build-packs.mjs` compiles all adapter targets into root manifests, Antigravity `agents/`, and `dist/`.
