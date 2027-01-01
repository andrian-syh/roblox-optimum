---
name: ui-ux-design
description: "Designs Roblox UI and UX across touch, gamepad, keyboard and mouse, and TV: HUD hierarchy and DisplayOrder layering, screen recipes for shops, inventories, modals, combat HUDs, gacha with policy-compliant odds, and anti-scam trade windows, responsive layout with flex, StyleQuery, and ScreenInsets, BillboardGui and SurfaceGui, typography, RichText escaping, TextBox and on-screen keyboards, filtering and localization, gamepad focus, SecondaryActivated, UIDragDetector, InputSink, the 44 px touch floor, WCAG and XAG contrast and text sizes, PreferredTextSize, PreferredTransparency, and ReducedMotionEnabled."
license: MIT
compatibility: "Roblox Studio Device Emulator, Controller Emulator, WCAG 2.2, Xbox Accessibility Guidelines"
metadata:
  version: "2.2.2"
  pack: "ui-2d"
---

# Roblox UI and UX design

Decide how each screen looks, reads, and behaves on every device before building it, so the build matches a plan that already works for touch, gamepad, keyboard, TV, translated text, and the player's accessibility settings.

Goal order: the player finishes the task on every input, readable and accessible text and contrast, no clipping on any screen shape, honest and safe flows for money and trades.

## Floors

| Check | Floor | Source |
| :--- | :--- | :--- |
| Touch target | `44x44` px, `48` preferred, about `8` px apart; main actions at least as large as Roblox's jump button, `70` px on phones | Apple HIG, Android, Roblox |
| Text contrast | `4.5:1`; `3:1` for large or inactive text | WCAG 1.4.3, XAG 102 |
| Icon and control contrast | `3:1` | WCAG 1.4.11 |
| Smallest text | Glyph height at 1080p `18` px on PC and `26` px on console; on mobile `18` px at 100 DPI | XAG 101 |
| Interactive safe area | `ScreenInsets = CoreUISafeInsets` | Roblox |
| Color | Never the only cue | WCAG 1.4.1 |

After you build or change a screen in Studio, call `check_screen`. It measures the real screens on a phone, a tablet, and a TV, and names what is cut off, covered, overlapping, too small, or hard to read. `check_ui_spec` checks values you pass it, which also works for a plan: touch size and spacing, contrast, text size, `AutoLocalize`, gamepad focus, `BillboardGui` `MaxDistance`, Reduce Motion, and UI image size.

## Players and offers

Most sessions are on phones, and many players are children:

- Show before you tell: an arrow, a highlight, or an icon first, then a few words.
- Make the main actions as large as the default jump button, `70` px on phones and `120` px on tablets, and keep the lower corners free for Roblox's own controls.
- Write offers in neutral words such as "View item" or "See price". Never invent low stock, restart a countdown, or keep a discount forever.
- Keep buy and confirm buttons away from buttons that players press all the time, and never demand a long hold or rapid taps.

## Reference routing

Read only the reference the task needs:

- [ergonomics-and-a11y.md](references/ergonomics-and-a11y.md): every accessibility number with its source, thumb zones, console and TV, `PreferredTextSize`, `PreferredTransparency`, `ReducedMotionEnabled`, color independence, readability over the 3D world
- [typography-and-text.md](references/typography-and-text.md): type system, `FontFace`, text sizing and truncation, `GetTextBoundsAsync`, RichText tags and escaping, graphemes, `TextBox` and the on-screen keyboard, filtering, localization, right-to-left text, number formatting
- [layout-and-world-ui.md](references/layout-and-world-ui.md): list, flex, grid, table, page, and scroll layouts, Scale and breakpoints, `StyleQuery` conditions, `ScreenInsets` and screen shapes, `BillboardGui` and `SurfaceGui`
- [input-and-focus.md](references/input-and-focus.md): `Activated` and `SecondaryActivated`, `PreferredInput` and glyphs, touch gestures, gamepad selection and focus, `UIDragDetector`, `InputSink`
- [screen-recipes.md](references/screen-recipes.md): user flows, grayscale wireframes, and playtest questions, `DisplayOrder` layers and the modal queue, HUD, shop, inventory, modal, combat, economy, gacha, trade, RPG, onboarding, notification, settings, and loading screens, and the five states every screen needs

## Workflow

1. **Map the flow first** for anything larger than one screen: see the start of `screen-recipes.md`.
2. **Assume every input** (touch, gamepad, keyboard and mouse) and every screen shape unless the project rules some out. Branch on `ViewportDisplaySize` and `PreferredInput`, never on `TouchEnabled`.
3. **Plan the hierarchy:** one primary action per screen, the layer each screen lives on, and the five states it must show.
4. **Plan the text:** the type scale, what wraps and what truncates, what is player-written and needs escaping and filtering, and what localizes.
5. **Check the plan** with `check_ui_spec`, and the built screen with `check_screen`.
6. **Hand off** tokens, states, and focus order to `ui-ux-systems`, and icon and panel briefs to `art-2d`.

## Connected skills

| Hand-off need | Target skill | MCP URI |
| :--- | :--- | :--- |
| Build `StyleSheet` tokens, motion, lists, and UI code | [ui-ux-systems](../ui-ux-systems/SKILL.md) | `skill://roblox-optimum/ui-2d/ui-ux-systems` |
| Make icons, frames, sprites, and the visual language | [art-2d](../art-2d/SKILL.md) | `skill://roblox-optimum/ui-2d/art-2d` |
| Price, odds, and economy behind shop and gacha screens | `economy-monetization` | `skill://roblox-optimum/design-economy/economy-monetization` |
| Core loop, onboarding goals, and retention behind HUD prompts | `design-systems` | `skill://roblox-optimum/design-economy/design-systems` |
| Store listing, localization markets, and maturity settings | `growth-publishing` | `skill://roblox-optimum/growth-pm/growth-publishing` |
