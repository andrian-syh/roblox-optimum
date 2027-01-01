# Role packs

The 15 skills and 2 subagents come in 6 packs, sorted by the kind of work in a Roblox team. A normal install brings all of them. In Claude Code, you can also [install a single pack](../INSTALL.md#choose-your-agent).

## Packs and skills

| Pack | Skill | Covers |
| :--- | :--- | :--- |
| `core` | `build-game` | Leading a new game or a whole feature from idea to release |
| | `studio-ops` | Studio MCP safety, sync tools, Open Cloud calls and workflows, playtests with several clients |
| `engineering` | `eng-luau` | Script layout, module design, server authority, saved data, networking, performance, and current APIs |
| | `eng-review` | Findings by severity, and a score from 1 to 5 in six areas |
| | `eng-debug` | From a symptom to a confirmed cause |
| `art-3d-ugc` | `ugc-3d` | Meshes in any style, accessories, layered clothing, Blender, and AI generators |
| | `art-world` | Building with parts and checking the result, maps, streaming, terrain, lighting, animation, effects, and spatial audio |
| `ui-2d` | `ui-ux-design` | Flows, HUD layout, input on every device, young players, honest offers, accessibility, and localization |
| | `ui-ux-systems` | Building and checking screens, StyleSheets, UI frameworks, motion, and rebuilding a Figma or Stitch design in Roblox |
| | `art-2d` | Icons, thumbnails, sprites, and 2D tools and generators |
| `design-economy` | `design-systems` | Core loops, session goals, progression, onboarding, and design documents |
| | `economy-monetization` | Currencies, prices, products, passes, and policy rules |
| `growth-pm` | `growth-publishing` | Store page, age ratings, discovery, events, and ads |
| | `data-analytics` | Funnels, retention, experiments, and performance budgets |
| | `pm-production` | Stage gates `G0` to `G3`, QA, group access, and incidents |

## How skills work together

When a request needs several disciplines, `build-game` leads. It works out which stage the game is in, asks up to three questions, and opens the other skills in order. If a wrong guess would be expensive, such as a change to the saved data of live players, it asks more before it starts. A feature is done when the check is clean and someone has played it once.

A request that one skill covers goes straight to that skill. Each `SKILL.md` ends with a table of connected skills. That is how `eng-debug` hands a confirmed cause to `eng-luau`, and how `studio-ops` proves the fix in a playtest. Every fact stands in one skill, and the others link to it.

## Subagents

- `scout` finds remotes, data stores, UI, and module calls, and returns a table of files and lines.
- `auditor` reviews a whole project in six areas: security, lifecycle, CPU, network, data safety, and structure. It can also give a second opinion on a change to money, saved data, or remotes.

Both read many files so that your conversation does not have to hold them. [Security and privacy](../SECURITY.md#subagents) lists which tools they get in each agent.

## Tools outside Roblox

`ugc-3d` covers Blender, Maya, Substance 3D Painter, Blockbench, Meshy, Tripo, and Rodin. `art-2d` covers Figma, Canva, Adobe, Affinity, Penpot, Aseprite, Google Stitch, and image generators. In both skills, every file passes the same steps before it goes into the game, whatever tool made it. `ui-ux-systems` takes over when a design becomes Roblox UI, and also turns design tokens from a JSON file into a `StyleSheet`.

The [install guide](../INSTALL.md#design-and-art-tools) links a setup page for the tools with an MCP server, and [Security and privacy](../SECURITY.md#third-party-tools) has the rules for access and keys.
