# Motion, juice, and feedback

Good UI motion answers the player's input at once, shows where things came from and went, rewards progress, and never blocks the next action. This page gives the timing targets, the APIs that carry each move, a kit for the common moves, and the rules that keep bursts cheap and motion safe for every player.

Labels: **[Roblox]** official Roblox docs, a Roblox staff announcement, or a Studio probe, **[Standard]** an external standard or platform guideline (WCAG, Xbox Accessibility Guidelines, Apple HIG, Material), **[Heuristic]** design practice or community report with no single authority. Never present a [Heuristic] as a rule the engine or a standard enforces, and never report one above `Advisory`.

## Principles

The twelve principles of animation (Thomas and Johnston, *The Illusion of Life*) map onto UI **[Heuristic]**:

| Principle | In UI |
| :--- | :--- |
| Squash and stretch | A press dips a `UIScale`; a reward pops past full size and settles |
| Anticipation | A tiny dip before a big move |
| Staging | Dim the backdrop so the modal is the only thing to look at |
| Slow in and slow out | Easing curves instead of linear motion |
| Arcs | Rewards fly on a curve (`Path2D`), not a straight line |
| Follow-through and secondary action | Icons settle a moment after their panel; a counter ticks after the coin lands |
| Timing and exaggeration | Short for feedback, longer and bigger only for rare wins |

## Timing and easing

