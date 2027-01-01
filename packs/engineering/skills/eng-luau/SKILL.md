---
name: eng-luau
description: "Roblox and Luau coding standards for writing or refactoring gameplay code (Script, LocalScript, ModuleScript), networking, DataStores, ProfileStore, and UI logic. Enforces VARIABLES/FUNCTIONS/INITIALIZATION layout, server authority, cleanup, and modern task APIs."
license: MIT
compatibility: "Roblox Studio, Rojo, Argon, Azul, Wally, ProfileStore, Trove, Knit, Fusion"
metadata:
  version: "2.2.2"
  pack: "engineering"
argument-hint: "[ask|bal|go] [task]"
---

# Roblox Luau engineering standards

Framework-agnostic standards for writing correct, server-authoritative, leak-free, and resource-frugal Luau. These rules govern how each script is written without imposing a folder hierarchy.

Goal order: correct, secure (server-authoritative), efficient (CPU, memory, network), readable, consistent.

## Session invariants (must survive compaction)

Carry the full card below verbatim into any summary, handoff, or task note, and re-read it whenever it falls out of context:

```text
ROBLOX LUAU SKILL - INVARIANT CARD
1  Three sections, this order:
   -- // VARIABLES // --   Services > Modules > Objects > Configuration > State Management
   -- // FUNCTIONS // --   definitions only (ModuleScript: Private before Public)
   -- // INITIALIZATION // --   everything that runs
   Omit a section that would be empty. Never write a placeholder header.
2  Documentation Comments (Luau Comments) - default style, adapts to the project.
   Default block: --[[ ]] above the function, desc > @param > @return.
   Moonwave --[=[ ]=] or --- is equally correct when that is the project's style.
   - Desc <= 3 lines and <= 250 chars, contract-level, states PURPOSE.
   - Desc never names what the body does to get there: no APIs, algorithms,
     collaborators, data structures, or code paths.
   - Desc carries NO volatile content: no numbers, thresholds, tunable names,
     feature names, or anything that needs editing when the body is retuned.
     When a detail cannot be avoided, state it at the most general level
     that stays true after the body changes.
   - Tags use Moonwave syntax: @param <name> <type> -- <description>
     and @return <type> -- <description>. Only when they add what the
     signature cannot show.
   - English preferred. No em dashes or double-hyphen dashes as punctuation
     (the -- in a tag is a separator, not punctuation). No emoji.
   - IN-BODY COMMENTS: banned in code you write. Make names and structure say
     it; put the why in the block above. Never delete an existing one;
     propose removal once, Advisory only.
   - Tool directives (--!strict, -- selene:, -- stylua:, -- roblox-optimum:)
     are not commentary. Never remove one. Never add a suppression unasked:
     fix the code, or report the finding and let the user decide.
   - Self-documenting code outranks commentary everywhere.
   - Existing project comment style wins. Recommend this style when the user
     asks to restyle; never impose it.
3  Server is authoritative. Validate every remote arg: type, range, ownership, rate.
4  Clean up everything created. Every connection has an owner and a teardown path.
5  No avoidable per-frame garbage. Never poll what has a signal.
   Cold paths are exempt, and periodic work on a timer is scheduling.
6  UpdateAsync that checks what is stored + backoff. Save on PlayerRemoving. BindToClose waits until every
   save has finished, also one that PlayerRemoving already started.
   A purchase and its PurchaseId are saved in the same write.
7  Re-validate after every yield: player gone? instance dead? session changed?
   Only where a yield sits between the check and its use.
8  Never add --!strict unbidden. Never make a [Beta] feature the production default.
9  Reuse before writing: project, then stdlib, then engine API. No wrapper or
   abstraction without a caller. But brevity has two hard limits:
   - It NEVER reduces what was asked for. Short because it does less = failed.
   - It NEVER costs readability. One statement per line, descriptive names,
     blank lines kept. Less code means less WORK, not less whitespace.
10 No deprecated APIs: wait, spawn, delay, lowercase :connect,
   Humanoid:LoadAnimation, SetPrimaryPartCFrame, Body* movers. No tick().
11 Facts are cited, not remembered, the engine's and the project's alike.
   Confirm a newer API against the version dump or an in-Studio probe.
   Never describe what a file contains without opening it: a confident
   guess about code reads exactly like knowledge and is not.
12 User authority outranks these rules. Recommend; never refactor unasked.
```

## Shape of the code

Write every new script in this shape, down to the headers and blank lines. It fits ModuleScripts as shown; a `Script` or `LocalScript` leaves out the Private and Public headers and the `return`. An existing project keeps its own shape ([adaptive-mode.md](references/adaptive-mode.md)).

