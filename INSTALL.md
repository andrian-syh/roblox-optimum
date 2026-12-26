# How to install

## Prerequisites

- **Node.js 22 or later** on `PATH` (`node --version`).
- **Roblox Studio**, optional, only needed when connecting an agent to Studio through Studio MCP.

<details>
<summary><strong>Claude Code</strong></summary>

Works in the Claude Code CLI, Desktop, the VS Code extension, and the JetBrains plugin.

### Install

The plugin needs Claude Code 2.1.295 or later (`claude --version`). From 2.1.323, Claude Code declines to load a plugin that needs a newer client.

Add the marketplace once, then install the unified bundle (all six role packs, 14 skills, both subagents, hooks, and MCP server):

```bash
claude plugin marketplace add andrian-syh/roblox-optimum
claude plugin install roblox-optimum@roblox-optimum
```

To install only one department pack's skills and agents (each depends on `roblox-optimum-core` automatically; use the unified `roblox-optimum` install above for hooks and MCP validators):

```bash
claude plugin install roblox-optimum-engineering@roblox-optimum
```

Available single packs: `roblox-optimum-core`, `roblox-optimum-engineering`, `roblox-optimum-art-3d-ugc`, `roblox-optimum-ui-2d`, `roblox-optimum-design-economy`, `roblox-optimum-growth-pm`. Pass `--scope user`, `--scope project`, or `--scope local` to control where the plugin loads.

### Verify

```bash
claude plugin list
```

Expected output lists `roblox-optimum@roblox-optimum` at the current release with status `enabled`. Invoke any skill as `/roblox-optimum:eng-luau`, `/roblox-optimum:ugc-3d`, or `/roblox-optimum:data-analytics`.

### Update

```bash
claude plugin marketplace update roblox-optimum
claude plugin update roblox-optimum@roblox-optimum
```

Run `/reload-plugins` in open Claude Code sessions to load updated skills and hooks without restarting.

### Uninstall or disable

```bash
claude plugin uninstall roblox-optimum
claude plugin marketplace remove roblox-optimum
```

To pause without removing files, run `claude plugin disable roblox-optimum`.

### Plugin configuration and LSP options

- Configure `userConfig` in Claude Code via `/config` or `/plugin` > Installed > `roblox-optimum` > Configure options:
  - `supervision` (`ask`, `bal` default, or `go`), also overridable inline (`/roblox-optimum:eng-luau go`).
  - `lintMode` (`standard` default, `hazards-only`, or `off`) for post-write Luau lint; Open Cloud `PreToolUse` safety checks always stay active.
  - `offlineMode` (`false` default, or `true`) to disable background GitHub API dump sync.
- `.lsp.json` integrates `luau-lsp` (`restartOnCrash: false`, `maxRestarts: 0`) when installed on `PATH`.
- **Desktop note:** Claude Desktop supports plugins in local and SSH sessions, and each keeps its own plugin cache, so install in every environment where you edit Roblox files. Desktop WSL sessions do not load plugins; run the `claude` CLI inside WSL instead.

</details>

<details>
<summary><strong>Google Antigravity</strong></summary>

Works in Antigravity App 2.0, the `agy` CLI, Panel and ACP extensions, and the IDE.

### Install

Install globally via the Antigravity CLI, or open **Customizations > Marketplace** in App 2.0 and add `https://github.com/andrian-syh/roblox-optimum`:

```bash
agy plugin install https://github.com/andrian-syh/roblox-optimum
```

