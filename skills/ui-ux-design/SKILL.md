---
name: ui-ux-design
description: "Designs cross-platform Roblox UX flows, HUD hierarchy, responsive ergonomics, WCAG accessibility, and localization readiness. Covers mobile thumb zones and 48x48dp minimum touch targets, console 10-foot UI and gamepad focus navigation, ScreenGui.ScreenInsets for PC ultrawide and notches, 4.5:1 / 3:1 contrast ratios, PreferredTextSize and ReducedMotionEnabled, and 30-40% AutoLocalize expansion buffers."
license: MIT
compatibility: "Roblox Studio Device Emulator, Controller Emulator, WCAG 2.1, Xbox XAG"
metadata:
  version: "2.1.0"
  pack: "ui-2d"
allowed-tools: "Read Grep Glob mcp__plugin_roblox-optimum_roblox-optimum__check_ui_spec"
---

# Roblox UI and UX design standards

Design clear, cross-platform interfaces before building trees or writing styles. Keep HUD clutter minimal, touch targets generous, contrast readable, and text resilient to translation expansion.

Goal order: usability across touch/gamepad/desktop, WCAG and platform accessibility, zero clipping across aspect ratios, localization safety.

## Cross-platform ergonomics and WCAG floors

| Requirement | Threshold or rule | Authority |
| :--- | :--- | :--- |
| Mobile touch hit target | Minimum `48x48` dp interactive target; keep clear of bottom-left/right control corners | Material / Mobile Ergonomics + `check_ui_spec` |
| Body text contrast | Minimum `4.5:1` ratio (`Color3:GetContrastRatio`) | WCAG 1.4.3 / XAG 102 |
| Large text & UI controls contrast | Minimum `3:1` ratio (large text `>= 36` px at 100 DPI, icons, focus rings) | WCAG 1.4.11 / XAG 102 |
| Smallest readable font size | `18` px on PC/mobile, `26` px on console 1080p (`52` px at 4K) | Xbox XAG 101 |
| Safe area framing | Use `ScreenGui.ScreenInsets = CoreUISafeInsets` (never `None` for interactive controls) | Roblox `ScreenGui` |
| Translation length buffer | Reserve `30%` to `40%` width/height expansion room via `AutomaticSize` and `TextWrapped` | Localization standard |
| Color & sound independence | Pair color states with icons/labels; pair audio alerts with visual markers | Roblox Accessibility / WCAG 1.4.1 |

Run `check_ui_spec` to verify touch targets, `TextScaled` constraints, contrast ratios, `AutoLocalize`, gamepad focus wiring, and `ScreenInsets`.

## Reference routing

- [ergonomics-and-a11y.md](references/ergonomics-and-a11y.md): thumb zones, console 10-foot UI and gamepad focus loops, `ViewportDisplaySize`, `PreferredTextSize`, `PreferredTransparency`, `ReducedMotionEnabled`, and `AutoLocalize` string-expansion rules

## Design workflow

1. **Audit context and input modes:** assume touch, gamepad, and keyboard/mouse simultaneously unless explicitly scoped otherwise. Never branch layouts on `UserInputService.TouchEnabled`; design responsive rules on `ViewportDisplaySize` and `PreferredInput`.
2. **Establish HUD hierarchy:** keep one primary action per modal, align columns cleanly, avoid nested boxes inside boxes, and move contextual actions (`Open`, `Pickup`) to `ProximityPrompt`s on mobile.
3. **Verify safe areas and ultrawide framing:** place interactive HUDs inside `CoreUISafeInsets` (`DeviceSafeInsets` only when deliberately matching topbar edges; `None` strictly for full-bleed non-interactive backdrops).
4. **Lock accessibility and localization:** size body copy with `TextSize` + `AutomaticSize` so `GuiService.PreferredTextSize` works (`TextScaled` ignores player text-size preferences); reserve `30%-40%` expansion slack and keep `AutoLocalize = true` on all user-facing labels.
5. **Hand off specs:** pass token palettes, state specs, and focus-order maps to `ui-ux-systems`, and icon/panel briefs to `art-2d`.

## Connected skills

| Hand-off need | Target skill | MCP URI |
| :--- | :--- | :--- |
| Implement `StyleSheet` tokens, responsive queries, and UI code | [ui-ux-systems](../ui-ux-systems/SKILL.md) | `skill://roblox-optimum/ui-2d/ui-ux-systems` |
| Create HUD icons, 9-slice panels, sprites, and thumbnails | [art-2d](../art-2d/SKILL.md) | `skill://roblox-optimum/ui-2d/art-2d` |
| Align HUD prompts with core loop, FTUE, and retention | `design-systems` | `skill://roblox-optimum/design-economy/design-systems` |
| Check store listing copy, localization markets, and maturity UI | `growth-publishing` | `skill://roblox-optimum/growth-pm/growth-publishing` |
