# Role packs and connected skills

Roblox Optimum organizes 14 role-focused skills and 2 subagents across 6 composable packs. Installing the unified `roblox-optimum` bundle provides all packs, while specialist contributors can install individual packs.

## Pack inventory

| Pack | Status | Skills | Subagents | Scope |
| :--- | :--- | :--- | :--- | :--- |
| `core` | Active | `studio-ops` | `scout` | Studio MCP safety, sync toolchains (Rojo, Argon, Script Sync, Azul), Open Cloud tiers and workflows, multi-client verification |
| `engineering` | Active | `eng-luau`, `eng-review`, `eng-debug` | `auditor` | Luau authoring standards, security and leak review, state-ownership debugging, architecture scoring |
| `art-3d-ugc` | Active | `ugc-3d`, `art-world` | None | 3D assets in any style, UGC accessories and clothing cages, Blender and AI generator workflows, maps, lighting, spatial audio |
| `ui-2d` | Active | `ui-ux-design`, `ui-ux-systems`, `art-2d` | None | User flows and HUD ergonomics, WCAG contrast, StyleSheet tokens, icons and thumbnails, Figma, Canva, Adobe, and Stitch workflows |
| `design-economy` | Active | `design-systems`, `economy-monetization` | None | Core loops, retention pacing, sink/faucet tuning, regional pricing, PolicyService compliance |
| `growth-pm` | Active | `growth-publishing`, `data-analytics`, `pm-production` | None | Store listing, age tiers, discovery signals, analytics triage, release gates |

## Subagents

Both subagents only read, so large repository searches and place audits do not flood the main conversation context. [Security and privacy](../SECURITY.md#open-cloud-gate-and-least-privilege) lists the tools each host gives them and how it enforces the limit.

- `scout`: Locates remotes, data stores, UI trees, and module call sites, returning a compact table of file paths and line numbers.
- `auditor`: Audits multi-file systems across six scoring dimensions (security, lifecycle, CPU, network, data safety, structure) and performs independent second reads on sensitive changes.

## Third-party tools

Two skills own the guidance for outside tools, so each fact has one home:

| Skill | Tools | Shared check before import |
| :--- | :--- | :--- |
| `ugc-3d` | Blender, Maya, Substance 3D Painter, Meshy, Tripo, Rodin | Intake steps for every mesh, with `check_asset_spec` |
| `art-2d` | Figma, Canva, Adobe, Affinity, Penpot, Aseprite, Google Stitch, image generators | Intake steps for every image, with `check_ui_spec` |

`ui-ux-systems` takes over when a Figma frame, Stitch screen, or web mockup becomes Roblox instances. [Security and privacy](../SECURITY.md#third-party-tools) sets the rules for access, consent, and keys.

## Connected skills mesh

Each `SKILL.md` ends with a Connected skills table linking neighboring skills using relative paths (for example `../eng-review/SKILL.md`) and MCP resource URIs (`skill://roblox-optimum/<pack>/<skill>`). This lets agents hand off work cleanly between diagnosing a defect, running a Studio probe, implementing a Luau fix, and verifying the result.