- **Workspace-only team install (Antigravity App and IDE):** clone this repository into `.agents/plugins/roblox-optimum` inside your project.
- **Antigravity CLI (`agy`) and ACP IDE extensions:** use `/plugin`, `/mcp`, and `/agents` in CLI sessions. `scout` and `auditor` are subagents (`mainAgent: false`) that the main agent delegates to. They can read and search files but have no shell, edit, or MCP tools. ACP clients (`agy acp` for VS Code, JetBrains IDEs, Android Studio, Zed, and Xcode) automatically load global (`~/.gemini/config/plugins/`) and workspace (`.agents/plugins/`) installs with identical hooks and MCP tools.
- **Per-project settings (`.roblox-optimum.json`):** set `"lintMode"` (`"standard"`, `"hazards-only"`, or `"off"`), `"offlineMode": true`, or `"openCloud": { "devUniverses": ["123456"] }` at the root of the project, where a session in any subfolder of the same Git repository finds it; Open Cloud `PreToolUse` protection always stays active: every Tier W and Tier X write asks with `force_ask`, which an Always Allow grant cannot skip, and break-glass calls are denied.

### Verify

```bash
agy plugin list --json
```

Expected output shows `roblox-optimum` at the current release (`enabled`) with 14 skills, `scout` (`flash`) and `auditor` (`pro`) read-only subagents, glob-scoped `rules/roblox-luau.md`, `hooks.json`, and MCP server `ro` (`check_luau` eager). Calling `get_standards` renders `ui://roblox-optimum/inspector.html` (with the interactive Quick Check tab) in App 2.0 `aux_pane` and sidebar `global` view, and plain text on CLI and IDE surfaces.

### Update

Run the install command again to update; it replaces the installed copy. Close the Antigravity app and `agy hub` first, because the MCP servers run from the plugin folder and hold its files open.

```bash
agy plugin install https://github.com/andrian-syh/roblox-optimum
```

Enable/disable toggles stored in `~/.gemini/config/config.json` persist across updates.

### Uninstall or disable

```bash
agy plugin uninstall roblox-optimum
```

Or toggle off without removing files via `agy plugin disable roblox-optimum` or **Customizations > Installed**.

### Studio MCP bridge (`roblox-studio-mcp-antigravity`)

Antigravity sends a `server/discover` (`2026-07-28`) probe at startup that Roblox's native `StudioMCP.exe` closes the pipe on. Configure `~/.gemini/config/mcp_config.json` with the bundled proxy so Antigravity connects cleanly:

```json
{
  "mcpServers": {
    "Roblox_Studio": {
      "command": "npx",
      "args": ["-y", "-p", "roblox-optimum", "roblox-studio-mcp-antigravity"]
    }
  }
}
```

</details>

<details>
<summary><strong>OpenAI Codex</strong></summary>

Works in the Codex CLI, the Desktop App, IDE extensions, and Codex Cloud.

### Install

Add the repository marketplace once, then install the unified bundle (all 14 skills, the hooks, and the MCP server):

```bash
codex plugin marketplace add andrian-syh/roblox-optimum
codex plugin add roblox-optimum@roblox-optimum
```

Codex runs plugin hooks only after you trust them. Review them in `/hooks` in the CLI or under **Settings > Hooks** in the Desktop App, then start a new chat. Until then, neither the Luau check nor the Open Cloud gate runs.

### Verify

```bash
codex plugin list
```

Expected output lists `roblox-optimum@roblox-optimum` as `installed, enabled` at the current release. In a new CLI session, `/hooks` shows five trusted hooks from the plugin, and `/mcp` shows the `roblox-optimum` server with six tools.

### Update

```bash
codex plugin marketplace upgrade roblox-optimum
```

The command also reinstalls the plugin. Trust the hooks again after every update, because Codex skips a hook whose script changed until you review it.

### Uninstall or disable

```bash
codex plugin remove roblox-optimum@roblox-optimum
codex plugin marketplace remove roblox-optimum
```

To pause without removing files, set `enabled = false` under `[plugins."roblox-optimum@roblox-optimum"]` in `~/.codex/config.toml`.

### Choosing a skill

Codex shows the model the names of the installed skills and leaves out their descriptions, so in a Roblox project the session start hook says which skill fits which request. You can also name the skill for a specialist task, for example `$roblox-optimum:economy-monetization`. To include the descriptions again, add this to `~/.codex/config.toml` and restart Codex:

```toml
[features]
omit_skill_descriptions = false
```

### What the hooks cover

