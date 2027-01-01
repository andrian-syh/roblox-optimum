# Edge cases and UI quality checks

A screen that works on the author's monitor fails in production on a portrait phone, a 4K TV, in Arabic, under a hundred coin pickups, after a respawn, or in an exploiter's hands. This page lists those failures by category with their cause, the standard answer, and how to prove it, then gives the checking order from cheapest to most expensive.

Labels: **[Roblox]** official Roblox docs, a Roblox staff announcement, or a Studio probe, **[Standard]** an external standard or platform guideline, **[Heuristic]** design practice or community report with no single authority. Never present a [Heuristic] as a rule the engine or a standard enforces, and never report one above `Advisory`.

## Failure matrix

Rows are **[Heuristic]** unless a cell names a source.

### Screens and devices

| Scenario | Cause | Answer | Proof |
| :--- | :--- | :--- | :--- |
| Phone overflows, upright where `ScreenOrientation` allows it | Offset sizes, one design for all screens | Scale plus `UISizeConstraint`, a `Small` layout | `check_screen` |
| Buttons or texts on top of each other | Hand-placed positions, a wrong `ZIndex` | A layout for every row and list | `check_screen` |
| Window resize or rotation mid-tween | Goal computed from an old `AbsolutePosition` | Scale goals; recompute on `Camera.ViewportSize` change | Rotate during Play |
| Ultrawide `32:9` | Pure Scale stretches panels | Size maximums and aspect ratios | A custom device, deleted afterwards |
| 4K TV | Phone-tuned text | `Large` layout, larger text | Console device profile |
| Notch or top bar covers buttons | `ScreenInsets = None` | `CoreUISafeInsets` **[Roblox]** | `check_screen` |

### Input races

| Scenario | Cause | Answer | Proof |
| :--- | :--- | :--- | :--- |
| Spam-tapped buy | No in-flight latch | Disable until the server answers, with a timeout; idempotent server | Twenty rapid clicks |
| Input switched mid-screen | Input read once at start | Listen to `PreferredInput`; set or clear `SelectedObject` | Press a gamepad, then the mouse |
| Tap goes through a panel into the world | The panel does not sink input | `InputSink` on the backdrop **[Roblox]** | Tap a panel over a clickable part |
| Swipe on a list also turns the camera | Gesture events reach gameplay | Check `gameProcessedEvent`; an `Active` sinking background **[Roblox]** | Swipe lists on a phone profile |
| Keyboard covers a text field | Bottom-anchored field | Move it up using `OnScreenKeyboardPosition` **[Roblox]** | Type on a phone profile |

### Text and data

| Scenario | Cause | Answer | Proof |
| :--- | :--- | :--- | :--- |
| Empty list or string | No empty state | An explicit empty state | Seed empty data |
| Long unbroken name | Wrapping cannot break it | `TextTruncate`, a size cap | Twenty `W` characters |
| Huge, negative, or `NaN` numbers | `tostring` | One formatter with suffixes and an exact view | `1e15`, `-5`, `0/0` |
| Emoji, Thai, Arabic, CJK | Byte-based cutting | `utf8.graphemes`, `MaxVisibleGraphemes` **[Roblox]** | Fixture strings |
| Player name restyles a label | Rich text injection | Escape `&` first, then `<`, `>`, `"`, `'` **[Roblox]** | A name with `<font size="99">` |
| Largest text plus long translation | Fixed boxes | `AutomaticSize` and `TextWrapped` **[Roblox]** | `Largest` with a `140` percent pseudo-locale |

### Visuals and environment

| Scenario | Cause | Answer | Proof |
| :--- | :--- | :--- | :--- |
| HUD unreadable over snow or darkness | Contrast checked against the panel only | Scrim or stroke, checked over white and black | Bright and dark captures |
| `PreferredTransparency` ignored or compounding | Hardcoded or multiplied from the current value | Base value times the setting **[Roblox]** | Set it to `0` |
| Colorblind player misses rarity | Hue only | Icon, shape, or label | Grayscale view |
| Image missing in live | Asset still in moderation | Text or color fallback behind every image **[Roblox]** | Check after publishing |
| Group panel renders blank | `CanvasGroup` over its memory cap | Small, static, fade-only use **[Roblox]** | Graphics level `1`, then a real low-end phone |

