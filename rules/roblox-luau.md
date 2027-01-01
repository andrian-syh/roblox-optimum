---
trigger: glob
globs: "*.luau, **/*.luau, **/*.project.json, **/sourcemap.json, **/wally.toml, **/rokit.toml, **/aftman.toml, **/selene.toml"
description: Roblox and Luau coding standards and runtime invariants
---
<!-- Generated from AGENTS.md. Edit that file. -->

# Roblox and Luau standards

Scope: every `.luau` and `.lua` file in a Roblox project. These rules govern how each script is written, not how the project is structured, so they hold under any framework or folder layout.

Carry this invariant card forward verbatim into any summary, handoff, or task note. Never reconstruct it from memory.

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

## Role skills

Load the skill matching your task:

| Skill | Covers |
| :--- | :--- |
| `studio-ops` | Studio MCP safety, sync toolchains, Open Cloud tiers, live playtests |
| `eng-luau` | Authoring and refactoring Luau scripts and gameplay systems |
| `eng-review` | Reviewing, auditing, and scoring existing Luau code |
| `eng-debug` | Tracing reported symptoms to root causes before editing code |

Specialist role packs (`art-3d-ugc`, `ui-2d`, `design-economy`, `growth-pm`) cover 3D assets, UI systems, economy design, and publishing workflows.

## Static checks

Run the deterministic checker on modified `.luau` and `.lua` files before reporting work complete:

```bash
npx roblox-optimum --check <files>
```

It exits 1 when findings exist, naming each line and replacement.