| Hook | Runs on | Result |
| :--- | :--- | :--- |
| Luau check | `apply_patch`, and the Studio tools `multi_edit` and `execute_luau` | Reports findings with line numbers and stays silent on clean code |
| End of a turn | A file changed in this session that still has a serious finding | Asks the agent once to fix it or to tell you |
| Open Cloud gate | `open_cloud_invoke` | Passes a read, warns on a reversible write (Tier W), and denies an irreversible (Tier X) or break-glass call |
| Session start | A new, resumed, cleared, forked, or compacted chat | Names the skills in a Roblox project, refreshes the API cache, and restores the core rules after a compaction |

- The gate denies a Tier X call instead of asking, because Codex has no `"ask"` answer for `PreToolUse`. Run such a call yourself. When the gate fails or times out, Codex blocks the call.
- A file written through the shell passes no check. Ask Codex to run `check_luau` on it.
- A `curl` request to Open Cloud passes no gate. Have the agent call `classify_open_cloud_call` first.

### Project settings

Put `.roblox-optimum.json` at the root of the project. Codex finds it from any subfolder of the same Git repository, and a check on a file uses the settings of the project that file is in.

```json
{
  "lintMode": "standard",
  "offlineMode": false,
  "openCloud": { "devUniverses": ["123456"] }
}
```

`lintMode` takes `"standard"`, `"hazards-only"`, or `"off"`. `offlineMode` stops the API cache refresh. `devUniverses` lists the universes that are safe to test on.

### Subagents

A Codex plugin cannot bundle subagents, so copy `scout` and `auditor` from the installed plugin. Use `.codex/agents/` in a trusted project instead of `~/.codex/agents/` to limit them to that project.

```bash
mkdir -p ~/.codex/agents
cp ~/.codex/plugins/cache/roblox-optimum/roblox-optimum/*/.codex/agents/*.toml ~/.codex/agents/
```

Codex gives a subagent the tools and the sandbox of your session, so only their instructions keep them from writing. For an audit that must not change files, start Codex with `--sandbox read-only`. The sandbox does not cover the Roblox Studio tools, so disconnect Studio for that audit too. Copy the files again after an update.

### IDE extensions and Codex Cloud

- **IDE extensions (VS Code, Cursor, Windsurf, JetBrains, Xcode):** Extensions do not load plugins. Add the MCP server to `~/.codex/config.toml` and keep the skills in `.agents/skills/`:

```toml
[mcp_servers.roblox-optimum]
command = "npx"
args = ["-y", "-p", "roblox-optimum", "roblox-mcp"]
default_tools_approval_mode = "writes"
```

- **Codex Cloud:** Cloud containers run `AGENTS.md` and bundled skills, but no local hooks and no local MCP server.

</details>

<details>
<summary><strong>OpenCode V2</strong></summary>

Works in the OpenCode CLI, TUI, and Desktop.

### Install

Install the zero-dependency OpenCode V2 server plugin directly from npm (resolved via `package.json` `exports["./server"]` to `scripts/opencode-plugin.mjs`):

```bash
opencode plugin add roblox-optimum
```

You can also install directly from GitHub: `opencode plugin add 'github:andrian-syh/roblox-optimum#main'`.

### Skills, subagents, and MCP server

