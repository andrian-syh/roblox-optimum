# StyleSheet tokens, state patterns, and verification

Centralize colors, radii, typography, and motion so UI changes scale across screens without per-instance overrides.

## Native StyleSheet token architecture

1. **Token sheet (`Tokens` / `ThemeLight` / `ThemeDark`):** store semantic attributes (`Bg`, `Surface`, `Ink`, `InkMuted`, `Accent`, `Success`, `Danger`, `RadiusControl`, `RadiusCard`, `PadMd`) on theme `StyleSheet`s with identical attribute key sets.
2. **Component sheet (`BaseStyleSheet`):** inherit active tokens via `StyleDerive` and reference values with `$Name` (for example `"$Accent"`). Never delete or break `BaseStyleSheet` created by Style Editor under `ReplicatedStorage.Design`.
3. **Runtime theme swap:** update themes in one line via `componentSheet:SetDerives({ selectedThemeSheet })`.

## StyleRule selectors and StyleQuery conditions

| Selector / query | Matches | Example |
| :--- | :--- | :--- |
| Class | Instance class name | `TextButton` |
| CollectionService tag | Tagged instances | `.PrimaryButton` |
| Instance name | Named element | `#InventoryRoot` |
| `Enum.GuiState` | Interaction state | `.PrimaryButton:Hover`, `:Press`, `:NonInteractable` |
| Pseudo-instance | Child modifier created/styled by rule | `.Card::UICorner`, `.PrimaryButton::UIStroke` |
| Combinators | Direct child (`>`) or descendant (`>>`) | `#HudBar > Frame`, `#Shop >> TextLabel` |
| `StyleQuery` conditions | Responsive viewport, input, or a11y flags | `@ViewportDisplaySizeSmall`, `@PreferredInputGamepad`, `@ReducedMotionEnabledTrue` |

- **Silent failure warning:** `StyleQuery:SetCondition()` / `SetConditions()` fails silently on misspelled condition names; check `StyleQuery.IsActive` when testing.
- **Flicker avoidance:** never mutate layout size inside a `StyleQuery` that matches `MinSize`/`MaxSize`, which triggers alternating layout flips.
- **Transitions:** attach `TweenInfo` to `StyleRule` transitions for `:Hover` and `:Press` color/transparency feedback. Styling Transitions do not animate properties controlled by a layout (`UIListLayout`/`UIGridLayout`).

## Reactive frameworks and GuiObject state patterns

- **Fusion:** keep reactive state (`Value`, `Computed`) scoped cleanly and attach every observer, `StyleLink`, and tween to a `Scope` (`scoped`/`doCleanup`) destroyed on unmount.
- **React-Lua:** pass stable callbacks (`useCallback`), keep derived layout values memoized, and use `React.useEffect` return functions to disconnect `GuiService` or `UserInputService` listeners.
- **Vanilla Luau GuiObjects:** organize component modules with `-- // VARIABLES // --`, `-- // FUNCTIONS // --`, `-- // INITIALIZATION // --`, store connections in a `Trove` (or connection array), and disconnect all signals on destroy. Never yield between `PlayerGui` lookup and mounting without re-checking lifecycle validity.

## Motion and tween discipline

- Animate `Position` and `Size` in **Scale**, `Rotation` around `AnchorPoint`, and `GroupTransparency` / `BackgroundTransparency` via `TweenService:Create`.
- Never tween `UIStroke.Thickness` on text objects (causes glyph rasterization flicker and frame spikes).
- Build typewriter reveals by incrementing `TextLabel.MaxVisibleGraphemes`, never concatenating strings per frame.
- Respect `GuiService.ReducedMotionEnabled`: use `TweenInfo.new(0)` or fade via `CanvasGroup.GroupTransparency` when `true`.

## Build and verification workflow

1. **Validate specs first:** pass component dimensions, colors, `TextScaled`/`UITextSizeConstraint`, `AutoLocalize`, `selectable`/`hasFocusOrder`, and `ScreenInsets` to `check_ui_spec`.
2. **Batched Studio build:** if authoring native Instances in Edit mode, construct the full `ScreenGui` tree in a single `execute_luau` table builder and parent to `StarterGui` last.
3. **Read-back problem scan:** run a separate read-back probing `AbsoluteSize > 0`, viewport bounds (`AbsolutePosition + AbsoluteSize <= Camera.ViewportSize`), `TextBounds <= AbsoluteSize`, and `math.min(size.X, size.Y) >= 48` on interactive `GuiButton`s.
4. **Device Simulator sweep:** test at least 4 to 5 devices (including portrait phone and 1080p console) in Edit via `StudioDeviceSimulatorService` (`SetDeviceAsync` + `SetOrientationAsync` + `0.2s` wait, finishing with `StopSimulationAsync`) and verify runtime clones in `Players.LocalPlayer.PlayerGui` during Play.
