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
- **Per-project settings (`.roblox-optimum.json`):** set `"lintMode"` (`"standard"`, `"hazards-only"`, or `"off"`), `"offlineMode": true`, or `"openCloud": { "devUniverses": ["123456"] }` in your workspace root; Open Cloud `PreToolUse` protection always stays active: every Tier W and Tier X write asks with `force_ask`, which an Always Allow grant cannot skip, and break-glass calls are denied.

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

Add the repository marketplace once, then install the unified bundle (all 14 skills, `hooks/codex-hooks.json`, and root stdio `mcp.json`):

```bash
codex plugin marketplace add andrian-syh/roblox-optimum
codex plugin add roblox-optimum@roblox-optimum
```

Review and trust the bundled hooks via `/hooks` in the CLI or **Review hooks** in Desktop App settings so `SessionStart`, `PreToolUse`, and `PostToolUse` run.

### Verify

```bash
codex plugin list --json
```

Expected output lists `roblox-optimum` enabled with `hooks/codex-hooks.json`, root `mcp.json`, and all 14 skills.

### Update

```bash
codex plugin marketplace upgrade roblox-optimum
```

### Uninstall or disable

```bash
codex plugin remove roblox-optimum@roblox-optimum
```

### Subagents, IDE extensions, and Cloud notes

- **Read-only subagents (`scout` and `auditor`):** Codex plugins do not bundle subagent roles yet. Copy `dist/codex/agents/scout.toml` and `dist/codex/agents/auditor.toml` (generated by `node scripts/build-packs.mjs`) into `~/.codex/agents/` or a trusted `.codex/agents/` folder; both disable `shell_tool` and `request_permissions_tool`.
- **IDE extensions (VS Code, Cursor, Windsurf, JetBrains, Xcode):** Extensions do not load plugins yet. Add the stdio server in `~/.codex/config.toml` and keep skills in `.agents/skills/`:

```toml
[mcp_servers.roblox-optimum]
command = "npx"
args = ["-y", "-p", "roblox-optimum", "roblox-mcp"]
default_tools_approval_mode = "writes"
```

- **Per-project settings (`.roblox-optimum.json`):** Set `"lintMode"` (`"standard"`, `"hazards-only"`, or `"off"`), `"offlineMode": true`, or `"openCloud": { "devUniverses": ["123456"] }` at the workspace root. Open Cloud `PreToolUse` denies irreversible Tier X and break-glass calls (`permissionDecision: "deny"`) because Codex does not support `"ask"` in `PreToolUse`, and emits warnings on reversible Tier W calls.
- **Codex Cloud:** Cloud containers run `AGENTS.md` and bundled skills, but do not run local command hooks or local stdio MCP servers.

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
- **Per-project settings (`.roblox-optimum.json`):** Set `"lintMode"` (`"standard"`, `"hazards-only"`, or `"off"`), `"offlineMode": true`, or `"openCloud": { "devUniverses": ["123456"] }` at the workspace root. `execute.before` blocks irreversible Tier X, break-glass `deny`, and internal errors fail-closed by throwing `Error`; `permission.evaluate` upgrades allowed Tier W calls carrying Open Cloud metadata to `ask`.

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

1. At startup, Claude Code, Antigravity, and Codex index compact metadata for the 14 `<domain>-<variant>` skills and silent `SessionStart` triggers a non-blocking currency-cache check (`0` context tokens).
2. Full `SKILL.md` guides and `references/` load on demand when you ask for a role workflow or invoke a skill directly (`/roblox-optimum:eng-luau`, `/ugc-3d`).
3. When local disk or Studio MCP (`multi_edit`, `execute_luau`) code is written, `PostToolUse` runs the Luau checker, staying silent (`0` tokens) on clean edits and reporting findings with line numbers when violations appear.
4. For hosts using only core skills upfront, `roblox-mcp` serves inactive packs on demand via SEP-2640 (`skills/list` and `skills/get`).

## Troubleshooting

- **`claude plugin validate . --strict` warns on `CLAUDE.local.md`:** A local untracked `CLAUDE.local.md` in a checkout triggers a `--strict` warning. Remove or move it outside the plugin directory when testing strict marketplace validation.
- **Antigravity fails to connect to `Roblox_Studio`:** Native `StudioMCP.exe` exits when receiving `server/discover`. Switch `~/.gemini/config/mcp_config.json` to `roblox-studio-mcp-antigravity` as shown in the Antigravity section above.
- **Wrong package runs for bare `npx roblox-mcp`:** An unrelated npm package owns `roblox-mcp`. Always invoke `npx -p roblox-optimum roblox-mcp`.
- **A `.lua` file receives no findings:** The checker reads a `.lua` file only when its own source uses `game:GetService(`, `script.Parent`, `workspace`, or `Instance.new(`; project files beside it, such as `default.project.json`, do not count. Other `.lua` files are skipped with exit `0`. A `.luau` file needs no such marker.
- **Offline machines or air-gapped CI:** Export `ROBLOX_OPTIMUM_OFFLINE=1` to block every API dump fetch; `npx roblox-optimum sync` then keeps the cached data and exits `1`. Export `ROBLOX_OPTIMUM=off` to pause checks temporarily without uninstalling.
