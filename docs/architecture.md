# Architecture

Four agents load the same skills and checks, each in its own way. The skills and rules are written once, and an adapter for each agent turns them into the files and hook replies that the agent expects. Everything runs on Node.js 22 or later without dependencies.

## Parts

| Part | What it does | Location |
| :--- | :--- | :--- |
| Role packs | Skills, references, and subagents | `packs/` |
| Core | Finds packs, handles hook events, keeps session notes and API data, and holds the one-line Luau rules | `scripts/lib/core/` |
| Validators | Check Luau, Open Cloud calls, assets, and UI values | `scripts/lib/validators/` |
| MCP server | Offers the validators, the checks in Studio, the skills, and the references as tools and resources | `scripts/roblox-mcp.mjs`, `scripts/lib/mcp/` |
| Adapters | Translate packs and hook events for one agent each | `scripts/lib/adapters/` |
| Command line | Checks files, refreshes API data, and is the entry point of every hook | `scripts/roblox-optimum.mjs` |
| OpenCode plugin | Registers skills, subagents, and hooks in OpenCode | `scripts/opencode-plugin.mjs` |

The core, the validators, and the MCP modules never import from the adapters. If one does, `npm test` fails.

## Adapters

Every adapter exports `compile(catalog)`, which returns the files for its agent. An adapter with hooks also exports `handleHook(event, payload, helpers)`, which returns the reply to a hook event. An adapter declares up to four facets: `manifest`, `hook`, `subagent`, and `mcp`. Code that two adapters share goes in `scripts/lib/adapters/shared/`.

To support another agent, add one adapter and one contract test in `test/hosts/`. You need neither for an agent that reads `SKILL.md` files and starts MCP servers over stdio, because the `portable` adapter covers it.

Each agent reads files of its own, so no agent loads the hooks of another:

| Agent | Files |
| :--- | :--- |
| Claude Code | `.claude-plugin/`, `hooks/hooks.json`, `.mcp.json`, `.lsp.json` |
| Antigravity | `.antigravity-plugin/plugin.json`, `hooks.json`, `mcp_config.json`, `agents/`, `rules/roblox-luau.md` |
| Codex | `plugin.json` under `extensions["com.openai"]`, `.agents/plugins/marketplace.json`, `hooks/codex-hooks.json`, `mcp.json`, `.codex/agents/` |
| OpenCode V2 | `exports["./server"]` in `package.json`, which points to the plugin script |
| Others | `plugin.json`, `mcp.json`, `AGENTS.md`, `skills/` |

## A session, step by step

### Start

Agents tend to skip skills when a request never mentions Roblox. `SKILL_GUIDE` in `scripts/lib/core/hooks-handler.mjs` therefore names the skill for each kind of request, and each adapter adds it before the first model call, in Roblox projects only. Claude Code, Codex, and Antigravity do this in `SessionStart`, and OpenCode does it in its `context` hook. The hook runs in the foreground, because a background hook would answer too late. A test keeps the guide under 800 bytes and checks that it names every skill.

When the API data is older than a day, the start also refreshes it in the background.

### After an edit

The check reads the changed script, or the source sent to Studio, and replies with findings, style notes, or nothing. The rules live in three places:

- `scripts/lib/core/catalog.mjs` holds the rules that match one line, and the explanation of every rule.
- `scripts/lib/validators/luau-flow.mjs` finds bugs that only show in a whole file, such as a purchase handler that never refuses. When a helper, another file, or an unusual form could make the code right, these rules stay silent, so they miss some bugs on purpose. They skip partial edits in Studio.
- `scripts/lib/validators/luau-style.mjs` writes the style notes, which are advice about the shape of new code. A report keeps them in `notes`, apart from the findings in `problems`, so they never fail `--check`. The [install guide](../INSTALL.md#findings-and-style-notes) lists them and says which projects get none.

A style note must never send an agent to rewrite your code. The hook therefore reports only the lines that an edit added, which `writtenLines()` in `scripts/lib/core/hooks-handler.mjs` reads from the payload. `check_luau` gets one whole script and cannot tell new lines from old, so its notes ask the agent to leave existing code as it is. OpenCode does not say whether a written file is new. There the hook adds notes to edits only, and a new file gets them from `check_luau`.

The check leaves out scripts above 1 MiB and the folders of package managers.

### Before an Open Cloud call

`scripts/lib/validators/open-cloud.mjs` sorts the call into a tier, and the adapter turns the tier into a question, a warning, or a refusal. When an adapter gives no clear answer after an error, the gate asks. By default, Claude Code and Codex let a call pass when a hook process dies, so their manifests set `onFailure` to `block`. [Security and privacy](../SECURITY.md#open-cloud-gate) has the full table.

### End of a turn

The catalog marks a rule as `serious` when the bug costs players money or progress, or slows down or freezes a server. After an edit in Claude Code or Codex, `rememberSerious()` notes which files have such a finding. The `Stop` hook checks those files again and sends the agent back once for each file. If a file was clean in between, the count starts over.

Style notes get one reminder too, but only for scripts the agent created. `rememberCreated()` keeps a list of them, and at the end `takeOpenNotes()` checks each script again, reports what is still open, and clears the list.

In Antigravity, the end of a turn brings up every open finding, serious or not, and the same style notes. Parts or screens built in Studio that `check_build` or `check_screen` never saw bring one reminder in all three agents. OpenCode has only an experimental hook for this event, so the plugin does not use it. Scripts edited in Studio are left out, because there is no file to check again.

## MCP server

The server speaks two revisions of the protocol: `2026-07-28`, which starts with `server/discover`, and `2025-11-25`, which starts with `initialize`. It offers:

- eight tools, of which Claude Code loads only `check_luau` into every request
- skills on demand through `skills/list` and `skills/get`, with a SHA-256 digest for each
- the reference pages as `roblox-optimum://` resources and the skills as `skill://` resources
- a small inspector page at `ui://roblox-optimum/inspector.html`, for clients that can show one

The tools that return data answer in text and in JSON, so no client depends on the page. `explain_finding` and the two checks in Studio answer in text only. Codex shows the model only the start of the server instructions, so the key steps stand in the first 240 characters.

### Checks in Studio

`check_build` and `check_screen` are the only tools that talk to another program. `scripts/lib/mcp/studio-checks.mjs` starts the MCP server that comes with Studio, finds the open place, runs one Luau script there, and closes the connection. The agent passes only a name, which travels as byte escapes, so it cannot add code. Running the scripts from here spares the agent from copying 45 KB of Luau into a tool call.

- `check-build.luau` runs in the Edit datamodel and compares every pair of parts that lie close together. It reports a group of parts that touches nothing which could hold it, and two visible faces of different look in one plane. Meshes and unions count as boxes, so it can miss a gap next to them.
- `check-screen.luau` reads `StarterGui`, or the player's own screens on the client while a playtest runs. It measures on the smallest and the largest phone, a tablet, and a TV of the Device Simulator, and then restores the device. Closed screens have no current size, so open copies in `CoreGui` stand in for them. The Edit view has no top bar, so the script takes its height off the simulated screen. It works out the order in which the engine draws the pieces, so that it can tell two texts on top of each other from a window that covers the HUD. It cannot see pixels, so it only lists text that lies over an image or a gradient, and it skips the contrast of text with an outline.

`STUDIO_CHECKS` in the hook handler holds, for each check, the pattern of a call that builds something, the note, and the reminder. `rememberBuild()` keeps what was built, and the matching check clears it. CI has no Studio, so `node evals/studio-checks.mjs` proves both scripts by hand, on planted faults and on correct pieces that look like them.

The check for models is a Python file in `ugc-3d`, `scripts/roblox_mesh.py`, because it has to run in the Blender of the user. `test/blender-script.test.mjs` runs it on planted faults and on correct models that look like them, and CI repeats that in each supported release line of Blender.

## Project settings

`readProjectConfig()` in `scripts/lib/core/project.mjs` looks for `.roblox-optimum.json` in a folder and its parents, up to the root of the Git repository. Outside a repository, it reads only that one folder, so a file elsewhere on the disk never applies. The lint mode comes from the project that the checked file belongs to. In Codex, the MCP server starts outside the project and learns the folder from the `project_dir` argument.

## Generated files

`node scripts/sync-rules.mjs` copies the skills to `skills/` and writes the rule files and Copilot agents. `node scripts/build-packs.mjs` writes the manifests, hook files, subagents, and `dist/`. With `--check`, both report a stale file instead of writing it, which is how CI runs them. [Contributing](../CONTRIBUTING.md#edit-the-source-not-the-copies) lists which source belongs to which copy.
