# Input, focus, and drag

Players switch between touch, gamepad, and keyboard and mouse, sometimes in the same session, and each needs its own way to reach every control. This page covers activation, glyphs, gamepad focus, dragging, and keeping UI input from leaking into the world. Touch sizes live in [ergonomics-and-a11y.md](ergonomics-and-a11y.md).

Labels: **[Roblox]** official Roblox docs, a Roblox staff announcement, or a Studio probe, **[Standard]** an external standard or platform guideline, **[Heuristic]** design practice or community report with no single authority. Never present a [Heuristic] as a rule the engine or a standard enforces, and never report one above `Advisory`.

## Activation

- `GuiButton.Activated(inputObject, clickCount)` fires for a mouse click, a touch release, and gamepad `ButtonA` on the selected button; use it instead of `MouseButton1Click` **[Roblox]** ([GuiButton](https://create.roblox.com/docs/reference/engine/classes/GuiButton)).
- `GuiButton.SecondaryActivated` fires for a right click, a touch long press, gamepad `ButtonR3`, and Alt+Enter during UI navigation. Use it for inspect, compare, or context actions, since touch has no hover **[Roblox]**.
- Keep `GuiButton.Style` at `Custom`; the other presets are legacy **[Roblox]**.

## Input type and glyphs

- `UserInputService.PreferredInput` is `KeyboardAndMouse`, `Gamepad`, `Touch`, or `MicroGamepad` (a gamepad without thumbsticks, such as a TV remote) **[Roblox]** ([PreferredInput](https://create.roblox.com/docs/reference/engine/enums/PreferredInput)). The engine does not report `MicroGamepad` for TV remotes yet. Until it does, a remote is a `Gamepad1` for which `GamepadSupports` returns `false` for both `Thumbstick1` and `Thumbstick2` **[Roblox]** ([Micro gamepad](https://create.roblox.com/docs/input/micro-gamepad)).
- A TV remote has arrows, a center button that arrives as `ButtonA`, and a back button that arrives as `ButtonB`. Make every control reachable with the arrows, show the focus clearly, and never need a second stick or a shoulder button **[Roblox]**. To try it, select Android TV in the Device Simulator and **TV Remote** in the Controller Emulator.
- Swap button glyphs and hints when it changes, through a `StyleQuery` on `PreferredInput` or its property-changed signal. `GetLastInputType` flickers on stray input and is the older approach.
- With the Input Action System, show bindings from `InputBinding.DisplayName` and `DisplayImage` or `UserInputService:GetStringForKeyCode` and `GetImageForKeyCode`. `InputActionLabel` is **[Beta]** **[Roblox]** ([Input Action System](https://create.roblox.com/docs/input/input-action-system)).

## Touch

- Keep frequent actions inside the thumbs' reach at the screen's lower sides, and leave the lower-left joystick and lower-right jump corners empty **[Roblox]**.
- Phones held in two hands reach the lower corners; tablets move the comfortable zone up the sides **[Roblox]** ([Position and size](https://create.roblox.com/docs/ui/position-and-size)).
- Never require a long hold, rapid taps, or two presses at once without an easier way to the same result **[Standard]** ([XAG 107](https://docs.xbox.com/build/game-principles/accessibility/xag-deep-dives/xag-107-input)). Act on release, as `Activated` does, so that a player can slide off a wrong button.
- A swipe that starts on a `ScrollingFrame` still reaches gameplay gestures, because touch gesture events report `gameProcessedEvent` false unless an `Active` `GuiObject` under the touch handles them **[Roblox]** ([UserInputService](https://create.roblox.com/docs/reference/engine/classes/UserInputService)). Check `gameProcessedEvent` in gameplay touch handlers and give scroll areas a sinking background.

## Gamepad focus

All **[Roblox]** ([GuiBase2d](https://create.roblox.com/docs/reference/engine/classes/GuiBase2d), [GuiService](https://create.roblox.com/docs/reference/engine/classes/GuiService), [Gamepad input](https://create.roblox.com/docs/input/gamepad)) unless labeled:

- Every interactive control sets `Selectable`. `SelectionOrder` breaks ties, and `NextSelectionUp`, `NextSelectionDown`, `NextSelectionLeft`, and `NextSelectionRight` override automatic neighbors.
- `SelectionGroup` on a container keeps focus inside it; `SelectionBehaviorUp`, `Down`, `Left`, and `Right` (`Escape` or `Stop`) decide whether focus may leave at each edge.
- Set `GuiService.SelectedObject` when a screen opens, or call `GuiService:Select(parent)` to pick the first visible selectable. `SelectedObject` can become `nil` when its object leaves the screen.
- Directional selection improved in an engine update that is on by default: thumbstick support, D-pad staying within a panel, and covered elements no longer selectable ([update](https://devforum.roblox.com/t/3864317)). Retest hand-wired `NextSelection` links after it **[Heuristic]**.
- `ButtonB` backs out and closes; `ButtonL1` and `ButtonR1` switch tabs; the right stick scrolls a selected `ScrollingFrame` **[Heuristic]**, following console convention.
- When a modal closes, put focus back on the control that opened it **[Heuristic]**.
- `StarterGui.VirtualCursorMode` (`Default`, `Enabled`, `Disabled`) controls the gamepad virtual cursor; VR always uses it. Design for real focus navigation even when the cursor is available.
- Recycled grid cells change content under focus; see `ui-ux-systems` `references/inventory-virtualization.md`.

## Dragging

`UIDragDetector` drags UI without custom input code **[Roblox]** ([UI drag detectors](https://create.roblox.com/docs/ui/ui-drag-detectors)):

- `DragStyle`: `TranslatePlane`, `TranslateLine` (along `DragAxis`), `Rotate`, or `Scriptable` with `SetDragStyleFunction`. `ResponseStyle`: `Offset`, `Scale`, `CustomOffset`, or `CustomScale`.
- `BoundingUI` with `BoundingBehavior` keeps the drag inside a frame; `MinDragTranslation`, `MaxDragTranslation`, `MinDragAngle`, and `MaxDragAngle` clamp it; `AddConstraintFunction` snaps it, for example to inventory slots.
- `SelectionModeDragSpeed` moves it with a gamepad or keyboard, so drag-only controls stay reachable. Give every drag action a button alternative too **[Heuristic]**.
- `DragStart`, `DragContinue`, and `DragEnd` fire on the client; send the result, such as the slot moved to, to the server once on `DragEnd`.

## Keeping input out of the world

- `GuiObject.InputSink` is `None` (the default for frames), `Activate` (the default for buttons: taps are taken, hover passes), or `All` **[Roblox]** ([InputSink](https://create.roblox.com/docs/reference/engine/enums/InputSink)). It does not save with the place, so set it from a script; the older `Active` boolean is its predecessor.
- Give modal backdrops and full panels a sinking background so a tap on the panel never fires a `ClickDetector`, `DragDetector`, or tool behind it **[Heuristic]**.

## Proof

1. Complete every screen's main task with a gamepad only, then with touch only, then with a keyboard and mouse.
2. Switch input in the middle of a screen and confirm the glyphs and focus follow.
3. Tap every panel over a clickable world object and confirm nothing behind it fires.
4. Close each modal with `ButtonB` and confirm focus returns to the control that opened it.
