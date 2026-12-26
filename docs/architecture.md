# Architecture

Roblox Optimum separates domain logic from harness integration using a Ports and Adapters boundary. Core modules have zero runtime npm dependencies and run on Node.js 22 or newer.

## Layered system design

| Layer | Responsibility | Location |
| :--- | :--- | :--- |
| Core kernel | Pack discovery, currency cache sync, session hook queue, project detection, reports | `scripts/lib/core/` |
| Domain validators | Deterministic checks for Luau, Open Cloud calls, 3D/UGC assets, and UI accessibility | `scripts/lib/validators/` |
| Dual-Era MCP server | Tools, reference resources, `io.modelcontextprotocol/skills`, and `ui://` inspector app | `scripts/roblox-mcp.mjs`, `scripts/lib/mcp/` |
| Role packs | Six composable domain packs holding skills, references, subagents, and the scripts printed in references | `packs/` |
| Host adapters | Independent capability facets translating packs and hook events per harness | `scripts/lib/adapters/` |

Core modules never import from `scripts/lib/adapters/`. Every adapter implements `compile(catalog, outDir)` and an optional `handleHook(event, payload, helpers)` handler.

## Ports and adapters

Adding native hook or manifest support for another host requires one adapter module under `scripts/lib/adapters/` and one contract test under `test/hosts/`. Each adapter declares four optional facets (`manifest`, `hook`, `subagent`, `mcp`) instead of a monolithic profile object, and the contract rejects a `hook` facet that does not match an exported `handleHook`. Code two adapters need goes in `scripts/lib/adapters/shared/`, which the registry never loads as an adapter. An adapter answers the `open-cloud-error` event with an asking or blocking verdict; any other reply falls back to asking. Where a host lets a call pass when the hook process itself fails, as Claude Code and Codex do, the manifest sets `onFailure` to `block`. Pack metadata such as marketplace entries lives in each `packs/<pack>/pack.json`, never in an adapter.

Hosts that support `AGENTS.md`, six-field `SKILL.md` skills, and stdio MCP servers use the `portable` adapter directly without host-specific adapter code.

## Five-ecosystem layout

The repository isolates five manifest ecosystems so native package managers do not reject unknown properties or load another host's hooks:

| Harness | Isolated files | Isolation rule |
| :--- | :--- | :--- |
| Claude Code | `.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`, `.mcp.json`, `.lsp.json`, `hooks/hooks.json` | Reads `.claude-plugin/` and `hooks/hooks.json`; ignores `.antigravity-plugin/` and `.agents/`. |
| Google Antigravity | `.antigravity-plugin/plugin.json`, `mcp_config.json`, `hooks.json`, `agents/*.md`, `rules/roblox-luau.md` | Overrides root `plugin.json` using `.antigravity-plugin/plugin.json` to respect strict schema validation. |
| OpenAI Codex | `plugin.json` (`extensions["com.openai"]`), `.agents/plugins/marketplace.json`, `hooks/codex-hooks.json`, `.codex/agents/*.toml` | Overrides root `hooks/hooks.json` via `extensions["com.openai"].hooks`, reads root `mcp.json`, and takes the subagent roles from `.codex/agents/`, which users copy because a Codex plugin cannot bundle them. |
| OpenCode V2 | `package.json` (`exports["./server"]`), `scripts/opencode-plugin.mjs`, `dist/opencode/` | Loads the zero-dependency ESM V2 plugin (`{ id, setup }`) via `exports["./server"]` without adding a root `.opencode/` folder, and compiles `opencode.json` plus V2 subagents under `dist/opencode/`. |
| Portable floor | `plugin.json`, `mcp.json`, `AGENTS.md`, `skills/` | Conforms to the `agent-plugins.org` v1.0.0 schema with reverse-DNS `extensions` only. |

## Luau rules

`scripts/lib/core/catalog.mjs` holds the rules that match one line. Bugs that need the shape of a whole file, such as a purchase handler that never refuses, live in `scripts/lib/validators/luau-flow.mjs` on top of the block structure from `luau-blocks.mjs`. A flow rule stays silent when a helper, another file, or an unusual form could make the code right, so it misses some bugs on purpose. The rules skip Studio fragments, and each one has a test with a bug beside correct code that looks like it.

## End of a turn

A rule marked `serious` in the catalog costs players money, progress, or a working server. After a write, `rememberSerious()` notes the files that hold such a finding, and the `Stop` hook of Claude Code and Codex checks them again through `takeOpenSerious()`. It sends the agent back once per file, and never when a stop hook already extended the turn. A file that was clean in between starts over. Without a serious finding nothing is stored. Antigravity has its own queue, which delivers every open finding at the end. OpenCode has only an experimental hook that can extend a turn, so the plugin leaves it alone. Scripts edited in Studio are left out, because no file can be read again.

## Skill guide

Agents skip a skill on a short request that never names Roblox. `SKILL_GUIDE` in `scripts/lib/core/hooks-handler.mjs` lists the skill for each kind of request, and each adapter delivers it before the first model call, in Roblox projects only: `SessionStart` in Claude Code, Codex, and Antigravity, and the `context` hook in OpenCode. The hook runs in the foreground, because a background hook answers too late. A test holds the guide under 800 bytes and checks that it names every skill.

## Project settings

`readProjectConfig()` in `scripts/lib/core/project.mjs` reads the nearest `.roblox-optimum.json` between a folder and the root of its Git repository. Outside a repository it reads that folder only, so a file higher up on the disk never applies. Every host therefore finds the settings from a subfolder, and the lint mode comes from the project of the checked file. An MCP server that starts outside the project, as in Codex, takes the folder from the `project_dir` argument.

## Dual-Era MCP server

`scripts/roblox-mcp.mjs` speaks both the stateless `2026-07-28` revision (`server/discover` and per-request `_meta`) and the handshake `2025-11-25` revision (`initialize`). It serves:

- Server instructions that name the matching skills and tools in their first 240 characters, because Codex shows the model only the start of them.
- Deterministic tool listings with `anthropic/alwaysLoad` enabled only on `check_luau`.
- On-demand skills via `io.modelcontextprotocol/skills` (`skills/list` with SHA-256 digests, `skills/get`, and `skill://roblox-optimum/<pack>/<skill>` resources).
- A self-contained HTML inspector at `ui://roblox-optimum/inspector.html` (`text/html;profile=mcp-app`) with both `ui.resourceUri` and `openai/outputTemplate` metadata for Antigravity, Codex/ChatGPT, and OpenCode Desktop (`mcp_apps`) UI rendering, paired with plain-text `content` and JSON `structuredContent` outputs for every client.

## Build and sync pipeline

Running `node scripts/sync-rules.mjs` mirrors pack skills from `packs/` into top-level `skills/`. It also generates glob-scoped `rules/roblox-luau.md` and `.github/copilot-instructions.md` from `AGENTS.md`, and the read-only Copilot agents in `.github/agents/` from the pack subagents. Running `node scripts/build-packs.mjs` compiles all adapter targets into root manifests, Antigravity `agents/`, Codex `.codex/agents/`, and `dist/`.