Roblox publishes no UI duration guidance. Material 3 publishes duration tokens from `50` to `1000` ms and pairs decelerating curves with entering motion and accelerating curves with exiting motion **[Standard]** ([Material motion](https://github.com/material-components/material-components-android/blob/master/docs/theming/Motion.md)); Apple asks for brief, precise feedback **[Standard]** ([HIG motion](https://developer.apple.com/design/human-interface-guidelines/motion)). The targets below derive from those sources **[Heuristic]**:

| Move | Duration | Roblox easing |
| :--- | :--- | :--- |
| Press feedback | `50` to `100` ms | `Quad`, `Out` |
| Hover and small state change | `100` to `200` ms | `Quad`, `Out` |
| Panel or modal opening | `250` to `350` ms | `Quart` or `Back`, `Out` |
| Panel or modal closing | `150` to `250` ms | `Quad`, `In` |
| Reward and celebration | `400` to `1000` ms | `Back` or `Elastic`, `Out` |

Scale duration with distance: a move across the whole screen takes longer than one across a button. Close faster than you open. Celebrations may run long as long as input is never blocked.

## Which API carries which move

- **Styling Transitions** animate state changes such as `:Hover` and `:Press` from a `StyleRule` **[Roblox]** ([Styling Transitions](https://devforum.roblox.com/t/4646870)). They fire only on changes made through styling (a tag or a `GuiState`), never on changes a layout makes, and they cannot repeat or reverse on their own **[Roblox]** ([StyleRule](https://create.roblox.com/docs/reference/engine/classes/StyleRule)). Set the transition on the base rule, where it plays into the state and back out again. On the `:Hover` rule itself it only plays on the way in, and the way back jumps (probed in Studio).
- **`TweenService:Create`** plays a one-shot move to a fixed target. Animate `Position` and `Size` in Scale, `Rotation` around `AnchorPoint`, and transparency.
- **`TweenService:SmoothDamp(current, target, velocity, smoothTime, maxSpeed?, dt?)`** follows a moving target with a critically damped spring and returns the new value and velocity, which the next call must receive **[Roblox]** ([TweenService](https://create.roblox.com/docs/reference/engine/classes/TweenService)). It takes `number`, `Vector2`, `Vector3`, and `CFrame`, never `UDim2`, and never lands exactly, so snap when within a small distance. Pass a clamped `dt` (for example at most `0.1` s) so a frame spike after a pause does not jump **[Heuristic]**.
- **`Path2D`** gives curved paths: `GetPositionOnCurveArcLength(t)` returns evenly spaced points for motion along the curve **[Roblox]** ([Path2D](https://create.roblox.com/docs/reference/engine/classes/Path2D)).
- **`UIScale`** scales a whole subtree from its center for pops and presses, without fighting the layout that owns `Size`.
- **`UIGradient`** sheens and wipes animate `Offset` or `Rotation`, the cheap properties **[Roblox]**.

## Reduce Motion

`GuiService.ReducedMotionEnabled` is `true` when the player turns on Reduce Motion, and Roblox asks that UI snap to its target when it is set **[Roblox]** ([Accessibility](https://create.roblox.com/docs/production/publishing/accessibility)). No documentation says tweens, Styling Transitions, or UI particles honor it on their own, so handle it yourself:

- Replace slides, scaling, shakes, and particles with an instant change or a short fade, and keep the information the motion carried **[Standard]** ([HIG accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility), [XAG 117](https://docs.xbox.com/build/game-principles/accessibility/xag-deep-dives/xag-117-visual-distractions-motion)).
- The player can turn it on mid-session: listen with `GuiService:GetPropertyChangedSignal("ReducedMotionEnabled")` and stop looping motion when it changes.
- For styled motion, a rule on the built-in `@ReducedMotionEnabledTrue` selector can swap in zero-duration transitions without a `StyleQuery` instance **[Roblox]** ([StyleRule](https://create.roblox.com/docs/reference/engine/classes/StyleRule)).

## Flashing and shake

Nothing may flash more than three times in any one second, and large red or high-contrast striped flashes need extra care **[Standard]** ([WCAG 2.3.1](https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html), [XAG 118](https://docs.xbox.com/build/game-principles/accessibility/xag-deep-dives/xag-118-photosensitivity)). Keep hit flashes and low-health vignettes slow and partial, and offer an option to turn screen shake off **[Standard]** (XAG 117).

## Kit

A client `ModuleScript`. Every move honors Reduce Motion, cancels the previous move on the same target, and returns the tween so callers can wait on `Completed`.

```lua
-- // VARIABLES // --
-- | Services | --
local GuiService = game:GetService("GuiService")
local TweenService = game:GetService("TweenService")

-- | Configuration | --
local PRESS = TweenInfo.new(0.08, Enum.EasingStyle.Quad, Enum.EasingDirection.Out)
local OPEN = TweenInfo.new(0.3, Enum.EasingStyle.Back, Enum.EasingDirection.Out)
local CLOSE = TweenInfo.new(0.2, Enum.EasingStyle.Quad, Enum.EasingDirection.In)
local INSTANT = TweenInfo.new(0)
local MAX_FLIGHTS = 10

-- | State Management | --
local playing: { [Instance]: Tween } = setmetatable({}, { __mode = "k" }) :: any
local counting: { [TextLabel]: NumberValue } = setmetatable({}, { __mode = "k" }) :: any
local flights = 0

local Motion = {}


-- // FUNCTIONS // --
--[[
	Plays one tween per object, cancelling the previous one so moves never fight.

	@param object Instance -- the object to animate
	@param info TweenInfo -- the timing, replaced by an instant change under Reduce Motion
	@param goal { [string]: any } -- the properties to reach
	@return Tween
]]
function Motion.play(object: Instance, info: TweenInfo, goal: { [string]: any }): Tween
	local previous = playing[object]

	if previous then
		previous:Cancel()
	end

	local tween = TweenService:Create(object, if GuiService.ReducedMotionEnabled then INSTANT else info, goal)
	playing[object] = tween
	tween:Play()

	return tween
end

--[[
	Finds the UIScale on a frame, creating one at scale 1 when it has none.

	@param frame GuiObject -- the frame to scale
	@return UIScale
]]
local function scaleOf(frame: GuiObject): UIScale
	local scale = frame:FindFirstChildWhichIsA("UIScale")

	if not scale then
		scale = Instance.new("UIScale")
		scale.Parent = frame
	end

	return scale
end

--[[
	Dips a button to 92 percent and back, as press feedback.

	@param button GuiObject -- the pressed control
]]
function Motion.press(button: GuiObject)
	local scale = scaleOf(button)

	Motion.play(scale, PRESS, { Scale = 0.92 }).Completed:Once(function(state)
		if state == Enum.PlaybackState.Completed then
			Motion.play(scale, PRESS, { Scale = 1 })
		end
	end)
end

--[[
	Shows a panel and pops it from 85 percent to full size.

	@param panel GuiObject -- the panel to open
	@return Tween
]]
function Motion.open(panel: GuiObject): Tween
	local scale = scaleOf(panel)
	scale.Scale = if GuiService.ReducedMotionEnabled then 1 else 0.85
	panel.Visible = true

	return Motion.play(scale, OPEN, { Scale = 1 })
end

--[[
	Shrinks a panel and hides it only if no newer move replaced the close.

	@param panel GuiObject -- the panel to close
	@return Tween
]]
function Motion.close(panel: GuiObject): Tween
	local tween = Motion.play(scaleOf(panel), CLOSE, { Scale = 0.85 })

	tween.Completed:Once(function(state)
		if state == Enum.PlaybackState.Completed then
			panel.Visible = false
		end
	end)

	return tween
end

--[[
	Counts a label to a new value; a newer count on the same label continues from what it shows.

	@param label TextLabel -- the label to update
	@param to number -- the value to reach
	@param duration number -- seconds, ignored under Reduce Motion
	@param format ((number) -> string)? -- formats the shown value; defaults to a rounded number
	@return Tween
]]
function Motion.countUp(label: TextLabel, to: number, duration: number, format: ((number) -> string)?): Tween
	local show = format or function(value: number): string
		return tostring(math.round(value))
	end
	local value = counting[label]

	if not value then
		value = Instance.new("NumberValue")
		value.Value = tonumber(label:GetAttribute("CountedValue")) or to
		value.Changed:Connect(function(current)
			label.Text = show(current)
		end)
		counting[label] = value
		label.Destroying:Once(function()
			counting[label] = nil
			value:Destroy()
		end)
	end

	label:SetAttribute("CountedValue", to)

	local tween = Motion.play(value, TweenInfo.new(duration, Enum.EasingStyle.Quad, Enum.EasingDirection.Out), { Value = to })

	tween.Completed:Once(function(state)
		if state == Enum.PlaybackState.Completed and counting[label] == value then
			label.Text = show(to)
		end
	end)

	return tween
end

--[[
	Flies a copy of an icon to a counter; at most MAX_FLIGHTS fly at once, extra calls are skipped.

	@param icon GuiObject -- where the reward appears
	@param counter GuiObject -- where it lands
	@param layer ScreenGui -- a top-level screen above both, with ScreenInsets matching theirs
	@return Tween?
]]
function Motion.flyTo(icon: GuiObject, counter: GuiObject, layer: ScreenGui): Tween?
	if GuiService.ReducedMotionEnabled or flights >= MAX_FLIGHTS then
		return nil
	end

	local origin = layer.AbsolutePosition
	local ghost = icon:Clone()
	ghost.AnchorPoint = Vector2.new(0.5, 0.5)
	ghost.Size = UDim2.fromOffset(icon.AbsoluteSize.X, icon.AbsoluteSize.Y)
	ghost.Position = UDim2.fromOffset(icon.AbsolutePosition.X + icon.AbsoluteSize.X / 2 - origin.X, icon.AbsolutePosition.Y + icon.AbsoluteSize.Y / 2 - origin.Y)
	ghost.Parent = layer
	flights += 1

	local target = counter.AbsolutePosition + counter.AbsoluteSize / 2 - origin
	local tween = Motion.play(ghost, TweenInfo.new(0.5, Enum.EasingStyle.Quad, Enum.EasingDirection.In), {
		Position = UDim2.fromOffset(target.X, target.Y),
		Size = UDim2.fromOffset(counter.AbsoluteSize.Y, counter.AbsoluteSize.Y),
	})

	tween.Completed:Once(function()
		flights -= 1
		ghost:Destroy()
	end)

	return tween
end


-- // INITIALIZATION // --
return Motion
```

- `countUp` keeps one `NumberValue` per label, so a second count cancels the first and continues from the number on screen instead of racing it. Pass the game's number formatter as `format`.
- `flyTo` measures in absolute pixels, so the layer must share the same inset space as the icon and counter: a `ScreenGui` with the same `ScreenInsets` and a higher `DisplayOrder`. Update the counter's real value when the flight lands, or at once when the flight is skipped.

## Sprite-sheet animation

`AnimationPlayer` under an `ImageLabel` is **[Studio Beta]** and cannot ship, so animate frames by stepping `ImageRectOffset` across a sprite sheet **[Roblox]** ([AnimatedImage](https://devforum.roblox.com/t/5012654)). Drive every sheet from one `PreRender` connection, pick the frame from accumulated time (`frame = math.floor(elapsed * fps) % frames`) so speed does not depend on frame rate, and stop the connection when nothing animates **[Heuristic]**. Sheet layout lives in `art-2d` `references/sprites-and-atlases.md`.

## Particles, haptics, and sound

- **`ParticleEmitter2D`** emits particles inside UI: `Rate` for streams, `Emit(count)` for bursts, plus lifetime, speed, drag, spread, color, and transparency **[Roblox]** ([ParticleEmitter2D](https://create.roblox.com/docs/reference/engine/classes/ParticleEmitter2D)). Roblox publishes no particle cap, so cap bursts yourself, skip them under Reduce Motion, and reuse emitters instead of creating one per reward. A `StyleSheet` cannot style them, and in a `SurfaceGui` or `BillboardGui` they are not clipped **[Roblox]** ([release](https://devforum.roblox.com/t/4996850)).
- **Haptics:** `HapticEffect` (`Type` such as `UIClick` or `GameplayExplosion`, then `Play()`) works on Android and iOS phones with haptics, PlayStation, Xbox, and Quest controllers, and supersedes `HapticService` **[Roblox]** ([HapticEffect](https://create.roblox.com/docs/reference/engine/classes/HapticEffect)). Keep haptics short, rate-limit them, and never make them the only cue.
- **Sound:** UI sounds play through an `AudioPlayer` wired to an `AudioDeviceOutput` **[Roblox]** ([Audio objects](https://create.roblox.com/docs/audio/objects)). Throttle repeated sounds (one coin sound per short window), and raise pitch slightly along a streak for reward feel **[Heuristic]**.

## Bursts

When a hundred coins land at once, motion multiplies **[Heuristic]**:

- Cap concurrent flights, particles, and sounds, and merge the rest into one counter update.
- Pool floating numbers and labels; never create one instance per event in a burst.
- Check that an object still has a `Parent` before a `Completed` callback touches it, and disconnect on `Destroying`.

## Rules

1. Answer every press in the same frame; never wait for a server reply to show press feedback.
2. Never block input for the length of an animation. A second click during a close reopens the panel, because `Motion.play` cancels the running tween.
3. Move one thing at a time in the player's focus; stagger list items by `20` to `40` ms at most **[Heuristic]**.
4. Never tween `UIStroke.Thickness` on text, and never animate layout-owned `Size`; scale with `UIScale` instead.
5. Reveal text with `TextLabel.MaxVisibleGraphemes`, never by rebuilding the string each frame.
6. Keep per-frame motion (`SmoothDamp` followers, sheets, timers) in one `PreRender` connection per screen, disconnected when the screen closes.

## Proof

1. Turn on Reduce Motion during Play and repeat every move: panels appear at once, no particle, flight, or shake plays, and running loops stop.
2. Spam-click an open and close button; the panel never ends hidden while open, or visible while closed.
3. Call `countUp` twice quickly on one label; it ends on the second target.
4. Fire a hundred pickups at once and confirm at most `10` flights and one merged counter update, with frame time checked in MicroProfiler.
5. Run `check_luau` on the kit.
