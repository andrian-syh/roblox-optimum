---
name: ui-ux-systems
description: "Implements Roblox UI engineering systems using native StyleSheet, StyleRule, StyleDerive, and StyleQuery tokens, Fusion or React-Lua reactive patterns, GuiObject state machines, and spring/tween transitions. Covers performance isolation, Device Emulator verification, and check_ui_spec validation."
license: MIT
compatibility: "Roblox Studio 750+, StyleSheet/StyleEditor, Fusion, React-Lua, Vide"
metadata:
  version: "2.1.2"
  pack: "ui-2d"
allowed-tools: "Read Grep Glob Edit Write mcp__plugin_roblox-optimum_roblox-optimum__check_ui_spec mcp__plugin_roblox-optimum_roblox-optimum__check_luau"
---

# Roblox UI systems and StyleSheet engineering

Build maintainable, token-driven interfaces using Roblox's native styling cascade (`StyleSheet`, `StyleRule`, `StyleDerive`, `StyleLink`, `StyleQuery`) or the project's existing reactive framework (Fusion, React-Lua, Vide), verified via `check_ui_spec` and Studio read-backs.

Goal order: single source of design tokens, framework consistency, zero layout-thrashing per frame, verified runtime geometry.

## Architecture rules

- **Respect the project's UI stack:** if the codebase uses Fusion, React-Lua, or Vide, build declarative components in that idiom and never mix hand-built `StarterGui` edits into its tree. For native Studio UI, drive appearance through `StyleSheet` rules rather than looping over instances in Luau.
- **One `StyleSheet` per tree:** attach a single `StyleLink` per `ScreenGui`; share tokens (`$Bg`, `$Surface`, `$Ink`, `$Accent`, `$RadiusMd`) as `StyleSheet` attributes and switch light/dark themes via `StyleSheet:SetDerives()`.
- **Layout precedence:** `UIListLayout`, `UIGridLayout`, `UITableLayout`, and `UIPageLayout` override child `Size` and `Position`; `UISizeConstraint` / `UIAspectRatioConstraint` override layouts; `UIScale` multiplies final dimensions. Remember there is **no `UIFlexLayout` class** (use `UIListLayout` flex properties plus `UIFlexItem`).
- **Hot-update isolation:** keep per-frame bars and timers in isolated containers; hide closed screens via `ScreenGui.Enabled = false` rather than toggling dozens of children. Avoid `CanvasGroup` on resizing frames.
- **Persistent HUDs:** keep `ScreenGui` direct children of `StarterGui` with `ResetOnSpawn = false` (a `ScreenGui` inside a `Folder` under `StarterGui` still resets on spawn). Runtime scripts always mutate `Players.LocalPlayer.PlayerGui`, never `StarterGui`.

## Reference routing

- [stylesheets-and-patterns.md](references/stylesheets-and-patterns.md): `StyleSheet`/`StyleRule`/`StyleDerive`/`StyleQuery` selectors and transitions, Fusion/React-Lua/GuiObject state and cleanup patterns, tweening (`ReducedMotionEnabled`), and the batched Studio build + `check_ui_spec` verification loop

## Connected skills

| Hand-off need | Target skill | MCP URI |
| :--- | :--- | :--- |
| Audit touch targets, WCAG contrast, and focus flows | [ui-ux-design](../ui-ux-design/SKILL.md) | `skill://roblox-optimum/ui-2d/ui-ux-design` |
| Source 9-slice panels, icons, and sprite atlases | [art-2d](../art-2d/SKILL.md) | `skill://roblox-optimum/ui-2d/art-2d` |
| Wire server-authoritative remotes and DataStore state | `eng-luau` | `skill://roblox-optimum/engineering/eng-luau` |
| Sweep Device Emulator viewports and Play read-backs | `studio-ops` | `skill://roblox-optimum/core/studio-ops` |