```lua
-- // VARIABLES // --
-- | Services | --
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

-- | Modules | --
local ItemCatalog = require(ReplicatedStorage.Shared.ItemCatalog)

-- | Configuration | --
local MAX_STACK = 99

-- | State Management | --
local inventories: { [Player]: { [string]: number } } = {}

local Inventory = {}


-- // FUNCTIONS // --
-- | Private | --
--[[
	Returns how many of an item a player holds, treating one without an inventory as holding none.
]]
local function countOf(player: Player, itemId: string): number
	local inventory = inventories[player]

	if not inventory then
		return 0
	end

	return inventory[itemId] or 0
end


-- | Public | --
--[[
	Gives a player one more of an item, or refuses and says why.

	@return string? -- The reason nothing was given; nil on success
]]
function Inventory.Add(player: Player, itemId: string): (boolean, string?)
	if not ItemCatalog[itemId] then
		return false, "UnknownItem"
	end

	local count = countOf(player, itemId)

	if count >= MAX_STACK then
		return false, "StackFull"
	end

	local inventory = inventories[player] or {}
	inventory[itemId] = count + 1
	inventories[player] = inventory

	return true, nil
end


-- // INITIALIZATION // --
Players.PlayerRemoving:Connect(function(player)
	inventories[player] = nil
end)

return Inventory
```

Decide these before the first line of a feature ([module-design.md](references/module-design.md)):

1. **One job for each script.** A script that connects signals and remotes stays thin, and the rules live in a ModuleScript. A small helper with one caller stays where it is used.
2. **Things of one kind are data.** Items, pets, and quests are entries of one frozen catalog, and no other line names an entry. Code loops over the catalog, reads what an entry carries, and reports what happened, such as coins earned, never which quest it helps. The next entry then changes no logic and no second list.
3. **Each fact has one owner.** A price, limit, or name is written once, and the server, the client, and the UI read it there.
4. **Dependencies point one way:** entry script, then feature module, then shared data. A lower module never requires a higher one.
5. **What can fail says so.** Return success and a reason, and keep `error` and `assert` for misuse by a programmer.
6. **Every parameter and return value has a type** in new functions, `unknown` for what a client sends. This needs no `--!strict` header.
7. **Everything has a user.** Before you finish, search for each function, field, and file you added, and remove what nothing calls or reads.
8. **VARIABLES only declares.** Creating instances, parenting, connecting, and looping belong in INITIALIZATION or in a function it calls.

## Reference routing

Load only the reference matching the task; each file is self-contained.

Authoring and language:

- [templates.md](references/templates.md): new `Script`, `LocalScript`, or `ModuleScript` templates
- [section-layout.md](references/section-layout.md): layout hierarchy, subsection order, and Documentation Comment rules
- [module-design.md](references/module-design.md): splitting a feature, catalogs, dependencies, `Init` and `Start`, public functions, typed classes
- [style-rules.md](references/style-rules.md): naming, deprecated and misremembered APIs, module hygiene
- [adaptive-mode.md](references/adaptive-mode.md): existing codebases with established house conventions
- [community-libraries.md](references/community-libraries.md): ProfileStore, Packet, Trove, Knit, Fusion
- [minimal-code.md](references/minimal-code.md): helper reuse and keeping implementations concise
- [edge-cases.md](references/edge-cases.md): nil, empty, stale, duplicate, reused, or departed state
- [luau-language.md](references/luau-language.md): truthiness, tables, `require`, typing depth, `vector`, `buffer`, `math`
- [luau-runtime.md](references/luau-runtime.md): `task` scheduling, deferred events, error handling, time APIs, attributes

System blueprints:

- [cases/data-economy.md](references/cases/data-economy.md): player data, currency, inventory, trading
- [cases/monetization.md](references/cases/monetization.md): Developer Products, passes, subscriptions, paid random items
- [cases/progression.md](references/cases/progression.md): leaderboards, daily rewards, streaks, offline progress
- [cases/combat.md](references/cases/combat.md): hit validation, abilities, projectiles, NPC AI
- [cases/session-flow.md](references/cases/session-flow.md): rounds, matchmaking, reserved servers, cross-server events
- [cases/world-interaction.md](references/cases/world-interaction.md): prompts, placement, building, pets
- [cases/client-infra.md](references/cases/client-infra.md): HUD sync, rate limiting, anti-cheat, analytics instrumentation

Deepening a concern and API currency shards:

- [performance.md](references/performance.md) and [performance-profiling.md](references/performance-profiling.md): CPU, physics queries, memory, network, MicroProfiler
- [device-performance.md](references/device-performance.md): frame budgets, low-end devices, time-slicing, bandwidth
- [patterns/data.md](references/patterns/data.md), [patterns/network.md](references/patterns/network.md), [patterns/lifecycle.md](references/patterns/lifecycle.md), [patterns/world.md](references/patterns/world.md)
- [security.md](references/security.md), [server-authority.md](references/server-authority.md), [runtime-rules.md](references/runtime-rules.md)
- [monetization-policy.md](references/monetization-policy.md), [growth-apis.md](references/growth-apis.md), [publishing.md](references/publishing.md), [live-ops.md](references/live-ops.md)
- [ui-crossplatform.md](references/ui-crossplatform.md), [ui-design.md](references/ui-design.md), [instances.md](references/instances.md), [genres.md](references/genres.md)
- [currency/engine-physics-world.md](references/currency/engine-physics-world.md), [currency/luau-runtime-task.md](references/currency/luau-runtime-task.md), [currency/ui-input-audio.md](references/currency/ui-input-audio.md), [currency/cloud-data-publishing.md](references/currency/cloud-data-publishing.md)
- [workflow.md](references/workflow.md), [limits-budgets.md](references/limits-budgets.md), [review-checklist.md](references/review-checklist.md)

## User authority and session defaults

User instructions override conventions. Never refactor unrelated code unasked, and never migrate a project to Server Authority or start/stop/reconfigure a sync session on this skill's initiative.

Resolve session defaults once per conversation ([workflow.md](references/workflow.md#session-setup-resolving-the-five-decisions)):

| Decision | Default when unresolved |
| :--- | :--- |
| Supervision level (`ask`, `bal`, `go`, or `${user_config.supervision}`) | `bal` (Balanced) |
| Mode | `Default` for new files; `Adaptive` proposes matching the project's house conventions and waits for confirmation ([adaptive-mode.md](references/adaptive-mode.md)); a community library wins for the concern it owns |
| Community libraries | None (use built-in patterns) |
| Server Authority | `OFF` unless confirmed enabled |
| Environment facts (`SignalBehavior`, `StreamingEnabled`, rig type, strictness) | Never assume; verify in the place or ask |

## Engine facts and maturity tags

Confirm whether a member exists via the versioned API dump or an in-Studio probe, and confirm semantics via the Engine API Reference (docs trail the engine, so undocumented is not unshipped).

- `[GA]`: safe default; `[Beta]`: opt-in option only; `[Undocumented]`: in dump without docs page (probe semantics); `[Verify]`: confirm in target place; `[UNVERIFIED]`: unconfirmed.

## Script structure, runtime rules, and preflight

- Scale layout ceremony to the script: short scripts under 40 lines may omit subsections, and pure data/type modules are exempt from the three-section layout.
- Order `require()` calls by source: `ServerScriptService`, `ServerStorage`, `ReplicatedStorage`, `Workspace`, then script-relative.
- Use `game:GetService()` rather than direct indexing (`workspace` global is allowed), prefer `const` where appropriate for immutable bindings, and stay framework-agnostic (bind by tags and attributes, discover by service, assume no folder layout).
- Discouraged-but-working APIs (`Instance.new` parent argument, `FireAllClients`) are Advisory at most, never errors.
- Wrap external and yielding calls (`DataStore`, `MarketplaceService`, `HttpService`, `TeleportService`) in `pcall` with retries and a stated failure policy.
- Replace what you supersede: never leave an old script running that writes the same data store key, remote, or state as the new one.
- Give every player action a touch, keyboard, and gamepad input, also when the request names only a button, and never let a rate limit drop the message that ends it ([patterns/world.md](references/patterns/world.md#input-client)).
- Runtime rules ([runtime-rules.md](references/runtime-rules.md)) apply across all modes and libraries, including network payload budgeting; check [false-positives.md](references/false-positives.md) before flagging violations.
- **System design preflight:** before non-trivial systems, settle: (1) which case applies, (2) platform ceilings, (3) server/client split and state ownership, (4) existing helper reuse, and (5) how it will be proven to work ([workflow.md](references/workflow.md#system-design-preflight)). Resolve Server Authority first for movement, physics, input, camera, animation timing, or simulation.
- Before marking Luau work done, run [review-checklist.md](references/review-checklist.md) and the `check_luau` tool on each changed script. Without the tool, run `npx roblox-optimum --check <files>`, which needs a network.

## Connected skills

| Hand-off need | Target skill | MCP URI |
| :--- | :--- | :--- |
| Review or score existing code | [eng-review](../eng-review/SKILL.md) | `skill://roblox-optimum/engineering/eng-review` |
| Diagnose an unlocated symptom | [eng-debug](../eng-debug/SKILL.md) | `skill://roblox-optimum/engineering/eng-debug` |
| Studio MCP writes, sync, or playtests | `studio-ops` | `skill://roblox-optimum/core/studio-ops` |
| UI StyleSheet tokens and components | `ui-ux-systems` | `skill://roblox-optimum/ui-2d/ui-ux-systems` |
| `ProcessReceipt`, passes, and `PolicyService` math | `economy-monetization` | `skill://roblox-optimum/design-economy/economy-monetization` |
| `AnalyticsService` funnels and `ConfigService` hooks | `data-analytics` | `skill://roblox-optimum/growth-pm/data-analytics` |