- **Skills:** The plugin registers all 14 skills when OpenCode starts. Open one with `@eng-luau` or the `/skills` dialog; skills do not appear in the `/` command menu. If you define a skill with the same ID, yours is used.
- **Read-only subagents:** The plugin also registers `scout` and `auditor`. Both may only `read`, `glob`, and `grep`, and they ask before reading `.env` files. `auditor` can also load `eng-review` and call `check_luau` and `explain_finding`. Delete any `scout.md` or `auditor.md` copied into `~/.config/opencode/agents/` for an earlier release; a copy there takes the place of the registered agent.
- **MCP server:** Add the local stdio server `ro` to `~/.config/opencode/opencode.json` (the same block as the generated `dist/opencode/opencode.json`): `"mcp": { "servers": { "ro": { "type": "local", "command": ["npx", "-y", "-p", "roblox-optimum", "roblox-mcp"], "codemode": false } } }`. `codemode: false` exposes `check_luau` directly to the model.
- **Desktop inspector (`mcp_apps`):** Enable the `mcp_apps` flag in OpenCode Desktop to render `ui://roblox-optimum/inspector.html` when calling `get_standards`; TUI and CLI sessions receive text and structured JSON output.
- **LSP note:** OpenCode V2 removed runtime LSP execution and ignores `lsp` config blocks at runtime. Post-write `execute.after` hooks and the `check_luau` MCP tool provide deterministic Luau diagnostics instead.
- **Per-project settings (`.roblox-optimum.json`):** Set `"lintMode"` (`"standard"`, `"hazards-only"`, or `"off"`), `"offlineMode": true`, or `"openCloud": { "devUniverses": ["123456"] }` at the root of the project, where a session in any subfolder of the same Git repository finds it. `execute.before` blocks irreversible Tier X, break-glass `deny`, and internal errors fail-closed by throwing `Error`; `permission.evaluate` upgrades allowed Tier W calls carrying Open Cloud metadata to `ask`.

### Verify

```bash
opencode plugin list
```

Expected output lists `roblox-optimum` loaded from `scripts/opencode-plugin.mjs`.

</details>

<details>
<summary><strong>Cline, Cursor, Windsurf, Gemini CLI, and Zed</strong></summary>

These Tier-2 hosts load the portable files rather than a dedicated plugin.

### Install

Portable hosts read root `AGENTS.md`, Open Agent Plugins `plugin.json` + `mcp.json`, and 6-field `agentskills.io` directories under `skills/`:

```bash
npx skills add andrian-syh/roblox-optimum -g
```

To wire the MCP server manually in hosts without native `mcp.json` plugin loading, add one stdio entry running `npx -p roblox-optimum roblox-mcp`.

### Verify

```bash
npx -p roblox-optimum roblox-optimum --check src/
```

Clean code exits `0` with zero stdout/stderr output.

### Update

```bash
npx skills update
```

### Uninstall

```bash
npx skills remove andrian-syh/roblox-optimum -g
```

</details>

<details>
<summary><strong>CLI static checker only</strong></summary>

Needs no AI harness.

### Install or run directly

Run directly from any Roblox repository using Node.js 22+:

```bash
npx roblox-optimum --check src/
```

Available formats: `--format text` (default), `--format json`, and `--format sarif`.

### Expected output (when findings exist)

```text
Roblox standards check failed for src/CoinService.luau:
  - Line 5: :connect() is deprecated. Use :Connect(). [connect]
  - Line 6: wait() is deprecated. Use task.wait(). [wait]

Standards: https://github.com/andrian-syh/roblox-optimum
```

### Refresh live API currency cache

```bash
npx roblox-optimum sync
```

</details>

## Design and art tool servers

These servers are optional and come from their vendors. Add only the ones you use, follow the vendor's page for your host, and keep each key in the host's user settings or an environment variable.

