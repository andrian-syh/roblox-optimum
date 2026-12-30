<div align="center">

<img src="assets/logo.svg" alt="Roblox Optimum logo" width="88" height="88">

# roblox-optimum

Roblox and Luau skills for AI coding agents, with checks that run on every script they write.

[![npm](https://img.shields.io/npm/v/roblox-optimum?color=CB3837&label=npm)](https://www.npmjs.com/package/roblox-optimum)
[![CI](https://github.com/andrian-syh/roblox-optimum/actions/workflows/ci.yml/badge.svg)](https://github.com/andrian-syh/roblox-optimum/actions/workflows/ci.yml)
[![license](https://img.shields.io/github/license/andrian-syh/roblox-optimum?color=blue)](LICENSE)

**[Install](#install) &middot; [What it does](#what-it-does) &middot; [Skills](#skills) &middot; [Checks](#checks) &middot; [Command line](#command-line) &middot; [Privacy and security](#privacy-and-security)**

</div>

Ask an agent for a shop and it may write this script. It runs in Studio, and it lets a player choose the price and lose their coins:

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

With roblox-optimum installed, the agent reads this right after it saves the file:

```text
Roblox standards check failed for src/Shop.server.luau:
  - Line 5: Unchecked client value: price comes from the client and is used as is. Look it up on the server, or check type and range first. [unchecked-client-value]
  - Line 9: PlayerRemoving save without BindToClose: a shutdown can end the server before the save finishes. Add game:BindToClose() and wait for every save. [playerremoving-save-without-bindtoclose]
  - Line 10: DataStore:SetAsync() on player data overwrites whatever another server saved. Use UpdateAsync(). [datastore-setasync-on-player-data]
  - Line 10: DataStore call without pcall: SetAsync() can fail, and the error stops this function. Wrap it in pcall and retry. [datastore-call-without-pcall]
```

The check never blocks an edit, and a clean script adds nothing to the conversation.

## Install

You need Node.js 22 or later. Run the commands for your agent:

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

Cursor, Cline, Windsurf, Gemini CLI, and Zed can use the skills and the MCP server without a plugin. The [install guide](INSTALL.md) covers them, along with updates, settings, and what each agent supports.

Then ask for what you want, in your own words: "add a daily reward", "coins reset when players rejoin", or "make me a game about running a noodle stall".

## What it does

1. **Picks the skill.** In a Roblox project, each session starts with a guide of about 150 tokens that tells the agent which skill fits which request.
2. **Checks each script.** After an edit on disk or through the Studio MCP server, the agent gets the line, the problem, and the replacement. New code also gets style notes, for example when a function has no types.
3. **Asks about open problems.** In Claude Code, Codex, and Antigravity, an agent that is about to finish with a serious problem in a file it changed is sent back once to fix it or tell you. The same happens once for style notes in a script it created.
4. **Guards Open Cloud.** A call that writes, publishes, or deletes needs your approval or is blocked. Codex cannot ask, so it only warns about a call that can be undone.

We compared Claude Code with and without the plugin on ten small tasks, two runs each. Work that saves items or sells coins passed 13 of 16 checks with the plugin and 9 of 16 without it. The other eight tasks came out about even, at 60 and 57 of 64, and a task took 36 seconds instead of 18. The [evaluation guide](evals/README.md#finished-work-with-and-without-the-plugin) has the method and all results.

## Skills

The plugin has 15 skills in 6 role packs. The agent opens them on its own, or you can call one by name: `/roblox-optimum:eng-luau` in Claude Code, `$roblox-optimum:eng-luau` in Codex, and `@eng-luau` in OpenCode.

| Pack | Skill | Use it for |
| :--- | :--- | :--- |
| `core` | `build-game` | A new game or a whole feature, from the idea to the release |
| | `studio-ops` | Studio MCP, Rojo, Argon, Azul, Script Sync, Open Cloud, and playtests |
| `engineering` | `eng-luau` | Writing and refactoring Luau |
| | `eng-review` | Reviewing code for exploits, leaks, and data loss, with a score |
| | `eng-debug` | Finding the cause of a bug before changing code |
| `art-3d-ugc` | `ugc-3d` | Models, avatar items, clothing, and generated meshes |
| | `art-world` | Maps, terrain, lighting, animation, effects, and sound |
| `ui-2d` | `ui-ux-design` | Screen layout and flow on phone, gamepad, PC, and TV |
| | `ui-ux-systems` | Building the interface, also from Figma or Google Stitch |
| | `art-2d` | Icons, thumbnails, and textures |
| `design-economy` | `design-systems` | Core loops, progression, and onboarding |
| | `economy-monetization` | Prices, passes, currencies, and paid-item rules |
| `growth-pm` | `growth-publishing` | Store page, age ratings, ads, and discovery |
| | `data-analytics` | Retention, funnels, and performance numbers |
| | `pm-production` | Release gates, QA, and incidents |

Two subagents keep large searches out of your conversation: `scout` finds code, and `auditor` reviews a whole project. Neither is meant to edit, and [Security and privacy](SECURITY.md#subagents) shows how each agent enforces that. [Role packs](docs/packs.md) explains how the skills hand work to each other.

The skills also cover the tools around Roblox, such as Figma, Blender, Meshy, and image generators: how to connect them, what they may cost or license, and what to check before an import. You bring the tool and its key. The plugin ships neither.

## Checks

The checks are fixed rules, so the same script always gets the same answer. They run on your computer, and agents reach them through the bundled MCP server:

| MCP tool | What it checks |
| :--- | :--- |
| `check_luau` | Purchases, saved data, client values, leaks, deprecated APIs, and script layout, with style notes for new code |
| `check_asset_spec` | Triangles, scale, textures, bones, and cages, from numbers the agent measured |
| `check_ui_spec` | Touch targets, contrast, text size, gamepad focus, and safe areas, from measured values |
| `classify_open_cloud_call` | Whether an Open Cloud call reads, writes, or cannot be undone |
| `explain_finding` | Why a rule exists and what to use instead |
| `get_standards` | The core rules and the list of packs |

A rule about a whole script stays silent when a helper or another file could make the code right, so a clean result does not prove that the game works. Play the change in Studio too. `studio-ops` guides the agent through that test, with two clients when a remote is involved.

## Command line

The Luau check also runs without an agent, for example in CI or a Git hook:

```bash
npx roblox-optimum --check src/
```

It exits with `0` when the code is clean, `1` when it has findings, and `2` when it cannot read a file. Add `--format json` or `--format sarif` for other tools. The install guide has a [pre-commit hook and a GitHub Actions example](INSTALL.md#git-hook-and-ci).

## Privacy and security

- The plugin has no telemetry, no account, and no server of its own. Your code stays between you and your agent.
- Its only network access is a daily download of public Roblox API and Luau version data from GitHub, which `ROBLOX_OPTIMUM_OFFLINE=1` turns off.
- The package has no npm dependencies and no install scripts, and npm releases carry a provenance statement.

[Security and privacy](SECURITY.md) lists what each part reads and stores, and how to report a vulnerability in private.

## Contributing

Read [Contributing](CONTRIBUTING.md) before a pull request, and the [Code of conduct](CODE_OF_CONDUCT.md) before you join in. [Architecture](docs/architecture.md) and [Governance](docs/governance.md) explain the code and the rules for content, and the [changelog](CHANGELOG.md) lists every release.

## License

[MIT](LICENSE)
