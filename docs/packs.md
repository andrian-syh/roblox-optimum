# Role packs and connected skills

Roblox Optimum organizes 14 role-focused skills and 2 read-only subagents across 6 composable packs. Installing the unified `roblox-optimum` bundle provides all packs, while specialist contributors can install individual packs.

## Pack inventory

| Pack | Status | Skills | Subagents | Scope |
| :--- | :--- | :--- | :--- | :--- |
| `core` | Active | `studio-ops` | `scout` | Studio MCP safety, sync toolchains (Rojo, Argon, Script Sync, Azul), Open Cloud tiers, multi-client verification |
| `engineering` | Active | `eng-luau`, `eng-review`, `eng-debug` | `auditor` | Luau authoring standards, security and leak review, state-ownership debugging, architecture scoring |
| `art-3d-ugc` | Active | `ugc-3d`, `art-world` | None | Blender and Studio 3D accessories, layered clothing cages, LOD streaming, lighting, spatial audio |
| `ui-2d` | Active | `ui-ux-design`, `ui-ux-systems`, `art-2d` | None | Cross-platform HUD ergonomics, WCAG contrast, StyleSheet tokens, 2D icons and thumbnails |
| `design-economy` | Active | `design-systems`, `economy-monetization` | None | Core loops, retention pacing, sink/faucet tuning, regional pricing, PolicyService compliance |
| `growth-pm` | Active | `growth-publishing`, `data-analytics`, `pm-production` | None | Store listing, age tiers, discovery signals, analytics triage, release gates |

## Subagents

Both subagents run read-only (`commandExecutionPolicy: sandbox`, `inheritMcp: true`, and `["read_file", "run_command", "send_message"]` in Antigravity; `Read`, `Grep`, `Glob` in Claude Code; `shell_tool = false` and `request_permissions_tool = false` in `dist/codex/agents/*.toml`; `mode: subagent`, `steps: 15`/`30`, and V2 `permissions` denying `edit` and `shell` in `dist/opencode/agents/*.md`) so large repository searches and place audits do not flood the main conversation context:

- `scout`: Locates remotes, data stores, UI trees, and module call sites, returning a compact table of file paths and line numbers.
- `auditor`: Audits multi-file systems across six scoring dimensions (security, lifecycle, CPU, network, data safety, structure) and performs independent second reads on sensitive changes.

## Connected skills mesh

Each `SKILL.md` ends with a Connected skills table linking neighboring skills using relative paths (for example `../eng-review/SKILL.md`) and MCP resource URIs (`skill://roblox-optimum/<pack>/<skill>`). This lets agents hand off work cleanly between diagnosing a defect, running a Studio probe, implementing a Luau fix, and verifying the result.
