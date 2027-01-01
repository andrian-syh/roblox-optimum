---
name: studio-ops
description: "Operates Roblox project tooling safely: Studio MCP connections, filesystem sync with Rojo, Argon, Script Sync, or Azul, Open Cloud tiers and workflows (live error logs, test servers, API keys), and multi-client playtest verification. Use before the first Studio MCP call, when sync overwrites edits, or to prove runtime behavior."
license: MIT
compatibility: "Roblox Studio MCP, Rojo 7.7+, Argon, Azul 2.5+, Script Sync"
metadata:
  version: "2.2.2"
  pack: "core"
---

# Roblox Studio operations

Drive Roblox project tooling without destroying work. Nothing here writes or scores gameplay code; this skill owns source-of-truth boundaries, MCP safety, Open Cloud classification, and live session verification.

Goal order: preserve work, verify before acting, prove behavior in a running session, spend minimal tokens.

## Session invariants (must survive compaction)

```text
ROBLOX STUDIO OPS - INVARIANT CARD
1  Detect the environment before touching anything: Studio-native, or a
   filesystem project synced by Rojo, Argon, Script Sync, or Azul.
2  WHICH SIDE IS THE SOURCE OF TRUTH DIFFERS PER TOOL. Assuming wrong
   overwrites the user's work and there is no undo. Confirm, never infer.
3  Never start, stop, or reconfigure a sync session unasked.
4  On an MCP connection, run the preflight before ANY write, and name an
   irreversible operation as irreversible before performing it. Classify
   each open_cloud_invoke call R/W/X by method and path; a denied scope
   is the user's answer, never a thing to route around. Unsure an
   endpoint exists or which scope it needs: look it up in Roblox docs
   yourself first; ask the user only for a grant.
5  A change is not verified by reading it. Drive the affected flow in a
   running session and observe the result.
6  Replication, remotes, and StreamingEnabled need multiple clients.
   A single-Play session hides every networking bug.
7  Leave no residue: test scripts, tags, and instances created to verify
   are removed when done.
8  Keep three session facts in view: studio_id, Edit or Play, and who
   owns the files. Restate them after compaction, before the next write.
9  A write is done only when a separate read shows it. Same error twice:
   stop and report, never a third identical call.
10 User authority outranks this skill.
```

## Reference routing

Read only the file matching the current task. Each reference is self-contained:

| Topic | Reference |
| :--- | :--- |
| Sync setup, edits overwritten, Rojo, Argon, Script Sync, Azul | [external-editors.md](references/external-editors.md) |
| Studio MCP recipes, capabilities, variants, `multi_edit`, `execute_luau` | [studio-mcp.md](references/studio-mcp.md) |
| Studio MCP preflight, DataModel routing, irreversible calls, token limits | [studio-mcp-safety.md](references/studio-mcp-safety.md) |
| Non-script Instances in Studio (parts, meshes, welds, read-back) | `roblox-optimum://references/instances.md#build-and-read-back-recipe` (in `eng-luau`) |
| Screens in Studio | `check_screen` after each change, and `ui-ux-systems` to build them |
| Open Cloud calls (`open_cloud_invoke`), MCP Permissions, R/W/X tiers | [open-cloud.md](references/open-cloud.md) |
| Live errors and player sessions, test servers without Studio, releases, localization, API keys | [open-cloud-workflows.md](references/open-cloud-workflows.md) |
| Playtests, multi-client sessions, telemetry, testable architecture | [verification.md](references/verification.md) |
| Multi-developer git beside place files, environments, tree ownership | [team-workflow.md](references/team-workflow.md) |

## Before the first tool call

Resolve and cache three session facts once:

1. `studio_id`: obtained from `list_roblox_studios`. Pass it on every call when multiple Studio windows are open.
2. Mode (`Edit` or `Play`): decides whether writes persist and which DataModel receives `execute_luau`.
3. File ownership: Studio-native or filesystem-synced, and which side wins. Ask rather than guess.

When no MCP tools are present, state that clearly and operate on disk files instead.

## Verification standard

Typechecks and pure-logic tests do not verify Instances, replication, or scheduler timing. Proof requires:

- Driving the affected flow in a running session with bounded waits on observable state (polling is valid in test harnesses; the no-polling rule applies to production game scripts).
- Structured, greppable assertions in console output.
- Multiple clients whenever remotes, replication, or `StreamingEnabled` are involved.

## User authority

Never start, stop, reconfigure, or migrate a sync toolchain unasked. State risks once for destructive operations, then follow the user's decision.

## Connected skills

| Hand-off need | Target skill | MCP URI |
| :--- | :--- | :--- |
| Lead a new game or a whole feature across disciplines | [build-game](../build-game/SKILL.md) | `skill://roblox-optimum/core/build-game` |
| Write or refactor Luau code | `eng-luau` | `skill://roblox-optimum/engineering/eng-luau` |
| Review or score existing Luau code | `eng-review` | `skill://roblox-optimum/engineering/eng-review` |
| Diagnose an unlocated runtime symptom | `eng-debug` | `skill://roblox-optimum/engineering/eng-debug` |
| 3D asset import, cages, or world meshes | `ugc-3d` | `skill://roblox-optimum/art-3d-ugc/ugc-3d` |
| Build or verify `StyleSheet` and UI trees in Studio | `ui-ux-systems` | `skill://roblox-optimum/ui-2d/ui-ux-systems` |
| Store listing, launch readiness, and compliant growth | `growth-publishing` | `skill://roblox-optimum/growth-pm/growth-publishing` |
| Release stage gates and LiveOps rollbacks | `pm-production` | `skill://roblox-optimum/growth-pm/pm-production` |
