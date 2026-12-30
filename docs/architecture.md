# Architecture

roblox-optimum is one set of skills and checks that four agents load in four different ways. The skills and rules are written once, and an adapter for each agent turns them into the files and hook replies that agent expects. Everything runs on Node.js 22 or later without dependencies.

## Parts

| Part | What it does | Location |
| :--- | :--- | :--- |
| Role packs | Skills, references, and subagents | `packs/` |
| Core | Finds packs, handles hook events, keeps session notes and API data, and holds the one-line Luau rules | `scripts/lib/core/` |
| Validators | Check Luau, Open Cloud calls, assets, and UI values | `scripts/lib/validators/` |
| MCP server | Offers the validators, skills, and references as tools and resources | `scripts/roblox-mcp.mjs`, `scripts/lib/mcp/` |
| Adapters | Translate packs and hook events for one agent each | `scripts/lib/adapters/` |
| Command line | Checks files, refreshes API data, and is the entry point of every hook | `scripts/roblox-optimum.mjs` |
| OpenCode plugin | Registers skills, subagents, and hooks in OpenCode | `scripts/opencode-plugin.mjs` |

Core, validators, and the MCP modules never import from the adapters. `npm test` fails when one does.

## Adapters

An adapter exports `compile(catalog)`, which returns the files for its agent, and can export `handleHook(event, payload, helpers)`, which returns the reply to a hook event. It declares up to four facets: `manifest`, `hook`, `subagent`, and `mcp`. Code that two adapters share goes in `scripts/lib/adapters/shared/`.

To support another agent, add one adapter and one contract test in `test/hosts/`. An agent that reads `SKILL.md` files and stdio MCP servers needs neither, because the `portable` adapter already covers it.

Each agent reads its own files, so none of them loads the hooks of another:

| Agent | Files |
| :--- | :--- |
| Claude Code | `.claude-plugin/`, `hooks/hooks.json`, `.mcp.json`, `.lsp.json` |
| Antigravity | `.antigravity-plugin/plugin.json`, `hooks.json`, `mcp_config.json`, `agents/`, `rules/roblox-luau.md` |
| Codex | `plugin.json` under `extensions["com.openai"]`, `.agents/plugins/marketplace.json`, `hooks/codex-hooks.json`, `mcp.json`, `.codex/agents/` |
| OpenCode V2 | `exports["./server"]` in `package.json`, which points to the plugin script |
| Others | `plugin.json`, `mcp.json`, `AGENTS.md`, `skills/` |

## A session, step by step

### Start

`SKILL_GUIDE` in `scripts/lib/core/hooks-handler.mjs` names the skill for each kind of request. Agents tend to skip skills when a request never mentions Roblox, so each adapter adds the guide before the first model call, in Roblox projects only. Claude Code, Codex, and Antigravity do this in `SessionStart`, and OpenCode in its `context` hook. The hook runs in the foreground, because a background hook answers too late. A test keeps the guide under 800 bytes and checks that it names every skill.

The start also refreshes the API data in the background when it is older than a day.

### After an edit

The check reads the changed script, or the source sent to Studio, and replies with findings, style notes, or nothing. The rules live in three places:

- `scripts/lib/core/catalog.mjs` holds the rules that match one line, and the explanation of every rule.
- `scripts/lib/validators/luau-flow.mjs` finds bugs that need the shape of a whole file, such as a purchase handler that never refuses. These rules stay silent when a helper, another file, or an unusual form could make the code right, so they miss some bugs on purpose. They skip partial edits in Studio.
- `scripts/lib/validators/luau-style.mjs` writes the style notes, which are advice about the shape of new code. A report keeps them in `notes`, apart from `problems`, so they never fail `--check`. The [install guide](../INSTALL.md#findings-and-style-notes) lists them and says when a project is left alone.

The notes must not send an agent to rewrite your code. `writtenLines()` in `scripts/lib/core/hooks-handler.mjs` therefore reads from the payload which lines the edit added, and the hook reports only those. `check_luau` gets one whole script and cannot tell new lines from old, so its notes ask the agent to leave existing code as it is. OpenCode does not say whether a written file is new. There the hook adds notes only to edits, and a new file gets them from `check_luau`.

A script above 1 MiB and the folders of package managers are left out.

### Before an Open Cloud call

`scripts/lib/validators/open-cloud.mjs` sorts the call into a tier, and the adapter turns the tier into a question, a warning, or a refusal. An adapter that gives no clear answer after an error counts as a question. Claude Code and Codex let a call pass when a hook process dies, so their manifests set `onFailure` to `block`. [Security and privacy](../SECURITY.md#open-cloud-gate) has the full table.

### End of a turn

Rules marked `serious` in the catalog are the ones that cost players money or progress, or that slow down or freeze a server. After an edit in Claude Code and Codex, `rememberSerious()` notes which files have such a finding. The `Stop` hook checks those files again and sends the agent back once per file. A file that was clean in between starts over.

`rememberCreated()` keeps the scripts that the agent created with open style notes. `takeOpenNotes()` checks them at the end, reports what is still open once, and forgets them. A script that existed before never causes this reminder.

Antigravity reports every open finding at the end, not only the serious ones, together with the same style notes. OpenCode offers only an experimental hook for this, so the plugin does not use it. Scripts edited in Studio are left out, because there is no file to check again.

## MCP server

The server speaks two revisions of the protocol: `2026-07-28`, which starts with `server/discover`, and `2025-11-25`, which starts with `initialize`. It offers:

- six tools, of which only `check_luau` is loaded into every request
- skills on demand through `skills/list` and `skills/get`, with a SHA-256 digest for each
- the reference pages as `roblox-optimum://` resources and the skills as `skill://` resources
- a small inspector page at `ui://roblox-optimum/inspector.html`, for clients that can show one

Every tool answers in text and in JSON, so no client depends on the page. The server instructions put the key steps in the first 240 characters, because Codex shows the model only the start.

## Project settings

`readProjectConfig()` in `scripts/lib/core/project.mjs` looks for `.roblox-optimum.json` in a folder and its parents, up to the root of the Git repository. Outside a repository it reads that one folder, so a file elsewhere on the disk never applies. The lint mode comes from the project of the checked file. A server that starts outside the project, as in Codex, gets the folder through the `project_dir` argument.

## Generated files

`node scripts/sync-rules.mjs` copies the skills to `skills/` and writes the rule files and Copilot agents. `node scripts/build-packs.mjs` writes the manifests, hook files, subagents, and `dist/`. With `--check`, both report a stale file instead of writing it, and CI runs them that way. [Contributing](../CONTRIBUTING.md#edit-the-source-not-the-copies) lists which source belongs to which copy.
