<div align="center">

<img src="assets/logo.svg" alt="Roblox Optimum logo" width="88" height="88">

# roblox-optimum

Roblox and Luau skills for AI coding agents, with checks that run on every script they write.

[![npm](https://img.shields.io/npm/v/roblox-optimum?color=CB3837&label=npm)](https://www.npmjs.com/package/roblox-optimum)
[![CI](https://github.com/andrian-syh/roblox-optimum/actions/workflows/ci.yml/badge.svg)](https://github.com/andrian-syh/roblox-optimum/actions/workflows/ci.yml)
[![license](https://img.shields.io/github/license/andrian-syh/roblox-optimum?color=blue)](LICENSE)

**[Install](#install) &middot; [What it does](#what-it-does) &middot; [Skills](#skills) &middot; [Checks](#checks) &middot; [Command line](#command-line) &middot; [Privacy and security](#privacy-and-security)**

</div>

Ask an agent for a shop, and it may write the script below. It runs fine in Studio. In a live game, a player can set the price to zero, and coins can vanish when the server shuts down:

```lua
local Remotes = game.ReplicatedStorage.Remotes
local store = game:GetService("DataStoreService"):GetDataStore("Coins")

Remotes.BuyItem.OnServerEvent:Connect(function(player, itemName, price)
	player.leaderstats.Coins.Value -= price
	giveItem(player, itemName)
end)

game.Players.PlayerRemoving:Connect(function(player)
	store:SetAsync(player.UserId, player.leaderstats.Coins.Value)
end)
```

With roblox-optimum installed, the agent sees this as soon as it saves the file:

```text
Roblox standards check failed for src/Shop.server.luau:
  - Line 5: Unchecked client value: price comes from the client and is used as is. Look it up on the server, or check type and range first. [unchecked-client-value]
  - Line 9: PlayerRemoving save without BindToClose: a shutdown can end the server before the save finishes. Add game:BindToClose() and wait for every save. [playerremoving-save-without-bindtoclose]
  - Line 10: DataStore:SetAsync() on player data overwrites whatever another server saved. Use UpdateAsync() and read the stored value in its callback. [datastore-setasync-on-player-data]
  - Line 10: DataStore call without pcall: SetAsync() can fail, and the error stops this function. Wrap it in pcall and retry. [datastore-call-without-pcall]
```

The check reports and never blocks the edit. When a script is clean, the agent sees nothing.

## Install

You need Node.js 22 or later. Then run the commands for your agent:

```bash
# Claude Code
claude plugin marketplace add andrian-syh/roblox-optimum
claude plugin install roblox-optimum@roblox-optimum

# Google Antigravity
agy plugin install https://github.com/andrian-syh/roblox-optimum

# OpenAI Codex (then trust the hooks in /hooks)
codex plugin marketplace add andrian-syh/roblox-optimum
codex plugin add roblox-optimum@roblox-optimum

# OpenCode V2
opencode plugin add roblox-optimum
```

Cursor, Cline, Windsurf, Gemini CLI, and Zed have no plugin, but they can use the skills and the MCP server. The [install guide](INSTALL.md) shows how, and also covers updates, settings, and what each agent supports.

After that, ask in your own words: "add a daily reward", "coins reset when players rejoin", or "make me a game about running a noodle stall".

## What it does

1. **Picks the skill.** Each session in a Roblox project starts with a guide of about 150 tokens, so the agent knows which skill to open for your request.
2. **Checks each script.** After every edit, on disk or through the Studio MCP server, the agent gets the line, the problem, and what to use instead. New code also gets style notes, for example about a function without types.
3. **Checks what it builds.** In Studio, `check_build` finds parts that hang in the air, faces that flicker, and parts that fall when the game starts. `check_screen` measures the interface on phones, a tablet, and a TV, and finds buttons that overlap, text that does not fit, and pieces off the screen. For Blender, a script in the skill checks a model and draws it from four sides.
4. **Follows up before the agent stops.** When a file the agent changed still has a serious problem, the plugin sends it back once to fix the problem or tell you. The same happens once for style notes in scripts it created, and for parts or screens in Studio that it never checked. This works in Claude Code, Codex, and Antigravity.
5. **Guards Open Cloud.** A call that writes, publishes, or deletes waits for your approval or is blocked. Codex cannot ask you, so there a call that can be undone only gets a warning.

We gave Claude Code ten small tasks, twice with the plugin and twice without it. The plugin helped most where players can lose something: saving items and selling coins passed 13 of 16 checks with it and 9 of 16 without. The other eight tasks were about even, at 60 and 57 of 64. A task took 36 seconds with the plugin and 18 without. The [evaluation guide](evals/README.md#finished-work-with-and-without-the-plugin) has the method and all results.

We measured 3D work too, and [what went wrong there](evals/README.md#3d-work) led to the build and model checks. If a model, a build, or a screen still goes wrong, a [short report](https://github.com/andrian-syh/roblox-optimum/issues/new?template=bug_report.yml) with your request and a screenshot helps us most.

## Skills

The 15 skills come in 6 role packs. The agent opens the right one on its own. To pick one yourself, call it by name: `/roblox-optimum:eng-luau` in Claude Code, `$roblox-optimum:eng-luau` in Codex, and `@eng-luau` in OpenCode.

| Pack | Skill | Use it for |
| :--- | :--- | :--- |
| `core` | `build-game` | A new game or a whole feature, from the idea to the release |
| | `studio-ops` | Studio MCP, Rojo, Argon, Azul, Script Sync, Open Cloud, and playtests |
| `engineering` | `eng-luau` | Writing and refactoring Luau |
| | `eng-review` | Reviewing code for exploits, leaks, and data loss, with a score |
| | `eng-debug` | Finding the cause of a bug before changing code |
| `art-3d-ugc` | `ugc-3d` | Models, avatar items, clothing, and generated meshes |
| | `art-world` | Building with parts in Studio, maps, terrain, lighting, animation, effects, and sound |
| `ui-2d` | `ui-ux-design` | Screen layout and flow on phone, gamepad, PC, and TV |
| | `ui-ux-systems` | Building and checking the interface, also from Figma, Google Stitch, or design tokens |
| | `art-2d` | Icons, thumbnails, and textures |
| `design-economy` | `design-systems` | Core loops, progression, and onboarding |
| | `economy-monetization` | Prices, passes, currencies, and paid-item rules |
| `growth-pm` | `growth-publishing` | Store page, age ratings, ads, and discovery |
| | `data-analytics` | Retention, funnels, and performance numbers |
| | `pm-production` | Release gates, QA, and incidents |

Two subagents do the heavy reading outside your conversation. `scout` finds code, and `auditor` reviews a whole project. Both are meant to read and never to edit, and [Security and privacy](SECURITY.md#subagents) shows how firmly each agent enforces that. [Role packs](docs/packs.md) explains how the skills hand work to each other.

The skills also know the tools around Roblox, such as Figma, Blender, Meshy, and image generators. They explain how to connect a tool, what to know about its cost and license, and what to check before an import. You bring the tool and its key, because the plugin includes neither.

## Checks

Every check is a fixed rule that runs on your computer, so the same script always gets the same answer. Agents call the checks through the bundled MCP server:

| MCP tool | What it checks |
| :--- | :--- |
| `check_luau` | Purchases, saved data, client values, leaks, deprecated APIs, and script layout, with style notes for new code |
| `check_build` | Parts in the open Studio that hang in the air, flicker, fall, or lie in one place twice |
| `check_screen` | Screens in the open Studio, on phones, a tablet, and a TV: cut off, covered, overlapping, too small, or hard to read |
| `check_asset_spec` | Triangles, scale, textures, bones, and cages, from numbers the agent measured |
| `check_ui_spec` | Touch targets, contrast, text size, gamepad focus, and safe areas, from values in a plan |
| `classify_open_cloud_call` | Whether an Open Cloud call reads, writes, or cannot be undone |
| `explain_finding` | Why a rule exists and what to use instead |
| `get_standards` | The core rules, a model script, and the list of packs |

When a helper or another file could make the code right, a rule stays silent. A clean result therefore does not prove that the game works, so play the change in Studio as well. `studio-ops` guides the agent through that test, with two clients when a remote is involved.

## Command line

The Luau check also works without an agent, for example in CI or a Git hook:

```bash
npx roblox-optimum --check src/
```

The exit code is `0` for clean code, `1` for findings, and `2` for a wrong option or a file it cannot read. For other tools, add `--format json` or `--format sarif`. The install guide has a [pre-commit hook and a GitHub Actions example](INSTALL.md#git-hook-and-ci).

## Privacy and security

- There is no telemetry, no account, and no server behind the plugin. Your code stays between you and your agent.
- The plugin goes online for one thing, a daily download of public Roblox API and Luau version data from GitHub. `ROBLOX_OPTIMUM_OFFLINE=1` turns it off.
- The npm package has no dependencies and no install scripts, and each release carries a provenance statement.

[Security and privacy](SECURITY.md) lists what each part reads, sends, and stores, and how to report a vulnerability in private.

## Contributing

Pull requests are welcome. Start with [Contributing](CONTRIBUTING.md) and the [Code of conduct](CODE_OF_CONDUCT.md). [Architecture](docs/architecture.md) explains the code, [Governance](docs/governance.md) the rules for content, and the [changelog](CHANGELOG.md) lists every release.

## License

[MIT](LICENSE)
