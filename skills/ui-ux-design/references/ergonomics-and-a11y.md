# Cross-platform ergonomics, accessibility, and localization

Every Roblox interface runs across portrait phones, landscape tablets, 1080p/4K TVs with gamepads, and ultrawide desktop monitors.

## Mobile ergonomics and thumb zones

- **Reserved zones:** Roblox touch thumbstick and jump controls occupy the lower-left and lower-right corners. Never place HUD triggers, currency buttons, or chat toggles in those corners.
- **Reachable comfort arc:** place frequent gameplay actions inside natural two-thumb arcs (note that tablet reach zones sit closer to the lower side edges than phones).
- **48x48dp touch floor:** make every interactive `GuiButton` hit area at least `48x48` pixels/dp with spacing between adjacent controls so fast taps do not misfire.
- **Context-based UI:** show prompts such as "Open" or "Interact" only while near the target via `ProximityPrompt` instead of crowding persistent mobile HUDs.

## Console 10-foot UI and gamepad navigation

- **Display sizing:** read `GuiService.ViewportDisplaySize` (`Small`, `Medium`, `Large`) rather than `GuiService:IsTenFootInterface()`, which Roblox documents as superseded by it.
- **Viewing distance:** target at least `26` px text at 1080p (`52` px at 4K) on `Large` TV viewports versus `18` px on desktop/mobile.
- **Focus entry and exit:** set `Selectable = true` on every interactive control, assign `GuiService.SelectedObject` when opening a modal or menu, and explicitly wire `NextSelectionUp`, `NextSelectionDown`, `NextSelectionLeft`, and `NextSelectionRight` on grids or custom layouts so focus never traps.
- **Live input switching:** track `UserInputService:GetLastInputType()` and `LastInputTypeChanged` (or `StyleQuery` `PreferredInput`) to swap button glyph hints when a player switches between keyboard, mouse, touch, and gamepad mid-session.

## Desktop ultrawide and ScreenInsets

| `ScreenGui.ScreenInsets` | Behavior | Use for |
| :--- | :--- | :--- |
| `CoreUISafeInsets` (default) | Clears topbar controls and device notches/cutouts | All interactive HUDs, shops, and menus |
| `DeviceSafeInsets` | Clears device cutouts only (reaches topbar height) | Top-edge banners clear of hardware notches |
| `TopbarSafeInsets` | Fits the space between topbar icons and right safe edge | Compact custom status pills beside topbar |
| `None` | Full viewport including notches | Non-interactive full-bleed backdrops only |

- Keep `ScreenGui.ClipToDeviceSafeArea = true`.
- Never toggle legacy `IgnoreGuiInset = true` on interactive HUD containers (doing so silently shifts `CoreUISafeInsets` to `DeviceSafeInsets`); use `ScreenInsets` explicitly.
- Anchor root frames with `AnchorPoint = Vector2.new(0.5, 0.5)` and constrain ultrawide stretching with `UISizeConstraint` or `UIAspectRatioConstraint`.

## WCAG contrast and player accessibility settings

- **Contrast ratios:** enforce `4.5:1` for normal body text and `3:1` for large text (`>= 36` px at 100 DPI on mobile), disabled labels, and UI control boundaries/icons. Measure tokens once with `Color3:GetContrastRatio` or pick pairs with `GetContrastingColor`.
- **Player Visual Settings (Settings menu):**
  - `GuiService.PreferredTextSize` (`Medium`, `Large`, `Larger`, `Largest`): use fixed `TextSize` tokens paired with `AutomaticSize` and `TextWrapped = true`. Avoid `TextScaled` for body text because `TextScaled` ignores `PreferredTextSize`. When using `TextScaled` on decorative banners, add `UITextSizeConstraint` (`MinTextSize >= 9`).
  - `GuiService.PreferredTransparency` (`0` opaque to `1` default): multiply panel `BackgroundTransparency` against this property when toggled (`TransparentBack` pattern).
  - `GuiService.ReducedMotionEnabled`: skip positional slides and set tween duration to `0` (or replace with subtle opacity fades) when enabled.
- **Non-reliance:** never encode health, rarity, error, or readiness solely by color or sound; add icons, shape cues, or captions.

## Localization and string-expansion buffers

- **Leave `AutoLocalize = true` enabled** on all user-facing `GuiObject`s; disable it (`AutoLocalize = false`) only on numeric counters, player usernames, or untranslatable brand tokens.
- **30% to 40% expansion buffer:** languages such as German, French, and Indonesian often expand `30%-40%` longer than English. Never clip buttons to exact English pixel widths; use `UIPadding`, `AutomaticSize`, and `TextWrapped`.
- **Named formatting keys:** use `Translator:FormatByKey(key, { AmountCash = 500 })` wrapped in `pcall` instead of string concatenation so translators can reorder grammar.
- **RichText and capture caveats:** Automatic Text Capture skips `TextBox.Text` (captures `PlaceholderText` only), leaderboards, chat, and platform-level badge/pass descriptions; localization also strips inline RichText tags unless reapplied in script. Keep `TextService:FilterStringAsync` active on any player-submitted or external text.
