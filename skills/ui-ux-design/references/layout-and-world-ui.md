# Responsive layout and world-space UI

A Roblox screen must work from a portrait phone to a 4K TV and an ultrawide monitor, and change shape mid-session when a window resizes or a phone rotates. This page covers the layout objects, breakpoints, safe areas, and UI placed in the 3D world. Screen skeletons live in [screen-recipes.md](screen-recipes.md).

Labels: **[Roblox]** official Roblox docs, a Roblox staff announcement, or a Studio probe, **[Standard]** an external standard or platform guideline, **[Heuristic]** design practice or community report with no single authority. Never present a [Heuristic] as a rule the engine or a standard enforces, and never report one above `Advisory`.

## Layout objects

All **[Roblox]** ([List and flex layouts](https://create.roblox.com/docs/ui/list-flex-layouts), [Size modifiers](https://create.roblox.com/docs/ui/size-modifiers), [Grid and table layouts](https://create.roblox.com/docs/ui/grid-table-layouts)):

- **`UIListLayout`** arranges siblings in a row or column; `Wraps`, `HorizontalFlex`, `VerticalFlex`, and `ItemLineAlignment` turn it into a flex layout. `Padding` spaces items; use `UIPadding` for the inside edge. There is no reverse flag; negate `LayoutOrder`.
- **`UIFlexItem`** on a child sets `FlexMode`: `Grow` (never below its size), `Shrink` (never above it, only without wrapping), `Fill`, or `Custom` with `GrowRatio` and `ShrinkRatio`. Flex costs a little more than a plain list, most on resize, so use it only where items must share space.
- **`UIGridLayout`** places uniform cells; `UITableLayout` makes rows and columns; `UIPageLayout` pages through siblings with `Next`, `Previous`, and `JumpToIndex`.
- **Constraints win:** `UISizeConstraint` and `UIAspectRatioConstraint` override a layout's sizes, and `UIScale` multiplies the result.
- **`AutomaticSize`** turns `Size` into a minimum and grows from the `AnchorPoint`; with `TextWrapped` it grows a label by its lines. Never combine it with `TextScaled`, and avoid Scale-sized children inside an automatically sized parent, which size each other in a loop **[Heuristic]**.
- **`ScrollingFrame`:** `AutomaticCanvasSize` grows the canvas to its children; `VerticalScrollBarInset = Always` reserves the bar's space so content does not jump when it appears; `ElasticBehavior` sets the touch overscroll. Long lists recycle cells (see `ui-ux-systems` `references/inventory-virtualization.md`).

## Scale, offset, and breakpoints

- Size and place containers in Scale, anchor them with `AnchorPoint`, and use Offset only for hairlines, padding, and touch sizes, which must stay physical **[Heuristic]**.
- Branch layouts on `GuiService.ViewportDisplaySize` (`Small` for phones, handhelds, and most tablets, `Medium` for laptops and monitors, `Large` for TVs) and controls on `UserInputService.PreferredInput`, never on `TouchEnabled` **[Roblox]** ([GuiService](https://create.roblox.com/docs/reference/engine/classes/GuiService)).
- `StyleQuery` conditions are `MinSize`, `MaxSize`, `AspectRatioRange`, `PreferredInput`, `PreferredTextSize`, `ReducedMotionEnabled`, and `ViewportDisplaySize` **[Roblox]** ([StyleQuery](https://create.roblox.com/docs/reference/engine/classes/StyleQuery)). A misspelled condition or a value of the wrong type fails silently, so check `IsActive` while testing, and never change the size a `MinSize`, `MaxSize`, or `AspectRatioRange` query measures, which makes it flicker **[Roblox]** ([StyleQuery release](https://devforum.roblox.com/t/4566519)).
- Read `StarterGui.ScreenOrientation` before you plan for phones. A new Baseplate starts with `Sensor`, which lets a phone turn upright (probed in Studio), while `LandscapeSensor` never does **[Roblox]** ([ScreenOrientation](https://create.roblox.com/docs/reference/engine/enums/ScreenOrientation)). With `Sensor` or `Portrait`, build an upright layout too, or propose to the user to lock the game to landscape.
- React to size changes instead of reading them once: listen to the root's `AbsoluteSize` or `Camera.ViewportSize`, because windows resize, phones rotate, and foldables unfold mid-session **[Heuristic]**. `Camera.ViewportSize` is the device safe area in UI units and updates each frame on the current camera **[Roblox]** ([Camera](https://create.roblox.com/docs/reference/engine/classes/Camera)).

## Safe areas and screen shapes

| `ScreenInsets` | Covers | Use for |
| :--- | :--- | :--- |
| `CoreUISafeInsets` (default) | Clears the Roblox top bar and device cutouts | Every interactive screen |
| `DeviceSafeInsets` | Clears cutouts only | Edge banners that must reach the top |
| `TopbarSafeInsets` | The free strip beside the top bar buttons | Compact status pills there |
| `None` | The whole screen, cutouts included | Non-interactive backgrounds only |

All **[Roblox]** ([ScreenInsets](https://create.roblox.com/docs/reference/engine/enums/ScreenInsets)). Read the free top bar area from `GuiService.TopbarInset` and listen for changes; never hardcode a top bar height **[Roblox]**. The Edit view shows no top bar, so a screen looks `58` px taller there than in the game, and Roblox's own buttons on its left end, `164` px wide, appear only in a playtest (probed in Studio). `check_screen` takes both into account. Keep `ClipToDeviceSafeArea` on, and avoid the legacy `IgnoreGuiInset` on interactive UI.

| Screen | What breaks | Answer |
| :--- | :--- | :--- |
| Portrait phone (Studio's smallest gives `374x666`), when the game allows it | Landscape layouts overflow | A `Small` layout that stacks vertically |
| Ultrawide `21:9` and `32:9` | Scale stretches panels to the far edges | `UISizeConstraint` maximums and an aspect ratio on panels |
| TV at 1080p and 4K | Phone-sized text and edge content the TV crops | The `Large` layout, larger text, content kept away from the edges **[Roblox]** ([Console guidelines](https://create.roblox.com/docs/production/publishing/console-guidelines)) |
| VR | The virtual cursor is always on, and many `SurfaceGui`s cost render time **[Roblox]** ([VR guidelines](https://create.roblox.com/docs/production/publishing/vr-guidelines)) | Test in a headset; no layout rules are published |

Roblox publishes no numeric TV-safe margin or foldable guidance, so check both shapes in Device Emulator.

## World-space UI

`BillboardGui` faces the camera; `SurfaceGui` lies on a part's face **[Roblox]** ([In-experience containers](https://create.roblox.com/docs/ui/in-experience-containers)):

- **Input:** buttons in either receive input only when the gui sits under `PlayerGui` (put it in `StarterGui` and set `Adornee`), and a `SurfaceGui` also needs its part's `CanQuery` on.
- **`SurfaceGui`:** `SizingMode` is `PixelsPerStud` (default) or `FixedSize` with `CanvasSize`; `LightInfluence` from `0` to `1`; `Brightness` up to `1000`, ignored when `LightInfluence` is `1` or `AlwaysOnTop` is on; `MaxDistance` defaults to `1000`, and `0` means unlimited.
- **`BillboardGui`:** Scale sizes are in studs; `StudsOffset` is camera-relative and `StudsOffsetWorldSpace` is not; `MaxDistance` defaults to unlimited. Set a finite `MaxDistance` on every nameplate, health bar, and marker; `check_ui_spec` reports an unbounded billboard as `world-ui-unbounded` (Advisory).
- **Crowds:** many billboards clutter the screen and cost frame time. Hide labels beyond interaction range, show the detailed one only for the focused target, and reuse instances **[Heuristic]**. Built-in character names use `Humanoid.DisplayDistanceType`, `NameDisplayDistance`, and `HealthDisplayDistance` **[Roblox]**.

## Proof

1. Run `check_screen`, which measures the screens on a phone, a tablet, and a TV in every orientation the game allows. For `32:9`, make a device with `CreateDeviceAsync`, select it, and call `check_screen` with `devices` set to `false`. Delete the device with `RemoveDeviceAsync` afterwards, because it stays in the user's Device Simulator **[Roblox]** ([StudioDeviceSimulatorService](https://create.roblox.com/docs/reference/engine/classes/StudioDeviceSimulatorService)).
2. Resize the Studio window and rotate the phone profile during Play; nothing may stay at a stale size or position.
3. Walk through a crowded area and count visible billboards; each must disappear at its `MaxDistance`.