| Tool | Vendor setup | Used by |
| :--- | :--- | :--- |
| Figma | [Figma MCP server](https://developers.figma.com/docs/figma-mcp-server/remote-server-installation/) | `art-2d`, `ui-ux-systems` |
| Canva | [Canva connector](https://claude.com/marketplace/plugins/canva-connector) | `art-2d` |
| Adobe | [Adobe connector](https://claude.com/marketplace/plugins/adobe-creativity) | `art-2d` |
| Penpot | [Penpot MCP server](https://help.penpot.app/mcp/) | `art-2d`, `ui-ux-systems` |
| Google Stitch | [Stitch skills and MCP server](https://github.com/google-labs-code/stitch-skills) | `art-2d`, `ui-ux-systems` |
| Blender | [MCP for Blender](https://github.com/ahujasid/mcp-for-blender) | `ugc-3d` |
| Meshy | [Meshy MCP server](https://github.com/meshy-dev/meshy-mcp-server) | `ugc-3d` |

Skills work without any of them: export the file from the tool, and the agent continues from there. Ask for a tool by name, for example "rebuild this Figma frame as Roblox UI".

## Git pre-commit hook and CI

With Git installed, run staged Luau validation before commits in `.git/hooks/pre-commit`:

```bash
#!/bin/sh
files=$(git diff --cached --name-only --diff-filter=ACMR -- "*.luau" "*.lua")
[ -z "$files" ] && exit 0
npx roblox-optimum --check $files
```

Upload SARIF results in GitHub Actions without masking exit-code 2 errors:

```yaml
- name: Check Luau standards
  run: npx roblox-optimum --check --format sarif src/ > roblox-optimum.sarif
- name: Upload SARIF results
  if: always()
  uses: github/codeql-action/upload-sarif@v4
  with:
    sarif_file: roblox-optimum.sarif
```

## How activation works

1. At startup, Claude Code, Antigravity, and Codex index the 14 `<domain>-<variant>` skills (Codex by name only). In a Roblox project, every host also gets a short guide that names the skill for each kind of request, about 150 tokens. It comes back after a compaction, or every 50 model calls in Antigravity, which reports none. Other projects get no text. The start also triggers a background check of the API cache.
2. Full `SKILL.md` guides and `references/` load on demand when you ask for a role workflow or invoke a skill directly (`/roblox-optimum:eng-luau`, `/ugc-3d`, or `$roblox-optimum:eng-luau` in Codex).
3. When local disk or Studio MCP (`multi_edit`, `execute_luau`) code is written, `PostToolUse` runs the Luau checker, staying silent (`0` tokens) on clean edits and reporting findings with line numbers when violations appear.
4. When the agent is about to finish while a file it changed still has a serious finding (a purchase, saved data, a client value, a leak, or a frozen loop), Claude Code, Codex, and Antigravity send it back once per file to fix the problem or tell you about it. Minor findings hold the turn only in Antigravity, which delivers them there.
5. For hosts using only core skills upfront, `roblox-mcp` serves inactive packs on demand via SEP-2640 (`skills/list` and `skills/get`).

## Troubleshooting

- **`claude plugin validate . --strict` warns on `CLAUDE.local.md`:** A local untracked `CLAUDE.local.md` in a checkout triggers a `--strict` warning. Remove or move it outside the plugin directory when testing strict marketplace validation.
- **Antigravity fails to connect to `Roblox_Studio`:** Native `StudioMCP.exe` exits when receiving `server/discover`. Switch `~/.gemini/config/mcp_config.json` to `roblox-studio-mcp-antigravity` as shown in the Antigravity section above.
- **Codex reports `MCP startup failed` for `roblox-optimum`:** Releases up to 2.1.6 start the server with `npx` from the plugin folder, where it fails. Update the plugin, and remove any `[mcp_servers.roblox-optimum]` entry you added to `~/.codex/config.toml` as a workaround.
- **Codex hooks do nothing:** Open `/hooks` and trust the hooks of `roblox-optimum`. An install or an update leaves them untrusted. On Windows, the hooks need a release after 2.1.6.
- **Codex blocks every Open Cloud call with `PreToolUse hook failed`:** The gate could not run, usually because Codex does not find `node`. Check `node --version` in the environment that starts Codex, then restart it.
- **Wrong package runs for bare `npx roblox-mcp`:** An unrelated npm package owns `roblox-mcp`. Always invoke `npx -p roblox-optimum roblox-mcp`.
- **A `.lua` file receives no findings:** The checker reads a `.lua` file only when its own source uses `game:GetService(`, `script.Parent`, `workspace`, or `Instance.new(`; project files beside it, such as `default.project.json`, do not count. Other `.lua` files are skipped with exit `0`. A `.luau` file needs no such marker.
- **Offline machines or air-gapped CI:** Export `ROBLOX_OPTIMUM_OFFLINE=1` to block every API dump fetch; `npx roblox-optimum sync` then keeps the cached data and exits `1`. Export `ROBLOX_OPTIMUM=off` to pause checks temporarily without uninstalling.
