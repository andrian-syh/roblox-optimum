# Install guide

You need Node.js 22 or later on your `PATH`. Check it with `node --version`. Roblox Studio is only needed when your agent works in Studio through the Studio MCP server.

## Choose your agent

Open the one you use. Each part covers the install, updates, and removal.

<details>
<summary><strong>Claude Code</strong></summary>

The plugin works in the command line, the desktop app, VS Code, and JetBrains. It needs Claude Code 2.1.295 or later.

### Install

```bash
claude plugin marketplace add andrian-syh/roblox-optimum
claude plugin install roblox-optimum@roblox-optimum
```

Add `--scope project` to share the plugin with everyone who works on the repository, or `--scope local` to use it only there yourself.

To confirm the install, run `claude plugin list`. It shows `roblox-optimum@roblox-optimum` as enabled.

### Update

```bash
claude plugin marketplace update roblox-optimum
claude plugin update roblox-optimum@roblox-optimum
```

Run `/reload-plugins` in sessions that are already open.

### Remove

```bash
claude plugin uninstall roblox-optimum
claude plugin marketplace remove roblox-optimum
```

`claude plugin disable roblox-optimum` pauses the plugin and keeps its files.

### Notes

- **Settings:** open `/plugin`, select `roblox-optimum` under **Installed**, and choose **Configure options**. The options are listed under [Settings](#settings).
- **One role pack:** you can install a single pack, for example `claude plugin install roblox-optimum-engineering@roblox-optimum`. The packs are `core`, `engineering`, `art-3d-ugc`, `ui-2d`, `design-economy`, and `growth-pm`. A single pack has skills and subagents but no hooks and no MCP server.
- **Desktop app:** install the plugin in every environment where you edit Roblox files, because local and SSH sessions keep separate plugin folders. Desktop sessions in WSL load no plugins, so run `claude` inside WSL instead.
- **Language server:** the plugin starts `luau-lsp` when that program is on your `PATH`.

</details>

<details>
<summary><strong>Google Antigravity</strong></summary>

The plugin works in the Antigravity app, the `agy` command line, and the editor extensions.

### Install

```bash
agy plugin install https://github.com/andrian-syh/roblox-optimum
```

In the app, you can add the same address under **Customizations > Marketplace**. To share the plugin with a team, clone this repository into `.agents/plugins/roblox-optimum` inside your project.

To confirm the install, run `agy plugin list --json`. It shows `roblox-optimum` as enabled.

### Update

Close the app and `agy hub` first, because their MCP servers hold the plugin files open. Then run the install command again.

### Remove

```bash
agy plugin uninstall roblox-optimum
```

`agy plugin disable roblox-optimum` pauses the plugin and keeps its files.

### Connect Roblox Studio

Antigravity opens each MCP connection with a request that Roblox's `StudioMCP.exe` does not understand, and Studio then closes the connection. The package has a bridge that answers this request. Add it to `~/.gemini/config/mcp_config.json`:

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

The plugin works in the Codex command line and the desktop app. For editor extensions and Codex Cloud, see the notes below.

### Install

```bash
codex plugin marketplace add andrian-syh/roblox-optimum
codex plugin add roblox-optimum@roblox-optimum
```

Codex ignores the hooks of a plugin until you trust them, so without this step neither the Luau check nor the Open Cloud gate runs:

1. Open `/hooks` in the command line, or **Settings > Hooks** in the desktop app.
2. Review and trust the five hooks of `roblox-optimum`.
3. Start a new chat.

To confirm the install, run `codex plugin list`. In a new chat, `/mcp` shows the `roblox-optimum` server with six tools.

### Add the subagents

A Codex plugin cannot bundle subagents, so copy them from the installed plugin:

```bash
mkdir -p ~/.codex/agents
cp ~/.codex/plugins/cache/roblox-optimum/roblox-optimum/*/.codex/agents/*.toml ~/.codex/agents/
```

Copy them into `.codex/agents/` of a trusted project instead to use them only there. Codex gives a subagent the same tools as your chat, and only its instructions tell it not to write. For an audit that must not change files, start Codex with `--sandbox read-only` and disconnect Roblox Studio.

### Update

```bash
codex plugin marketplace upgrade roblox-optimum
```

Afterwards, trust the hooks again and copy the subagents again.

### Remove

```bash
codex plugin remove roblox-optimum@roblox-optimum
codex plugin marketplace remove roblox-optimum
```

To pause the plugin, set `enabled = false` under `[plugins."roblox-optimum@roblox-optimum"]` in `~/.codex/config.toml`. Delete the two files in `~/.codex/agents/` yourself.

### Notes

- **Calls that cannot be undone:** a Codex hook cannot ask you a question, so the gate blocks such an Open Cloud call. Run it yourself when you want it.
- **Files written by a shell command:** the hook does not see them. Ask Codex to run `check_luau` on the file.
- **Skill descriptions:** Codex shows the model only the names of skills, and the skill guide at the start of a chat fills that gap. To show the descriptions as well, add this to `~/.codex/config.toml` and restart Codex:

  ```toml
  [features]
  omit_skill_descriptions = false
  ```

- **Editor extensions:** they load no plugins. Copy the folders in `skills/` to `.agents/skills/` in your project, and add the MCP server to `~/.codex/config.toml`:

  ```toml
  [mcp_servers.roblox-optimum]
  command = "npx"
  args = ["-y", "-p", "roblox-optimum", "roblox-mcp"]
  default_tools_approval_mode = "writes"
  ```

- **Codex Cloud:** it reads `AGENTS.md` and the skills in your repository, and runs neither the hooks nor the MCP server.

</details>

<details>
<summary><strong>OpenCode V2</strong></summary>

The plugin works in the command line, the terminal interface, and the desktop app of OpenCode V2.

### Install

```bash
opencode plugin add roblox-optimum
```

Then add the MCP server to `~/.config/opencode/opencode.json`. With `codemode` off, the model can call `check_luau` directly:

```json
{
  "mcp": {
    "servers": {
      "ro": {
        "type": "local",
        "command": ["npx", "-y", "-p", "roblox-optimum", "roblox-mcp"],
        "codemode": false
      }
    }
  }
}
```

To confirm the install, run `opencode plugin list`. It shows `roblox-optimum`.

### Update

```bash
opencode plugin update roblox-optimum
```

Restart open sessions afterwards.

### Remove

```bash
opencode plugin remove roblox-optimum
```

Delete the `ro` entry from `opencode.json` as well.

### Notes

- **Open a skill:** type `@eng-luau`, or use the `/skills` dialog. Skills do not appear in the `/` menu.
- **Your own versions:** a skill or subagent you define under the same name replaces ours. If you copied `scout.md` or `auditor.md` into `~/.config/opencode/agents/` for an older release, delete those copies.

</details>

<details>
<summary><strong>Cursor, Cline, Windsurf, Gemini CLI, Zed, and other agents</strong></summary>

Cursor, Cline, Windsurf, Gemini CLI, Zed, and other agents that read `SKILL.md` files can use the skills:

```bash
npx skills add andrian-syh/roblox-optimum -g
```

For the checks, add an MCP server over stdio that runs `npx -y -p roblox-optimum roblox-mcp`. These agents get no hooks, so ask the agent to run `check_luau` on the scripts it writes.

Update with `npx skills update -g`. To remove the skills, run `npx skills remove -g` and select them.

</details>

<details>
<summary><strong>Command line only, without an agent</strong></summary>

The Luau check needs no agent and no install:

```bash
npx roblox-optimum --check src/
```

A script with problems gives output like this:

```text
Roblox standards check failed for src/CoinService.luau:
  - Line 5: :connect() is deprecated. Use :Connect(). [connect]
  - Line 6: wait() is deprecated. Use task.wait(). [wait]

Standards: https://github.com/andrian-syh/roblox-optimum
```

| Exit code | Meaning |
| :--- | :--- |
| `0` | No findings |
| `1` | At least one finding |
| `2` | A wrong option, or a file that cannot be read |

`--format json` and `--format sarif` print the result for other programs. The word in brackets names the rule. To accept a finding on one line, add a comment with that name, for example `-- roblox-optimum: allow(wait)`.

`npx roblox-optimum sync` downloads the current Roblox API and Luau version data at once. Agents do this in the background about once a day.

</details>

## What each agent supports

| | Claude Code | Antigravity | Codex | OpenCode V2 |
| :--- | :--- | :--- | :--- | :--- |
| 15 skills and the skill guide | Yes | Yes | Yes | Yes |
| Luau check after an edit | Yes | Yes | Yes | Yes |
| Reminder at the end of a turn | Serious findings, style of new scripts | All findings, style of new scripts | Serious findings, style of new scripts | No |
| Open Cloud call that can be undone | Asks | Asks every time | Warns | Asks |
| Open Cloud call that cannot be undone | Asks | Asks every time | Blocked | Blocked |
| Open Cloud call that is never allowed | Blocked | Blocked | Blocked | Blocked |
| `scout` and `auditor` subagents | Included | Included | Copy two files | Included |
| MCP server | Included | Included | Included | Add it to the config |

[Security and privacy](SECURITY.md#open-cloud-gate) lists which Open Cloud calls fall in each group.

## Settings

Claude Code has its own options for the plugin. The other agents read `.roblox-optimum.json` at the root of your project, also when a session starts in a subfolder of the same Git repository:

```json
{
  "lintMode": "standard",
  "offlineMode": false,
  "openCloud": { "devUniverses": ["123456"] }
}
```

| Setting | Values | Effect |
| :--- | :--- | :--- |
| `lintMode` | `standard` (default), `hazards-only`, `off` | What the check after an edit reports. `hazards-only` leaves out section order and style notes. The Open Cloud gate stays on in every mode. |
| `offlineMode` | `false` (default), `true` | Stops the daily download of API data |
| `openCloud.devUniverses` | List of universe IDs | Names your test games, so a warning says whether a call goes to a test game or a live one. Claude Code reads this setting from the file too. |
| `supervision` | `bal` (default), `ask`, `go` | Claude Code only. How often the agent asks before a decision. You can also set it for one task, as in `/roblox-optimum:eng-luau go`. |

These environment variables work in every agent and on the command line:

| Variable | Effect |
| :--- | :--- |
| `ROBLOX_OPTIMUM=off` | Turns off every hook, including the Open Cloud gate, and the command line check |
| `ROBLOX_OPTIMUM_OFFLINE=1` | Blocks every download |
| `ROBLOX_OPTIMUM_LINT_MODE` | Sets `lintMode` and overrides the project file |
| `ROBLOX_OPTIMUM_CACHE_DIR` | Moves the folder for downloaded API data |

## What happens in a session

1. In a Roblox project, the session starts with the skill guide of about 150 tokens. The agent gets it again after its context is compacted. Antigravity does not report a compaction, so there it returns every 50 model calls. Other projects get nothing.
2. The agent opens a skill when a request fits, and reads the longer reference pages only when it needs them.
3. After each edit of a `.luau` or `.lua` file, and after each `multi_edit` or `execute_luau` call in Studio, the check runs. The agent sees the findings of the whole script, and style notes about the lines of that edit.
4. At the end of a turn, the plugin looks again at the files the agent changed. It sends the agent back once for each file with a serious finding, and once for the scripts the agent created that still have style notes. Serious means a purchase, saved data, an unchecked client value, a leak, or a loop that freezes the server. Scripts edited in Studio are not part of this last step.

### Findings and style notes

A finding names a bug, a deprecated API, or sections in the wrong order, and makes `--check` exit with `1`. A style note is advice for new code and never changes the exit code. There are notes for:

- a function without documentation or types
- a comment inside a function
- missing or badly spaced section headers
- logic that names the entries of its own table, so that each new entry needs a second edit

A project with its own style is left alone: when it has at least three scripts of more than 40 lines and none uses the section headers, a new script without them gets no notes. To turn the notes off, set `lintMode` to `hazards-only`.

## Design and art tools

The skills can work with these tools through servers from their vendors. All of them are optional. Follow the setup page of the vendor, and keep keys in the user settings of your agent or in an environment variable.

| Tool | Setup | Used by |
| :--- | :--- | :--- |
| Figma | [Figma MCP server](https://developers.figma.com/docs/figma-mcp-server/remote-server-installation/) | `art-2d`, `ui-ux-systems` |
| Canva | [Canva connector](https://claude.com/marketplace/plugins/canva-connector) | `art-2d` |
| Adobe | [Adobe connector](https://claude.com/marketplace/plugins/adobe-creativity) | `art-2d` |
| Penpot | [Penpot MCP server](https://help.penpot.app/mcp/) | `art-2d`, `ui-ux-systems` |
| Google Stitch | [Stitch skills and MCP server](https://github.com/google-labs-code/stitch-skills) | `art-2d`, `ui-ux-systems` |
| Blender | [MCP for Blender](https://github.com/ahujasid/mcp-for-blender) | `ugc-3d` |
| Meshy | [Meshy MCP server](https://github.com/meshy-dev/meshy-mcp-server) | `ugc-3d` |

Without a server, export the file from the tool and give it to the agent.

## Git hook and CI

This `.git/hooks/pre-commit` file checks the scripts of each commit:

```bash
#!/bin/sh
git diff --cached --name-only --diff-filter=ACMR -z -- "*.luau" "*.lua" | xargs -0 -r npx roblox-optimum --check
```

These steps show findings in the Security tab of a GitHub repository. The job needs the `security-events: write` permission:

```yaml
- name: Check Luau standards
  run: npx roblox-optimum --check --format sarif src/ > roblox-optimum.sarif
- name: Upload SARIF results
  if: always()
  uses: github/codeql-action/upload-sarif@v4
  with:
    sarif_file: roblox-optimum.sarif
```

## Troubleshooting

**Codex hooks do nothing.** Open `/hooks` and trust the hooks of `roblox-optimum`. An update makes them untrusted again.

**Codex reports `MCP startup failed`, or the hooks do nothing on Windows after you trusted them.** Update the plugin, because releases before 2.2.0 have both problems. If you added `[mcp_servers.roblox-optimum]` to `~/.codex/config.toml` as a workaround for the plugin, remove it.

**Codex blocks every Open Cloud call with `PreToolUse hook failed`.** Codex cannot find `node`. Run `node --version` in the environment that starts Codex, fix the `PATH`, and restart Codex.

**Claude Code asks for permission before each skill.** Update the plugin. Releases before 2.2.0 cause this.

**Antigravity does not connect to Roblox Studio.** Use the bridge described under "Connect Roblox Studio" in the Antigravity part of [Choose your agent](#choose-your-agent).

**`npx roblox-mcp` starts the wrong program.** Another npm package has that name. Run `npx -p roblox-optimum roblox-mcp`.

**A `.lua` file gets no findings.** Other programs use `.lua` too, so the check reads such a file only when it contains `game:GetService(`, `script.Parent`, `workspace`, or `Instance.new(`. A `.luau` file is always checked.

**A folder or a large file gets no findings.** The check skips `Packages`, `DevPackages`, `ServerPackages`, `_Index`, `node_modules`, and `dist`, and files above 1 MiB.
