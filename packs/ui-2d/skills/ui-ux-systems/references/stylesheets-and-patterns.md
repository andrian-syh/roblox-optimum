# StyleSheets, framework patterns, performance, and lifecycle

Keep every visual value in tokens, keep UI code in one idiom, keep per-frame work isolated, and survive respawns, slow data, and server rejections. Motion lives in [motion.md](motion.md), large lists in [inventory-virtualization.md](inventory-virtualization.md), and failure cases with their checks in [edge-cases-and-qa.md](edge-cases-and-qa.md).

Labels: **[Roblox]** official Roblox docs, a Roblox staff announcement, or a Studio probe, **[Standard]** an external standard or platform guideline, **[Heuristic]** design practice or community report with no single authority. Never present a [Heuristic] as a rule the engine or a standard enforces, and never report one above `Advisory`.

## Token architecture

1. **Theme sheets** (`ThemeLight`, `ThemeDark`, `ThemeHighContrast`) hold the same set of role attributes: colors (`Bg`, `Surface`, `Ink`, `InkMuted`, `Accent`, `Success`, `Warning`, `Danger`), radii (`RadiusControl`, `RadiusCard`), and spacing (`PadMd`). Roles come from `art-2d` `references/visual-language.md`.
2. **The component sheet** derives the active theme with `StyleDerive` and references tokens as `$Name`, for example `"$Accent"`. Never delete the `BaseStyleSheet` the Style Editor creates under `ReplicatedStorage.Design`.
3. **Switch themes** with `componentSheet:SetDerives({ themeSheet })`; it creates the `StyleDerive` instances in the order given, so list every sheet to keep **[Roblox]** ([StyleSheet](https://create.roblox.com/docs/reference/engine/classes/StyleSheet), [Styling](https://create.roblox.com/docs/ui/styling)).
4. Only one `StyleSheet` applies to a tree, through its `StyleLink` **[Roblox]**.
5. **Read a styled value** with `label:GetStyled("TextColor3")`. Reading the property itself returns the value of the instance, not the one the rule gives it **[Roblox]** ([Instance](https://create.roblox.com/docs/reference/engine/classes/Instance)).

## Selectors and queries

| Selector | Matches | Example |
| :--- | :--- | :--- |
| Class | Instance class name | `TextButton` |
| Tag | `CollectionService` tag | `.PrimaryButton` |
| Name | Instance name | `#InventoryRoot` |
| State | `Enum.GuiState` | `.PrimaryButton:Hover`, `:Press`, `:NonInteractable` |
| Pseudo-instance | A modifier the rule creates | `.Card::UICorner`, `.PrimaryButton::UIStroke` |
| Combinator | Direct child or descendant | `#HudBar > Frame`, `#Shop >> TextLabel` |
| Built-in query | Viewport, input, or a player setting | `@ViewportDisplaySizeSmall`, `@ReducedMotionEnabledTrue` |

- Built-in queries need no `StyleQuery` instance: `@ViewportDisplaySize` with `Small`, `Medium`, or `Large`; `@PreferredInput` with `Touch`, `Gamepad`, or `KeyboardAndMouse`; `@PreferredTextSize` with `Medium`, `Large`, `Larger`, or `Largest`; and `@ReducedMotionEnabled` with `True` or `False`, each written as one word such as `@ReducedMotionEnabledTrue` **[Roblox]** ([StyleRule](https://create.roblox.com/docs/reference/engine/classes/StyleRule)). Size and aspect ratio conditions have no built-in name; add a `::StyleQuery` pseudo-instance with the condition and an `@Name` rule.
- `StyleQuery:SetCondition` and `SetConditions` fail silently on a misspelled name **and** on a value of the wrong type (a `UDim2` for `MaxSize`, a string for `ReducedMotionEnabled`) **[Roblox]** ([StyleQuery](https://create.roblox.com/docs/reference/engine/classes/StyleQuery)). Read `GetConditions()` back after setting them.
- Never change, inside a query rule, the size that its `MinSize`, `MaxSize`, or `AspectRatioRange` measures; the query re-evaluates and flickers **[Roblox]** ([StyleQuery release](https://devforum.roblox.com/t/4566519)).

## Framework idioms

Keep the project's UI stack and never mix hand-built `StarterGui` edits into a reactive tree **[Heuristic]**:

- **Fusion:** scope every value, observer, `StyleLink`, and tween to a `Scope` and clean it up on unmount.
- **React-Lua:** stable callbacks with `useCallback`, derived values with `useMemo`, and listeners disconnected in the `useEffect` cleanup.
- **Vanilla Luau:** component modules with `-- // VARIABLES // --`, `-- // FUNCTIONS // --`, and `-- // INITIALIZATION // --`; every connection in a `Trove` or a list, disconnected on destroy; re-check that the screen still exists after any yield.

## Performance

- **Hide whole screens** with `ScreenGui.Enabled = false`, which stops rendering, input, and updates **[Roblox]** ([On-screen containers](https://create.roblox.com/docs/ui/on-screen-containers)). Hidden frames inside an enabled screen can still cost layout time **[Heuristic]** ([report](https://devforum.roblox.com/t/2881147)).
- **Layout cost** shows in MicroProfiler as `UpdateUILayouts`: it updates every enabled `LayerCollector`, grows with the number of elements in one collector, and rises when elements are tweened, resized, or managed by layouts, or when parent and `ZIndex` changes rebuild the draw order **[Roblox]** ([MicroProfiler tags](https://create.roblox.com/docs/performance-optimization/microprofiler/tag-table)).
- **Split hot from cold:** put per-frame bars and timers in a small `ScreenGui` of their own, so the large static screens never re-lay out each frame **[Heuristic]**.
- **Mount lazily:** build a panel when it first opens and spread heavy setup over a few frames **[Roblox]** ([Improve performance](https://create.roblox.com/docs/performance-optimization/improve)).
- **`CanvasGroup`** costs an extra texture and renders blank over its memory cap; keep it small and static, and use it only while a group fade runs (see `art-2d` `references/native-drawing.md`).
- Roblox publishes no budget for `GuiObject` counts or `AutomaticSize` cost; measure instead of assuming.

## Lifecycle

- `ResetOnSpawn` defaults to `true`, so a `ScreenGui` is deleted and cloned again on every respawn. `false` holds only for a `ScreenGui` that is a direct child of `StarterGui`; one inside a `Folder` still resets **[Roblox]** ([On-screen containers](https://create.roblox.com/docs/ui/on-screen-containers)).
- `StarterGui` copies to `PlayerGui` on the first character spawn; with `CharacterAutoLoads` off, not until `LoadCharacterAsync` **[Roblox]**.
- Runtime code changes the copy in `Players.LocalPlayer.PlayerGui`, never `StarterGui`.
- A screen that resets on spawn loses its instances and connections while module state (an "is open" flag, the saved selection) survives. Keep persistent screens at `ResetOnSpawn = false`, or reset module state when the `ScreenGui` is destroyed **[Heuristic]**.

## Data states and server answers

- **Three states, never a fake zero:** `nil` means not loaded, `0` means zero. While data loads, show a placeholder (`--` or a skeleton) and disable actions; when loading fails, say so and offer a retry **[Heuristic]**. DataStore requests queue under throttling, so a slow join is normal **[Roblox]** ([Error codes and limits](https://create.roblox.com/docs/cloud-services/data-stores/error-codes-and-limits)).
- **Optimistic UI:** show press feedback and a pending state at once, but move currency and inventory only when the server confirms; on rejection or timeout, roll back and say why, with one request in flight per action **[Heuristic]**.
- **Purchases:** grant only in `ProcessReceipt`; `PromptProductPurchaseFinished` does not mean the purchase succeeded **[Roblox]** ([MarketplaceService](https://create.roblox.com/docs/reference/engine/classes/MarketplaceService)).

## Build and check

1. Build native screens with one table-driven `execute_luau` builder per screen, parented last.
2. Call `check_screen` and repair what it names, until only lines are left that you meant.
3. Validate what it cannot measure with `check_ui_spec`: gaps, focus, `AutoLocalize`, world UI distance, motion, and image size.
4. Work through the matrix in [edge-cases-and-qa.md](edge-cases-and-qa.md) before calling a screen done.
