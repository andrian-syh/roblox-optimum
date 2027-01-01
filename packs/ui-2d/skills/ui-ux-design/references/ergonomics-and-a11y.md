# Ergonomics and accessibility

This page owns the pack's accessibility numbers: touch targets, contrast, minimum text, transparency, motion, and color independence, each with its source. Other references link here instead of repeating them. Text, input, and layout details live in [typography-and-text.md](typography-and-text.md), [input-and-focus.md](input-and-focus.md), and [layout-and-world-ui.md](layout-and-world-ui.md).

Labels: **[Roblox]** official Roblox docs, a Roblox staff announcement, or a Studio probe, **[Standard]** an external standard or platform guideline (WCAG, Xbox Accessibility Guidelines, Apple HIG, Material), **[Heuristic]** design practice or community report with no single authority. Never present a [Heuristic] as a rule the engine or a standard enforces, and never report one above `Advisory`.

## Numbers and sources

| Check | Value | Source |
| :--- | :--- | :--- |
| Touch target hard floor | `24x24` px, unless the target is spaced so a `24` px circle around it touches no other target | WCAG 2.2 2.5.8 **[Standard]** ([Target size](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)) |
| Touch floor | `44x44` px | Apple HIG `44` pt **[Standard]** ([Buttons](https://developer.apple.com/design/human-interface-guidelines/buttons)) |
| Preferred touch size and gap | `48x48` px, about `8` px apart | Android `48` dp **[Standard]** ([Android accessibility](https://developer.android.com/guide/topics/ui/accessibility/apps)) |
| Smallest default size of a touch control | `15` mm on phones, `24` mm on tablets | XAG 107 **[Standard]** ([XAG 107](https://docs.xbox.com/build/game-principles/accessibility/xag-deep-dives/xag-107-input)) |
| Touch size for young children | `20` mm | Nielsen Norman Group **[Heuristic]** ([Children and touch](https://www.nngroup.com/articles/children-ux-physical-development/)) |
| Physical touch zone | `9x9` mm | Roblox UI curriculum **[Roblox]** ([Choose an art style](https://create.roblox.com/docs/tutorials/curriculums/user-interface-design/choose-an-art-style)) |
| Body text contrast | `4.5:1` | WCAG 1.4.3 **[Standard]** ([Contrast](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)) |
| Large text contrast | `3:1`; large is `36` px at 1080p on PC, `36` px at 100 DPI on mobile, `52` px at 1080p on console | WCAG 1.4.3, XAG 102 **[Standard]** ([XAG 102](https://docs.xbox.com/build/game-principles/accessibility/xag-deep-dives/xag-102-contrast)) |
| Icons, controls, focus rings | `3:1` against what surrounds them | WCAG 1.4.11 **[Standard]** |
| Inactive (disabled) text | `3:1` | XAG 102 **[Standard]**; WCAG exempts inactive components |
| Smallest text | Glyph height `18` px on PC at 1080p, `18` px on mobile at 100 DPI (scale it with the DPI), `26` px on console at 1080p, `52` px at 4K | XAG 101 **[Standard]** ([XAG 101](https://docs.xbox.com/build/game-principles/accessibility/xag-deep-dives/xag-101-text-display)) |
| Text for children | `14` point for young ones, `12` for older ones | Nielsen Norman Group **[Heuristic]** ([Websites for children](https://www.nngroup.com/articles/childrens-websites-usability-issues/)) |
| Scaled text floor | `MinTextSize` at least `9` | Roblox **[Roblox]** ([UITextSizeConstraint](https://create.roblox.com/docs/reference/engine/classes/UITextSizeConstraint)) |
| Flashing | No more than three flashes in any one second | WCAG 2.3.1, XAG 118 **[Standard]** ([Three flashes](https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html)) |

Treating one UI pixel as one point or dp is an approximation, so check sizes on the smallest phone in Device Emulator. `check_ui_spec` applies the touch, contrast, and text rows; heuristic checks report as `Advisory`.

## Touch ergonomics

- `44` px is the floor for small controls, about `7` mm on a phone. Make the main actions at least as large as the default jump button, `70` px on phones and `120` px on tablets, above all in a game that children play **[Heuristic]**.
- Leave no thin strip between a button and the edge of the screen. Behind a gap of `10` px, children and adults missed almost twice as often, because the finger landed in the gap **[Heuristic]** ([touch study](https://lisa-anthony.com/wp-content/uploads/2013/04/anthony-et-al-jpuc2013.pdf)). Let the hit area reach the edge of the safe area, or move the button well away from it.
- Keep frequent actions in the thumbs' reach at the lower sides, and leave the lower-left joystick and lower-right jump corners empty **[Roblox]**. A button `40%` below the top edge is in reach on a phone and almost out of reach on a tablet **[Roblox]** ([Position and size](https://create.roblox.com/docs/ui/position-and-size)).
- The default controls cover these areas, read from the player scripts that ship with Studio and measured in a playtest **[Roblox]**:

  | Short side of the screen | Jump button | Thumbstick |
  | :--- | :--- | :--- |
  | Up to `500` px | `70x70` px, `25` px from the right edge and `20` px from the bottom | In landscape the left `40%` of the lower two thirds, in portrait the whole width of the lower `40%` |
  | Larger | `120x120` px, `50` px from the right edge and `90` px from the bottom | The same shares |

  Abilities of the Character Controller Library fill that corner with up to seven buttons, as far as `200` px from both edges on small screens and `284` px on larger ones. To stand beside the jump button, read its place at runtime from `PlayerGui.TouchGui.TouchControlFrame.JumpButton`.
- Show context actions near their target with a `ProximityPrompt` instead of a permanent button **[Roblox]**.
- Gestures, long press, and swipe conflicts live in [input-and-focus.md](input-and-focus.md).

## Console and TV

- Branch on `GuiService.ViewportDisplaySize`; `Large` is a TV. `GuiService:IsTenFootInterface()` is the older check **[Roblox]** ([GuiService](https://create.roblox.com/docs/reference/engine/classes/GuiService)).
- Use fewer, larger targets, keep content away from the screen edges that some TVs crop, and design for the lowest resolution first **[Roblox]** ([Console guidelines](https://create.roblox.com/docs/production/publishing/console-guidelines)).
- Every screen must be fully usable with a gamepad; focus rules live in [input-and-focus.md](input-and-focus.md).

## Player settings

All **[Roblox]** ([Accessibility](https://create.roblox.com/docs/production/publishing/accessibility)):

- **`GuiService.PreferredTextSize`** (`Medium`, `Large`, `Larger`, `Largest`): size text with `TextSize` tokens plus `AutomaticSize` and `TextWrapped`; `TextScaled` text ignores this setting.
- **`GuiService.PreferredTransparency`** from `0` (opaque preferred) to `1` (the default look): set each panel's `BackgroundTransparency` to its base value times this setting. Store the base once and multiply from it, never from the current value, and leave invisible hit areas out.
- **`GuiService.ReducedMotionEnabled`:** snap to the end state or use a short fade instead of sliding, scaling, or shaking, and listen for it changing mid-session. Motion rules live in `ui-ux-systems` `references/motion.md`.

## Color independence

- Never carry health, rarity, readiness, or errors by color alone; add an icon, shape, pattern, pip count, or label **[Standard]** ([Use of color](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html), [XAG 103](https://docs.xbox.com/build/game-principles/accessibility/xag-deep-dives/xag-103-additional-cues)). Two colors that differ in luminance by at least `3:1` also count as a second cue.
- A greyed-out disabled state needs a second cue too, such as a lock icon **[Standard]**.
- Red and green are the pair most players with color vision deficiency confuse; let players pick indicator colors where color matters to play **[Standard]**.
- Check every screen in grayscale **[Roblox]**.

## Readable over the world

HUD text sits over a 3D scene that can be bright snow, bloom, or a dark cave. Measure contrast against the lowest-contrast area behind it, not the panel's average **[Standard]** (XAG 102). Give text a scrim, a solid chip, or a contrasting `UIStroke` or text `UIShadow`, and check it over both a bright and a dark capture **[Heuristic]**.

## Sound and captions

Pair every audio alert with a visual one, and offer separate music and effects volume **[Roblox]** ([Accessibility](https://create.roblox.com/docs/production/publishing/accessibility)).

## Proof

1. Run `check_screen` in Studio, and `check_ui_spec` on what it cannot measure, such as the gap between two targets.
2. Play each screen with `PreferredTextSize = Largest`, `PreferredTransparency = 0`, and Reduce Motion on, together.
3. Capture each HUD over the brightest and darkest scenes in the game and confirm the text stays readable.
4. View each screen in grayscale and confirm every state still reads.
