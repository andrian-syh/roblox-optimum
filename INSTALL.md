# Install guide

You need Node.js 22 or later on your `PATH`. Run `node --version` to check. You need Roblox Studio only when your agent works in it through the Studio MCP server.

## Choose your agent

Open the part for your agent. It covers how to install, update, and remove the plugin.

<details>
<summary><strong>Claude Code</strong></summary>

The plugin works in the command line, the desktop app, VS Code, and JetBrains. It needs Claude Code 2.1.295 or later.

### Install

```bash
claude plugin marketplace add andrian-syh/roblox-optimum
claude plugin install roblox-optimum@roblox-optimum
```

The plugin then works in all your projects. Add `--scope project` to share it with everyone who works on a repository, or `--scope local` to use it in that repository only for yourself.

To confirm the install, run `claude plugin list`. It shows `roblox-optimum@roblox-optimum` as enabled.

### Update

```bash
claude plugin marketplace update roblox-optimum
claude plugin update roblox-optimum@roblox-optimum
```

In sessions that are already open, run `/reload-plugins`.

### Remove

```bash
claude plugin uninstall roblox-optimum
claude plugin marketplace remove roblox-optimum
```

`claude plugin disable roblox-optimum` pauses the plugin and keeps its files.

### Notes

- **Settings:** open `/plugin`, select `roblox-optimum` under **Installed**, and choose **Configure options**. The options are listed under [Settings](#settings).
- **One role pack:** to install a single pack, name it, for example `claude plugin install roblox-optimum-engineering@roblox-optimum`. The packs are `core`, `engineering`, `art-3d-ugc`, `ui-2d`, `design-economy`, and `growth-pm`. A single pack brings skills and subagents, without the hooks and the MCP server.
- **Desktop app:** local and SSH sessions keep separate plugin folders, so install the plugin in every environment where you edit Roblox files. Desktop sessions in WSL load no plugins. Run `claude` inside WSL there.
- **Language server:** the plugin starts `luau-lsp` when that program is on your `PATH`.

</details>

<details>
<summary><strong>Google Antigravity</strong></summary>

The plugin works in the Antigravity app, the `agy` command line, and the editor extensions.

### Install

```bash
agy plugin install https://github.com/andrian-syh/roblox-optimum
```

You can also add this address in the app, under **Customizations > Marketplace**. To share the plugin with a team, clone this repository into `.agents/plugins/roblox-optimum` inside your project.

To confirm the install, run `agy plugin list --json`. It shows `roblox-optimum` as enabled.

### Update

Close the app and `agy hub`, because their MCP servers hold the plugin files open. Then run the install command again.

### Remove

```bash
agy plugin uninstall roblox-optimum
```

`agy plugin disable roblox-optimum` pauses the plugin and keeps its files.

### Connect Roblox Studio

Antigravity opens each MCP connection with a request that Roblox's `StudioMCP.exe` does not understand, so Studio closes the connection. The package includes a bridge that answers the request. Add it to `~/.gemini/config/mcp_config.json`:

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

The plugin works in the Codex command line and the desktop app. The notes below cover editor extensions and Codex Cloud.

### Install

```bash
codex plugin marketplace add andrian-syh/roblox-optimum
codex plugin add roblox-optimum@roblox-optimum
```

Codex runs the hooks of a plugin only after you trust them. Until then, neither the Luau check nor the Open Cloud gate works:

1. Open `/hooks` in the command line, or **Settings > Hooks** in the desktop app.
2. Review and trust the five hooks of `roblox-optimum`.
3. Start a new chat.

To confirm the install, run `codex plugin list`. In a new chat, `/mcp` shows the `roblox-optimum` server with eight tools.

### Add the subagents

A Codex plugin cannot bundle subagents, so copy them from the installed plugin:

```bash
mkdir -p ~/.codex/agents
cp ~/.codex/plugins/cache/roblox-optimum/roblox-optimum/*/.codex/agents/*.toml ~/.codex/agents/
```

To use them in one trusted project only, copy them into its `.codex/agents/` folder. Codex gives a subagent the same tools as your chat, and nothing but its instructions tells it not to write. When an audit must not change files, start Codex with `--sandbox read-only` and disconnect Roblox Studio.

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

- **Calls that cannot be undone:** a Codex hook cannot ask you a question, so the gate blocks such an Open Cloud call. If you want it, run it yourself.
- **Files written by a shell command:** the hook does not see these. Ask Codex to run `check_luau` on the file.
- **Skill descriptions:** Codex shows the model only the names of the skills. The skill guide at the start of a chat makes up for that. To show the descriptions as well, add this to `~/.codex/config.toml` and restart Codex:

  ```toml
  [features]
  omit_skill_descriptions = false
  ```

- **Editor extensions:** these load no plugins. Copy the folders in `skills/` to `.agents/skills/` in your project, and add the MCP server to `~/.codex/config.toml`:

  ```toml
  [mcp_servers.roblox-optimum]
  command = "npx"
  args = ["-y", "-p", "roblox-optimum", "roblox-mcp"]
  default_tools_approval_mode = "writes"
  ```

- **Codex Cloud:** only `AGENTS.md` and the skills in your repository work there, without the hooks and the MCP server.

</details>

<details>
<summary><strong>OpenCode V2</strong></summary>

The plugin works in the command line, the terminal interface, and the desktop app of OpenCode V2.

### Install

```bash
opencode plugin add roblox-optimum
```

Then add the MCP server to `~/.config/opencode/opencode.json`. Keep `codemode` off, so that the model can call `check_luau` directly:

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

- **Open a skill:** type `@eng-luau` or use the `/skills` dialog. The `/` menu does not list skills.
- **Your own versions:** a skill or subagent of yours with the same name replaces ours. If you copied `scout.md` or `auditor.md` into `~/.config/opencode/agents/` for an older release, delete those copies.

</details>

<details>
<summary><strong>Cursor, Cline, Windsurf, Gemini CLI, Zed, and other agents</strong></summary>

Any agent that reads `SKILL.md` files can use the skills:

```bash
npx skills add andrian-syh/roblox-optimum -g
```

For the checks, add an MCP server over stdio that runs `npx -y -p roblox-optimum roblox-mcp`. Without hooks, nothing runs on its own, so ask the agent to call `check_luau` on the scripts it writes.

To update, run `npx skills update -g`. To remove the skills, run `npx skills remove -g` and select them.

</details>

<details>
<summary><strong>Command line only, without an agent</strong></summary>

The Luau check needs neither an agent nor an install:

```bash
npx roblox-optimum --check src/
```

For a script with problems, it prints something like this:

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

The word in brackets is the name of the rule. To accept a finding on one line, add a comment with that name, for example `-- roblox-optimum: allow(wait)`. For other programs, print the result with `--format json` or `--format sarif`.

Agents refresh the Roblox API and Luau version data in the background about once a day. `npx roblox-optimum sync` does it at once.

</details>

## What each agent supports

| | Claude Code | Antigravity | Codex | OpenCode V2 |
| :--- | :--- | :--- | :--- | :--- |
| 15 skills and the skill guide | Yes | Yes | Yes | Yes |
| Luau check after an edit | Yes | Yes | Yes | Yes |
| Note to check parts and screens built in Studio | Yes | Yes | Yes | Yes |
| Reminder at the end of a turn | Serious findings, style of new scripts, unchecked parts and screens | All findings, style of new scripts, unchecked parts and screens | Serious findings, style of new scripts, unchecked parts and screens | No |
| Open Cloud call that can be undone | Asks | Asks every time | Warns | Asks |
| Open Cloud call that cannot be undone | Asks | Asks every time | Blocked | Blocked |
| Open Cloud call that is never allowed | Blocked | Blocked | Blocked | Blocked |
| `scout` and `auditor` subagents | Included | Included | Copy two files | Included |
| MCP server | Included | Included | Included | Add it to the config |

[Security and privacy](SECURITY.md#open-cloud-gate) shows which Open Cloud calls belong to each group.

## Settings

In Claude Code, you set the options of the plugin in `/plugin`. The other agents read `.roblox-optimum.json` at the root of your project, also when a session starts in a subfolder of the same Git repository:

```json
{
  "lintMode": "standard",
  "offlineMode": false,
  "openCloud": { "devUniverses": ["123456"] }
}
```

| Setting | Values | Effect |
| :--- | :--- | :--- |
| `lintMode` | `standard` (default), `hazards-only`, `off` | What the check reports after an edit. `hazards-only` leaves out section order and style notes, and `off` reports nothing. The Open Cloud gate stays on in every mode. |
| `offlineMode` | `false` (default), `true` | Stops the daily download of API data |
| `openCloud.devUniverses` | List of universe IDs | Names your test games, so that a question or warning says whether a call goes to a test game or a live one. Claude Code reads this setting from the file as well. |
| `supervision` | `bal` (default), `ask`, `go` | How often the agent asks before a decision. It works in Claude Code only, and you can set it for one task, as in `/roblox-optimum:eng-luau go`. |

These environment variables work in every agent and on the command line:

| Variable | Effect |
| :--- | :--- |
| `ROBLOX_OPTIMUM=off` | Turns off every hook, including the Open Cloud gate, and the command line check |
| `ROBLOX_OPTIMUM_OFFLINE=1` | Blocks every download |
| `ROBLOX_OPTIMUM_LINT_MODE` | Sets `lintMode` and overrides the project file |
| `ROBLOX_OPTIMUM_CACHE_DIR` | Moves the folder for downloaded API data |

## What happens in a session

1. In a Roblox project, the session starts with the skill guide, which takes about 150 tokens. The agent gets it again after its context is compacted. Antigravity does not report that, so there the guide returns every 50 model calls. In other projects, the plugin adds nothing.
2. When a request fits a skill, the agent opens it. It reads the longer reference pages only when it needs them.
3. The check runs after each edit of a `.luau` or `.lua` file, and after each `multi_edit` or `execute_luau` call in Studio. The agent sees findings for the whole script and style notes for the lines of that edit.
4. After the first call that builds parts in Studio, the agent gets one note to run `check_build` when it is done, and after the first that builds a screen, one to run `check_screen`. If it never does, the plugin reminds it once at the end of the turn. OpenCode gives the notes only. While `check_screen` measures, Studio shows your screens on phones, a tablet, and a TV for a few seconds, closed ones too, and then the view you had.
5. Before the agent ends its turn, the plugin looks again at the files it changed. It sends the agent back once for each file with a serious finding, and once for style notes in scripts the agent created. A finding is serious when it concerns a purchase, saved data, an unchecked client value, a leak, or a loop that freezes the server. Scripts edited in Studio are not checked again.

### Findings and style notes

A finding is a bug, a deprecated API, or sections in the wrong order, and it makes `--check` exit with `1`. A style note is advice for new code and never changes the exit code. The agent gets a note for:

- a function without documentation or types
- a comment inside a function
- missing or badly spaced section headers
- logic that names the entries of its own table, so that each new entry needs a second edit

The notes stay away from a project with a style of its own. When it has at least three scripts of more than 40 lines and none of them uses the section headers, a new script without headers gets no notes. To turn the notes off everywhere, set `lintMode` to `hazards-only`.

## Design and art tools

All of these tools are optional. The skills work with them through servers from the vendor or the community, so follow the linked setup page. Keep keys in the user settings of your agent or in an environment variable.

| Tool | Setup | Used by |
| :--- | :--- | :--- |
| Figma | [Figma MCP server](https://developers.figma.com/docs/figma-mcp-server/remote-server-installation/) | `art-2d`, `ui-ux-systems` |
| Canva | [Canva connector](https://claude.com/marketplace/plugins/canva-connector) | `art-2d` |
| Adobe | [Adobe connector](https://claude.com/marketplace/plugins/adobe-creativity) | `art-2d` |
| Illustrator (Beta) | [Server in the app](https://helpx.adobe.com/illustrator/desktop/connect-with-other-apps-and-tools/about-using-ai-tools-with-illustrator.html) | `art-2d` |
| Penpot | [Penpot MCP server](https://help.penpot.app/mcp/) | `art-2d`, `ui-ux-systems` |
| Google Stitch | [Command line](https://www.npmjs.com/package/@google/stitch), or [skills and MCP server](https://github.com/google-labs-code/stitch-skills) | `art-2d`, `ui-ux-systems` |
| Blender | [MCP for Blender](https://github.com/ahujasid/mcp-for-blender) | `ugc-3d` |
| Meshy | [Meshy MCP server](https://github.com/meshy-dev/meshy-mcp-server) | `ugc-3d` |

You can also work without a server. Export the file from the tool and give it to the agent.

## Git hook and CI

Save this as `.git/hooks/pre-commit` to check the scripts of each commit:

```bash
#!/bin/sh
git diff --cached --name-only --diff-filter=ACMR -z -- "*.luau" "*.lua" | xargs -0 -r npx roblox-optimum --check
```

Add these steps to a GitHub Actions job to see findings in the Security tab of your repository. The job needs the `security-events: write` permission:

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

**Codex hooks do nothing.** Open `/hooks` and trust the hooks of `roblox-optimum`. You have to do this again after each update.

**Codex reports `MCP startup failed`, or the hooks do nothing on Windows after you trusted them.** Update the plugin. Releases before 2.2.0 have both problems. If you added `[mcp_servers.roblox-optimum]` to `~/.codex/config.toml` as a workaround, remove it.

**Codex blocks every Open Cloud call with `PreToolUse hook failed`.** Codex cannot find `node`. Run `node --version` in the environment that starts Codex. Fix the `PATH` if the command fails, then restart Codex.

**Claude Code asks for permission before each skill.** Update the plugin. Releases before 2.2.0 have this problem.

**Antigravity does not connect to Roblox Studio.** Use the bridge described under "Connect Roblox Studio" in the Antigravity part of [Choose your agent](#choose-your-agent).

**`check_build` or `check_screen` says that nothing was checked.** The message names the reason. Open a place in Studio, and turn on **Assistant Settings > MCP Servers > Enable Studio as MCP server**. When several places are open, tell the agent which one you mean.

**`npx roblox-mcp` starts the wrong program.** That name belongs to another npm package. Run `npx -p roblox-optimum roblox-mcp`.

**A `.lua` file gets no findings.** Other programs use `.lua` too, so the check skips such a file unless it contains `game:GetService(`, `script.Parent`, `workspace`, or `Instance.new(`. A `.luau` file needs no such sign.

**A folder or a large file gets no findings.** The check skips files above 1 MiB and the folders `Packages`, `DevPackages`, `ServerPackages`, `_Index`, `node_modules`, and `dist`.
