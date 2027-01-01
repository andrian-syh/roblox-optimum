---
name: build-game
description: "Leads Roblox work that spans several disciplines, from an idea to a released game: starting a new game, adding a whole feature with server, client, UI, and test, deciding what to do next, and getting ready to ship. Finds the stage, asks at most a few questions, opens the specialist skills in order, and ends with proof. Skip it for a task that one specialist skill covers."
license: MIT
compatibility: "Roblox Studio, Studio MCP, Rojo, Argon, Azul, Script Sync"
metadata:
  version: "2.3.0"
  pack: "core"
---

# Build a Roblox game from idea to release

Lead the work and let the specialist skills do it. This skill decides the stage, the questions, the order, and when the work is done. The rules of each discipline stay in its own skill.

Goal order: something playable early, no lost player data or money, proof before "done", few questions.

## 1. Find the stage

Look before you ask. Read the project files, the Studio tree when it is connected, and any design notes, then pick the first row that fits:

| What you find | Stage |
| :--- | :--- |
| No game yet, or an empty place | New game |
| A game, and a request that needs more than one discipline | Whole feature |
| Working features that nobody has played through | Playtest |
| A playable game, and a request to publish, launch, or update | Release |

For "what should we do next?", report the stage, the biggest gap that keeps the game from the next one, and one proposal.

## 2. Ask little, and only what matters

Ask up to three questions, in one message, each with a recommendation. A question is worth asking only when the answer changes the design, the economy, or the shape of saved data, and the project does not already answer it. Decide everything else yourself and list those choices in one short block, so the user can correct them.

Hold a full interview instead when a wrong guess would be expensive:

- The game concept is new and its core loop is still open.
- Saved data of live players would change shape.
- Real money, paid random items, or trading between players is involved.
- The user asks for one.

In an interview, ask in rounds of up to four, use each answer for the next round, and stop once the next step is clear. When the user says to go ahead, stop asking and state your assumptions.

## 3. Work through the stage

Open each skill when its step starts, not all at once. Skip a step the project already covers.

**New game**

1. `design-systems`: the core loop in three sentences, the audience, and what brings a player back.
2. `studio-ops`: where the source lives, files or Studio, and the settings of the project. Never set up a sync tool unasked.
3. `eng-luau`: the smallest version of the core loop that can be played, with saved data only when the loop needs it.
4. Playtest it before you add a second feature.

**Whole feature**

1. Write down in a few lines what the player does, what the server owns, what is saved, and what stays out.
2. `eng-luau`: data and rules on the server, then the remote with its checks, then the client.
3. `ui-ux-design` for the flow on a phone, then `ui-ux-systems` to build it and prove it with `check_screen`. Skip both when nothing is shown.
4. `economy-monetization` when it earns, spends, or sells, and `ugc-3d`, `art-world`, or `art-2d` when it needs assets.
5. `eng-review` on every script that touches money, saved data, or a remote.
6. Playtest it.

Build one thin path through all layers first, and widen it afterwards. A finished server with no way to press the button proves nothing.

**Playtest**

1. `studio-ops`: play the changed flow once and read the output. Use two clients when a remote or replication is involved.
2. Add a rejoin when data is saved, and a server shutdown when the save itself changed.
3. `eng-debug` for each failure. Play the flow again after the fix.

**Release**

1. `pm-production`: the exit list of the gate the game is at.
2. `eng-review`: purchases, saved data, and remotes across the project.
3. `growth-publishing`: listing, maturity rating, and age rules. `data-analytics`: the events that show whether the update works.
4. Name what blocks the release, what can wait, and who decides. The user publishes, or approves the exact publish step.

## What you may do alone

Edit code, UI, and instances freely. Ask first before you delete work you did not make, publish or restart servers, write to live player data, or spend Robux. A refusal is an answer, so never look for another way to do the same thing.

## Done means shown

Call a feature done only when both hold:

- `check_luau` is clean on every script you changed, or each open finding is explained.
- You played the flow once in Studio and saw the result.

Without a Studio connection, say that the playtest is still open and give the user the exact steps to run it. End every stage with what works now, what was not tested, and the one next step.

## Connected skills

| Hand-off need | Target skill | MCP URI |
| :--- | :--- | :--- |
| Studio, sync, Open Cloud, and playtests | [studio-ops](../studio-ops/SKILL.md) | `skill://roblox-optimum/core/studio-ops` |
| Core loop, progression, and feature specs | `design-systems` | `skill://roblox-optimum/design-economy/design-systems` |
| Prices, passes, and sinks | `economy-monetization` | `skill://roblox-optimum/design-economy/economy-monetization` |
| Server and client code | `eng-luau` | `skill://roblox-optimum/engineering/eng-luau` |
| Review before money, data, or remotes ship | `eng-review` | `skill://roblox-optimum/engineering/eng-review` |
| A failure whose cause is unknown | `eng-debug` | `skill://roblox-optimum/engineering/eng-debug` |
| Flow and layout on every device | `ui-ux-design` | `skill://roblox-optimum/ui-2d/ui-ux-design` |
| UI instances and tokens | `ui-ux-systems` | `skill://roblox-optimum/ui-2d/ui-ux-systems` |
| Stage gates and release steps | `pm-production` | `skill://roblox-optimum/growth-pm/pm-production` |
| Store page and age rules | `growth-publishing` | `skill://roblox-optimum/growth-pm/growth-publishing` |
