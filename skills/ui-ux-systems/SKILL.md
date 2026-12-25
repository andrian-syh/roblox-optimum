---
name: ui-ux-systems
description: "Implements Roblox UI systems: turning Figma frames, Stitch screens, and HTML or CSS mockups into native UI, StyleSheet, StyleRule, StyleDerive, and StyleQuery tokens and themes, Fusion, React-Lua, or Vanilla Luau idioms, ScreenGui performance and UpdateUILayouts cost, ResetOnSpawn lifecycle, loading and optimistic server states, motion and juice (TweenService, SmoothDamp, Styling Transitions, UIScale, Path2D, sprite sheets, ParticleEmitter2D, HapticEffect, UI audio), live ReducedMotionEnabled, burst caps, virtualized inventory grids with gamepad focus, an edge-case matrix for devices, input races, text, visuals, lifecycle, and security, and the check_ui_spec, read-back, device sweep, and MicroProfiler checking order."
license: MIT
compatibility: "Roblox Studio 750+, StyleSheet/StyleEditor, Fusion, React-Lua, Vide"
metadata:
  version: "2.1.6"
  pack: "ui-2d"
allowed-tools: "Read Grep Glob Edit Write mcp__plugin_roblox-optimum_roblox-optimum__check_ui_spec mcp__plugin_roblox-optimum_roblox-optimum__check_luau"
---

# Roblox UI systems

Build the screens `ui-ux-design` planned, with tokens instead of raw values, one framework idiom, no per-frame layout churn, motion that respects the player, and states that survive respawns, slow data, and the server saying no.

Goal order: correct state under every failure, one source of tokens, framework consistency, frame time on low-end devices, satisfying feedback.

## Rules

- **Keep the project's UI stack.** Build Fusion, React-Lua, or Vide projects in their idiom, never with hand-made `StarterGui` edits mixed in. Native UI takes its look from `StyleSheet` rules, not from loops over instances.
- **Tokens only.** One `StyleSheet` per tree through one `StyleLink`; themes switch with `SetDerives`. Read `StyleQuery` conditions back with `GetConditions()`, since wrong names and wrong value types fail silently.
- **Layouts decide size.** `UIListLayout`, `UIGridLayout`, `UITableLayout`, and `UIPageLayout` set child size and position; constraints override them; `UIScale` multiplies the result. There is no `UIFlexLayout` class.
- **Isolate per-frame work** in a small `ScreenGui`, and hide closed screens with `ScreenGui.Enabled = false`.
- **Recycle long lists** once they outgrow a screen or two, or MicroProfiler shows layout spikes; bind every cell field on each recycle and keep selection in data.
- **Motion** answers input in the same frame, closes faster than it opens, cancels the previous move on the same target, caps bursts, and handles `ReducedMotionEnabled` itself, including changes mid-session, because the docs do not say tweens honor it.
- **Persistent HUDs** are direct children of `StarterGui` with `ResetOnSpawn = false`; runtime code changes `Players.LocalPlayer.PlayerGui`.
- **Never show a fake zero.** Draw loading, empty, failed, and pending states, and move currency or inventory only when the server confirms.

## Reference routing

Read only the reference the task needs:

- [stylesheets-and-patterns.md](references/stylesheets-and-patterns.md): token architecture and themes, selectors and `StyleQuery`, framework idioms, performance and `UpdateUILayouts`, `ResetOnSpawn` lifecycle, data states, optimistic UI, purchases, and the build and check steps
- [design-handoff.md](references/design-handoff.md): a Figma frame, Stitch screen, or web mockup into native Roblox UI, with a translation table from CSS and auto layout
- [motion.md](references/motion.md): animation principles in UI, timing and easing, which API carries which move, Reduce Motion, flashing limits, a kit for press, open, close, count-up, and fly-to-counter, sprite-sheet animation, `ParticleEmitter2D`, `HapticEffect`, UI sound, and burst caps
- [inventory-virtualization.md](references/inventory-virtualization.md): when to virtualize, recycling rules, the `VirtualGrid` module, bind functions that reset every field, and keeping gamepad focus on shown cells
- [edge-cases-and-qa.md](references/edge-cases-and-qa.md): the failure matrix for screens, input races, text and data, visuals, motion bursts, focus and lifecycle, and security, and the checking order from `check_ui_spec` to the manual pass

## Connected skills

| Hand-off need | Target skill | MCP URI |
| :--- | :--- | :--- |
| Touch, contrast, text, layout, input, and screen plans | [ui-ux-design](../ui-ux-design/SKILL.md) | `skill://roblox-optimum/ui-2d/ui-ux-design` |
| Visual language, engine-drawn chrome, frames, icons, and sprite sheets | [art-2d](../art-2d/SKILL.md) | `skill://roblox-optimum/ui-2d/art-2d` |
| Server-authoritative remotes, purchases, and DataStore state | `eng-luau` | `skill://roblox-optimum/engineering/eng-luau` |
| Device sweeps, Play read-backs, and playtests | `studio-ops` | `skill://roblox-optimum/core/studio-ops` |
