---
name: ui-ux-systems
description: "Builds and repairs Roblox screens (HUDs, shops, menus, inventories) in Studio or code, checked with check_screen on phone, tablet, and TV: Figma frames, Stitch screens, design tokens, and HTML or CSS mockups into native UI, StyleSheet, StyleRule, StyleDerive, and StyleQuery tokens and themes, Fusion, React-Lua, or Vanilla Luau idioms, ScreenGui performance and UpdateUILayouts cost, ResetOnSpawn lifecycle, loading and optimistic server states, motion and juice (TweenService, SmoothDamp, Styling Transitions, UIScale, Path2D, sprite sheets, ParticleEmitter2D, HapticEffect, UI audio), live ReducedMotionEnabled, burst caps, virtualized inventory grids with gamepad focus, and an edge-case matrix for devices, input races, text, visuals, lifecycle, and security."
license: MIT
compatibility: "Roblox Studio 750+, StyleSheet/StyleEditor, Fusion, React-Lua, Vide"
metadata:
  version: "2.2.2"
  pack: "ui-2d"
---

# Roblox UI systems

Build the screens `ui-ux-design` planned, with tokens instead of raw values, one framework idiom, no per-frame layout churn, motion that respects the player, and states that survive respawns, slow data, and the server saying no.

Goal order: correct state under every failure, one source of tokens, framework consistency, frame time on low-end devices, satisfying feedback.

## Build and check in Studio

1. **Read what is there:** the project's `StyleSheet`s, its screens, and whether it builds UI as instances, in Fusion, React-Lua, or Vide. Extend that.
2. **Build one screen in one `execute_luau` call** from a table of properties, and parent the `ScreenGui` last:
   - the `ScreenGui` with `ZIndexBehavior = Sibling`, `ResetOnSpawn = false`, and `ScreenInsets = CoreUISafeInsets`
   - one root `Frame` in Scale with an `AnchorPoint` and a `UISizeConstraint`, and a layout object for every row, list, and grid, so that no piece is placed by hand
   - buttons at least `48` px high in Offset, and lists with `AutomaticCanvasSize`
   - text with `TextSize`, `FontFace`, `TextWrapped`, and `AutomaticSize`, because a new label starts at `8` px in an old font
   - `BorderSizePixel = 0`, and a name for its role on each object
3. **Call `check_screen`.** It measures the screens on a phone, a tablet, and a TV and names what a screenshot hides. Repair each `FIX` and call it again, until only `LOOK` lines are left that you can explain. Closed screens and hidden panels are measured too. Screens that scripts build exist only in a playtest, so start one first, and open the panels that a script creates only then.
4. **Look at one screenshot for the style,** never to see whether something fits: the Edit view leaves out Roblox's top bar, which covers `58` px in the game. After a repair, compare with the version before and keep the better one.
5. **Press the main button in a playtest** and read the state it changed. Tell the user which `LOOK` lines are left and why.

Without `check_screen`, use the read-back in `eng-luau` `references/ui-design.md` on each device.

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

- [stylesheets-and-patterns.md](references/stylesheets-and-patterns.md): token architecture and themes, selectors and `StyleQuery`, framework idioms, performance and `UpdateUILayouts`, `ResetOnSpawn` lifecycle, data states, optimistic UI, purchases, and reading styled values
- [design-handoff.md](references/design-handoff.md): a Figma frame, Stitch screen, or web mockup into native Roblox UI, with a translation table from CSS and auto layout, and design tokens from a JSON file
- [motion.md](references/motion.md): animation principles in UI, timing and easing, which API carries which move, Reduce Motion, flashing limits, a kit for press, open, close, count-up, and fly-to-counter, sprite-sheet animation, `ParticleEmitter2D`, `HapticEffect`, UI sound, and burst caps
- [inventory-virtualization.md](references/inventory-virtualization.md): when to virtualize, recycling rules, the `VirtualGrid` module, bind functions that reset every field, and keeping gamepad focus on shown cells
- [edge-cases-and-qa.md](references/edge-cases-and-qa.md): the failure matrix for screens, input races, text and data, visuals, motion bursts, focus and lifecycle, and security, and the checking order from `check_screen` to the manual pass

## Connected skills

| Hand-off need | Target skill | MCP URI |
| :--- | :--- | :--- |
| Touch, contrast, text, layout, input, and screen plans | [ui-ux-design](../ui-ux-design/SKILL.md) | `skill://roblox-optimum/ui-2d/ui-ux-design` |
| Visual language, engine-drawn chrome, frames, icons, and sprite sheets | [art-2d](../art-2d/SKILL.md) | `skill://roblox-optimum/ui-2d/art-2d` |
| Server-authoritative remotes, purchases, and DataStore state | `eng-luau` | `skill://roblox-optimum/engineering/eng-luau` |
| Device sweeps, Play read-backs, and playtests | `studio-ops` | `skill://roblox-optimum/core/studio-ops` |
