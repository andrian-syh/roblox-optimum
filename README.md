<div align="center">

<img src="assets/logo.svg" alt="Roblox Optimum logo" width="88" height="88">

# roblox-optimum

Roblox and Luau standards for AI agents, paired with deterministic multi-domain validators.

[![npm](https://img.shields.io/npm/v/roblox-optimum?color=CB3837&label=npm)](https://www.npmjs.com/package/roblox-optimum)
[![CI](https://github.com/andrian-syh/roblox-optimum/actions/workflows/ci.yml/badge.svg)](https://github.com/andrian-syh/roblox-optimum/actions/workflows/ci.yml)
[![license](https://img.shields.io/github/license/andrian-syh/roblox-optimum?color=blue)](LICENSE)

<table>
<tr>
<td align="center" width="25%"><h3>Zero runtime deps</h3>Node.js 22+ built-ins only<br><sub>Clean supply chain; zero install scripts</sub></td>
<td align="center" width="25%"><h3>6 role packs</h3>15 <code>&lt;domain&gt;-&lt;variant&gt;</code> skills<br><sub>Plus 2 subagents that only read (<code>scout</code>, <code>auditor</code>)</sub></td>
<td align="center" width="25%"><h3>3 static validators</h3>Luau, 3D/UGC, and UI/WCAG<br><sub>Paired with Open Cloud Tier R/W/X/deny gate</sub></td>
<td align="center" width="25%"><h3>Tier-1 parity</h3>Claude Code, Antigravity, Codex, OpenCode<br><sub>Plus portable <code>agent-plugins.org</code> &amp; <code>AGENTS.md</code></sub></td>
</tr>
</table>

**[Before and after](#before-and-after) &middot; [Install](#install) &middot; [Six role packs](#six-role-packs-one-install) &middot; [Design tools](#works-with-your-design-and-art-tools) &middot; [Validators and MCP](#deterministic-validators-and-mcp) &middot; [Commands](#commands) &middot; [Privacy and security](#privacy-and-security)**

</div>

## Before and after

Without deterministic hooks and role skills, agents fall back to deprecated Roblox globals, leave client-trusted remotes unvalidated, or leak connections across sessions.

<table>
<tr>
<th width="50%">Without roblox-optimum</th>
<th width="50%">With roblox-optimum</th>
</tr>
<tr>
<td valign="top">

```lua
-- Deprecated globals, client trusts price, leaked signal
local Rep = game.ReplicatedStorage
Rep.BuyItem.OnServerEvent:connect(function(plr, item, price)
    plr.leaderstats.Cash.Value -= price
    wait(1)
    grantItem(plr, item)
end)
```

</td>
<td valign="top">

```lua
-- // VARIABLES // --
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Catalog = require(ReplicatedStorage.Shared.Catalog)
local ShopCleanup = require(ReplicatedStorage.Shared.Trove).new()
local BuyItemRemote = ReplicatedStorage.Remotes.BuyItem


-- // FUNCTIONS // --
--[[ Validates a client purchase request on the server before granting an item. ]]
local function handleBuyRequest(player: Player, itemId: unknown)
	if typeof(itemId) ~= "string" then
		return
	end
	local item = Catalog.get(itemId)
	if not item then
		return
	end
	InventoryService.purchase(player, item.id, item.price)
end


-- // INITIALIZATION // --
ShopCleanup:Add(BuyItemRemote.OnServerEvent:Connect(handleBuyRequest))
```

</td>
</tr>
</table>

In a Roblox project, each session starts with a guide of about 150 tokens that names the skill for each kind of request. Clean edits add nothing (`0` tokens on pass). An agent that wants to finish with a serious problem in a file it changed is sent back once. Violations return findings with line numbers and replacements after local disk edits and Studio MCP (`multi_edit` / `execute_luau`) calls.

## Install

Prerequisite: Node.js 22 or later (`node --version`). Choose your Tier-1 harness or run the CLI directly:

```bash
# Claude Code (CLI, Desktop, VS Code, JetBrains)
claude plugin marketplace add andrian-syh/roblox-optimum
claude plugin install roblox-optimum@roblox-optimum

# Google Antigravity (App 2.0, agy CLI, Extensions, IDE)
agy plugin install https://github.com/andrian-syh/roblox-optimum

# OpenAI Codex (CLI and Desktop App); trust the hooks in /hooks afterwards
codex plugin marketplace add andrian-syh/roblox-optimum
codex plugin add roblox-optimum@roblox-optimum

# OpenCode V2 (CLI, TUI, and Desktop)
opencode plugin add roblox-optimum

# Direct CLI check in any Roblox repository
npx roblox-optimum --check src/
```

[INSTALL.md](INSTALL.md) covers verification, updates, settings, and the limits of each host.

Expected CLI output when findings exist (exits `0` when clean, exits `1` when findings exist):

```text
Roblox standards check failed for src/CoinService.luau:
  - Line 5: :connect() is deprecated. Use :Connect(). [connect]
  - Line 6: wait() is deprecated. Use task.wait(). [wait]

Standards: https://github.com/andrian-syh/roblox-optimum
```

<details>
<summary><strong>Other ways in</strong></summary>

- Install the unified `roblox-optimum` bundle for all 15 skills, 2 subagents, hooks, and MCP validators, or install a single role pack (with `roblox-optimum-core` via `dependencies`): `claude plugin install roblox-optimum-engineering@roblox-optimum`.
- Portable Tier-2 hosts (Cline, Cursor, Windsurf, Gemini CLI, Zed) read root `AGENTS.md`, `plugin.json`, `mcp.json`, or load skills via `npx skills add andrian-syh/roblox-optimum -g`.
- Antigravity Studio MCP setup, `.lsp.json` (`luau-lsp`), `userConfig` (`supervision`, `lintMode`, `offlineMode`), upgrades, and uninstall commands are in [INSTALL.md](INSTALL.md).

</details>

## Six role packs, one install

Every pack groups 1 to 3 focused skills under the unified `roblox-optimum:` namespace, each ending with a connected-skills table for cross-discipline hand-offs.

| Pack | Skills and subagents | Covered disciplines | Primary workflows |
| :--- | :--- | :--- | :--- |
| `core` | `build-game`, `studio-ops`, subagent `scout` | All roles | From idea to release across disciplines, Studio MCP safety, Rojo/Argon/Azul/Script Sync, Open Cloud tiers and workflows, multi-client playtests |
| `engineering` | `eng-luau`, `eng-review`, `eng-debug`, subagent `auditor` | Programming, QA, Tech Architecture | Luau architecture, 4 currency shards (`< 15 KB` each), exploit review scorecard, state debugging |
| `art-3d-ugc` | `ugc-3d`, `art-world` | 3D Art, UGC, World, Anim, VFX, Audio | Style recipes, meshes and materials, 4,000-tri accessories, clothing cages, terrain and lighting, `check_asset_spec` |
| `ui-2d` | `ui-ux-design`, `ui-ux-systems`, `art-2d` | UI/UX, 2D Art, Localization, A11y | User flows, responsive HUDs, WCAG contrast, `StyleSheet` tokens, sprites and icons, CTR thumbnails, `check_ui_spec` |
| `design-economy` | `design-systems`, `economy-monetization` | Game Design, Economy, Compliance | Core loops, retention arcs, sink and faucet math, pass free trials, `PolicyService` compliance |
| `growth-pm` | `growth-publishing`, `data-analytics`, `pm-production` | Publishing, Marketing, Analytics, PM | Discovery metrics (QPTR/CTR), Ads ROI, Open Cloud funnel diagnosis, G0 to G3 stage gates |

Read [Role packs](docs/packs.md) for boundaries, trigger scopes, and cross-role routing.

## Works with your design and art tools

Agents can use the tools a team already has. Skills cover the connection, the limits, the licence questions, and the checks every file passes before it reaches Roblox.

| Work | Tools | What the skill adds |
| :--- | :--- | :--- |
| UI and 2D design | Figma, Canva, Adobe, Affinity, Penpot, Aseprite | Reads tokens and layout, exports only the art the engine cannot draw, and rebuilds the screen as native Roblox UI |
| Generated screens and images | Google Stitch, Gemini, OpenAI, Ideogram, Recraft | Turns generated HTML into a blueprint, asks for real transparency, and settles cost and licence first |
| 3D modeling | Blender, Maya, Substance 3D Painter, Blockbench | Exports to Roblox limits and measures every mesh |
| Generated meshes | Meshy, Tripo, Rodin, Roblox generators | Caps the face count in the request and repairs the result |

The plugin bundles none of these tools and stores none of their keys. Setup is in [INSTALL.md](INSTALL.md#design-and-art-tool-servers).

## Deterministic validators and MCP

`scripts/roblox-mcp.mjs` (`roblox-mcp`) implements Dual-Era stdio MCP (`2026-07-28` `server/discover` and `2025-11-25` `initialize`), deterministic `tools/list`, `_meta["anthropic/alwaysLoad"]: true` and Antigravity `eager: true` on `check_luau`, SEP-2640 `io.modelcontextprotocol/skills` (`skills/list` with SHA-256 digests and `skills/get`), and SEP-1865 `ui://roblox-optimum/inspector.html` (`aux_pane` and `global` sidebar entrypoints on `get_standards`).

| Tool or feature | Input | Purpose |
| :--- | :--- | :--- |
| `check_luau` | Luau source + file path | Purchases that vanish, lost player data, unchecked client values, leaks, deprecated APIs, runtime hazards, wrong-side members, section layout |
| `check_asset_spec` | Measured asset metadata (JSON) | Triangle caps for accessories, meshes, and body parts, `1 unit = 1 stud` scale, texture budgets, one material and UV set, bone influences, open edges, OpenGL normals, cages, FACS poses |
| `check_ui_spec` | Measured UI values (JSON) | Touch targets (44 px floor), WCAG and XAG contrast, text size and scaling, `AutoLocalize`, gamepad focus, `ScreenInsets`, world UI distance, Reduce Motion |
| `classify_open_cloud_call` | HTTP method + endpoint, optional project folder | Offline Tier `R` / `W` / `X` / `deny` check with `.roblox-optimum.json` dev-universe check |
| `explain_finding` | Finding rule slug | Concise remediation guidance and non-deprecated replacement |
| `get_standards` | Optional topic | Session invariant summary plus structured App 2.0 `aux_pane` and `global` inspector UI |

**Scope:** The validators read syntax, API currency, asset budgets, UI accessibility values, and Open Cloud paths offline. Runtime behavior is proven in Roblox Studio, and `studio-ops` guides that multi-client playtest.

## Commands

Terminal CLI (`npx roblox-optimum` or `node scripts/roblox-optimum.mjs`):

```bash
npx roblox-optimum --check <path...>            # Static Luau check (text, --format json, --format sarif)
npx roblox-optimum sync                         # Refresh local Roblox API dump and Luau currency cache
node scripts/build-packs.mjs                    # Compile packs and manifests into dist/
```

In-session slash skills (in Codex, type `$` instead of `/`): `/roblox-optimum:build-game`, `/roblox-optimum:eng-luau`, `/roblox-optimum:eng-review`, `/roblox-optimum:eng-debug`, `/roblox-optimum:studio-ops`, `/roblox-optimum:ugc-3d`, `/roblox-optimum:art-world`, `/roblox-optimum:ui-ux-design`, `/roblox-optimum:ui-ux-systems`, `/roblox-optimum:art-2d`, `/roblox-optimum:design-systems`, `/roblox-optimum:economy-monetization`, `/roblox-optimum:growth-publishing`, `/roblox-optimum:data-analytics`, `/roblox-optimum:pm-production`, plus the subagents `roblox-optimum:scout` and `roblox-optimum:auditor`.

## Privacy and security

- **Local-first and zero telemetry:** `roblox-optimum` sends zero analytics or prompt telemetry and runs no remote backend servers.
- **Optional currency sync:** `sync` and `SessionStart` read public GitHub API dump and Luau release feeds with a 5-second timeout; set `ROBLOX_OPTIMUM_OFFLINE=1` to block both.
- **Open Cloud firewall:** `PreToolUse` hooks and `roblox-studio-mcp-antigravity` block `deny`-tier Open Cloud endpoints and ask before writes. Codex cannot ask, so there the hook warns on reversible writes and denies irreversible ones.
- **Zero dependencies:** Ships Node.js 22+ built-ins only with npm provenance attestation on release. Read [SECURITY.md](SECURITY.md) for data-flow details and vulnerability reporting.

## Documentation and contributing

[Install guide](INSTALL.md) &middot; [Architecture](docs/architecture.md) &middot; [Governance](docs/governance.md) &middot; [Role packs](docs/packs.md) &middot; [Contributing](CONTRIBUTING.md) &middot; [Code of conduct](CODE_OF_CONDUCT.md) &middot; [Security](SECURITY.md) &middot; [Changelog](CHANGELOG.md)

## License

[MIT](LICENSE)