### Motion bursts

| Scenario | Cause | Answer | Proof |
| :--- | :--- | :--- | :--- |
| A hundred pickups at once | One clone and tween per event | Cap flights and merge counter updates | Fire a hundred, check MicroProfiler |
| Spring jumps after a pause | Unclamped `dt` | `SmoothDamp` with a clamped `dt` | Pause and resume |
| Error after a screen closes | Callback assumes the object exists | Check `Parent`; disconnect on `Destroying` | Close mid-flight |
| Reduce Motion turned on mid-session | Read once | Listen for the change; stop loops | Toggle during Play |

### Focus and lifecycle

| Scenario | Cause | Answer | Proof |
| :--- | :--- | :--- | :--- |
| Respawn with a modal or trade open | Screen reset, server state still open | Server owns trades and cancels them; client rebuilds from the server | Reset the character |
| Focus on a recycled cell | Cell reused under focus | Move focus to a shown cell (see [inventory-virtualization.md](inventory-virtualization.md)) | Scroll with a gamepad |
| Focus lost after a modal closes | No restore | Save it, restore it if still visible, else `GuiService:Select(parent)` **[Roblox]** | Gamepad-only run |
| Join shows a balance of `0` | `nil` drawn as `0` | Loading state until data arrives | Delay the server load |

### Security

The server is the authority; UI only displays **[Heuristic]**, following the `eng-luau` server-authority rules.

| Scenario | Cause | Answer |
| :--- | :--- | :--- |
| Forged price or cooldown | Server trusts client arguments | Client sends only the item id; the server looks up price and time |
| Double spend | Check, yield, then write | Lock per player or update atomically |
| Item granted when the prompt closes | `PromptProductPurchaseFinished` treated as success | Grant only in `ProcessReceipt` **[Roblox]** |
| Unfiltered player text | Raw string shown | Server-side `FilterStringAsync` in `pcall`; show nothing on failure; one submission per player every 60 seconds **[Roblox]** |
| Trade changed after acceptance | Acceptance not tied to the offer | Version the offer; any change clears both acceptances |

## Checking order

Cheapest first; stop and fix at the first failure:

1. **`check_screen`** in Studio. One call measures every screen on a phone, a tablet, and a TV and names what is cut off, covered, overlapping, too small, or hard to read. In Edit it sees the screens in `StarterGui`, closed ones and hidden panels too. Call it again during Play for UI that scripts build, with the panels open that a script creates only then. Without the tool, run the read-back in `eng-luau` `references/ui-design.md` on each device.
2. **`check_ui_spec`** on what a screen cannot show: gaps between targets, gamepad focus, Reduce Motion, and the distance limit of world UI.
3. **Shapes the sweep leaves out,** such as `32:9`: make a device with `CreateDeviceAsync`, select it, call `check_screen` with `devices` set to `false`, and delete the device with `RemoveDeviceAsync` **[Roblox]** ([StudioDeviceSimulatorService](https://create.roblox.com/docs/reference/engine/classes/StudioDeviceSimulatorService)).
4. **MicroProfiler** during the busiest moment: `UpdateUILayouts` for layout, `fillGuiVertices` for draw count, and the `TweenService` label for tweens **[Roblox]** ([MicroProfiler tags](https://create.roblox.com/docs/performance-optimization/microprofiler/tag-table)).
5. **By hand:** a real phone keyboard; thumb reach; a gamepad-only run there and back; `PreferredTextSize = Largest`; Reduce Motion; `PreferredTransparency = 0`; grayscale; a respawn with each modal open; a reset mid-purchase; a slow data load; a hundred-event burst; the lowest graphics level.

After each repair, look at the whole screen again and keep the best version, not the last one. Agents that built websites gained most of their quality in the first six rounds, and repairs of what a tester found sometimes made the page look worse **[Heuristic]** ([study](https://arxiv.org/abs/2509.22644)).

## Proof

A screen is done when every row above that applies to it has been checked, and the checking order has run to the end without a failure.
