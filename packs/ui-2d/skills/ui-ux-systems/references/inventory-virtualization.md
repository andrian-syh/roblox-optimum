# Inventory grids that stay smooth at any size

A shop or inventory that creates one frame per item works for twenty items and stutters at a thousand. A virtualized grid creates only the cells that fit on screen plus one spare row, and rebinds them to new items as the player scrolls.

Labels: **[Roblox]** official Roblox docs, a Roblox staff announcement, or a Studio probe, **[Standard]** an external standard or platform guideline (WCAG, Xbox Accessibility Guidelines, Apple HIG, Material), **[Heuristic]** design practice or community report with no single authority. Never present a [Heuristic] as a rule the engine or a standard enforces, and never report one above `Advisory`.

## What the platform documents

- `ScrollingFrame` scrolls when `CanvasSize` exceeds the frame, or when `AutomaticCanvasSize` grows to fit the contents. The documentation describes sizing only and gives no guidance on large lists **[Roblox]** ([Scrolling frames](https://create.roblox.com/docs/ui/scrolling-frames)).
- Roblox recommends sprite sheets for many small UI images, loading UI panels only when first opened, and spreading setup work across frames **[Roblox]** ([Improve performance](https://create.roblox.com/docs/performance-optimization/improve)).
- `rbxthumb://type=Asset&id=<assetId>&w=150&h=150` serves catalog thumbnails at `150x150` or `420x420` only **[Roblox]** ([Assets](https://create.roblox.com/docs/projects/assets)).

Roblox publishes no guidance on UI virtualization, UI pooling, or the cost of `UIGridLayout` and `AutomaticCanvasSize`. Everything below is community practice **[Heuristic]**, backed by reports of laggy scrolling with thousands of children ([DevForum report](https://devforum.roblox.com/t/126805)).

## When to virtualize

Virtualize when a list can grow past what one or two screens show, or when MicroProfiler shows layout or GUI work spiking while the list opens or scrolls. Below that, a plain `UIGridLayout` with `AutomaticCanvasSize` is simpler and fine. Decide from a measurement on the lowest-end target device, not from an item count alone.

## Rules

1. **Position cells yourself.** `UIGridLayout` positions every child, so a recycled grid places pooled cells with `Position` and sets `CanvasSize` explicitly instead of using `AutomaticCanvasSize`.
2. **Create cells once.** The pool holds at most the visible rows plus one spare row. Scrolling rebinds existing cells; it never creates or destroys them.
3. **Rebind every field.** A recycled cell still shows the last item's icon, count, badge, selection, and tween. The bind function sets every field it owns, every time, including the empty state.
4. **Keep data and cells apart.** The grid holds an array of item records. Selection, equip state, and counts live in that data, never in a cell, so they survive recycling.
5. **Use cheap icons.** Use pre-rendered atlas cells or `rbxthumb` images in cells. A live `ViewportFrame` per cell renders a 3D scene each and belongs in a single preview pane **[Heuristic]**.
6. **Batch changes.** When the inventory changes, replace the item array once and render once, not once per item.
7. **Clean up.** Disconnect the scroll and resize listeners and destroy the pool when the screen closes for good.

## Module

The module below is a client `ModuleScript`. It reads only `AbsoluteSize` and `CanvasPosition` from the frame and owns nothing else in the tree.

```lua
-- // VARIABLES // --
local GuiService = game:GetService("GuiService")

local VirtualGrid = {}
VirtualGrid.__index = VirtualGrid

export type Options = {
	cellSize: Vector2,
	gap: number,
	createCell: () -> GuiObject,
	bindCell: (cell: GuiObject, item: any?, index: number) -> (),
}

type Grid = typeof(setmetatable({} :: {
	frame: ScrollingFrame,
	options: Options,
	items: { any },
	active: { [number]: GuiObject },
	spare: { GuiObject },
	connections: { RBXScriptConnection },
}, VirtualGrid))


-- // FUNCTIONS // --
--[[
	Counts the columns that fit the frame's current width, never fewer than one.

	@return number
]]
function VirtualGrid.columns(self: Grid): number
	local step = self.options.cellSize.X + self.options.gap
	local width = self.frame.AbsoluteSize.X + self.options.gap

	return math.max(1, math.floor(width / step))
end

--[[
	Parks a cell in the spare list after clearing it, so stale content never shows.

	@param index number -- the item index the cell was showing
]]
function VirtualGrid.release(self: Grid, index: number)
	local cell = self.active[index]
	self.active[index] = nil
	self.options.bindCell(cell, nil, index)
	cell.Visible = false
	table.insert(self.spare, cell)
end

--[[
	Moves gamepad focus off a parked cell onto the first shown cell, so focus never lands on a hidden frame.

	@param first number -- the first shown item index
	@param last number -- the last shown item index
]]
function VirtualGrid.keepFocus(self: Grid, first: number, last: number)
	local selected = GuiService.SelectedObject

	if not selected or not table.find(self.spare, selected) or first > last then
		return
	end

	GuiService.SelectedObject = self.active[first]
end

--[[
	Shows exactly the cells for the visible rows plus one spare row, reusing parked cells.
]]
function VirtualGrid.render(self: Grid)
	local options = self.options
	local columns = self:columns()
	local rowStep = options.cellSize.Y + options.gap
	local rows = math.ceil(#self.items / columns)

	self.frame.CanvasSize = UDim2.fromOffset(0, math.max(0, rows * rowStep - options.gap))

	local firstRow = math.floor(self.frame.CanvasPosition.Y / rowStep)
	local lastRow = math.ceil((self.frame.CanvasPosition.Y + self.frame.AbsoluteSize.Y) / rowStep)
	local first = math.max(1, firstRow * columns + 1)
	local last = math.min(#self.items, (lastRow + 1) * columns)

	for index in self.active do
		if index < first or index > last then
			self:release(index)
		end
	end

	for index = first, last do
		local cell = self.active[index]

		if not cell then
			cell = table.remove(self.spare) or options.createCell()
			cell.Size = UDim2.fromOffset(options.cellSize.X, options.cellSize.Y)
			cell.Parent = self.frame
			self.active[index] = cell
		end

		local column = (index - 1) % columns
		local row = (index - 1) // columns
		cell.Position = UDim2.fromOffset(column * (options.cellSize.X + options.gap), row * rowStep)
		options.bindCell(cell, self.items[index], index)
		cell.Visible = true
	end

	self:keepFocus(first, last)
end

--[[
	Replaces every item at once and renders once; pass a new array, not a mutated one.

	@param items { any } -- the records to show, in display order
]]
function VirtualGrid.setItems(self: Grid, items: { any })
	self.items = items

	for index in self.active do
		self:release(index)
	end

	self:render()
end

--[[
	Disconnects the listeners and destroys every cell the grid created.
]]
function VirtualGrid.destroy(self: Grid)
	for _, connection in self.connections do
		connection:Disconnect()
	end

	for index in self.active do
		self:release(index)
	end

	for _, cell in self.spare do
		cell:Destroy()
	end

	table.clear(self.connections)
	table.clear(self.spare)
end

--[[
	Builds a grid on a ScrollingFrame that has no layout object of its own.

	@param frame ScrollingFrame -- the frame to fill
	@param options Options -- cell size in px, gap in px, and the create and bind callbacks
	@return Grid
]]
function VirtualGrid.new(frame: ScrollingFrame, options: Options): Grid
	assert(not frame:FindFirstChildWhichIsA("UIGridLayout"), "VirtualGrid positions cells itself; remove the UIGridLayout")
	assert(options.cellSize.X > 0 and options.cellSize.Y > 0 and options.gap >= 0, "cellSize must be positive and gap non-negative")

	frame.AutomaticCanvasSize = Enum.AutomaticSize.None

	local self = setmetatable({
		frame = frame,
		options = options,
		items = {},
		active = {},
		spare = {},
		connections = {},
	}, VirtualGrid)

	table.insert(self.connections, frame:GetPropertyChangedSignal("CanvasPosition"):Connect(function()
		self:render()
	end))
	table.insert(self.connections, frame:GetPropertyChangedSignal("AbsoluteSize"):Connect(function()
		self:render()
	end))

	return self
end


-- // INITIALIZATION // --
return VirtualGrid
```

A bind function that owns every field of its cell, including the empty state that `release` requests with `item = nil`:

```lua
local function bindCell(cell: GuiObject, item: any?, index: number)
	local icon = cell:FindFirstChild("Icon") :: ImageLabel
	local count = cell:FindFirstChild("Count") :: TextLabel

	if item == nil then
		icon.Image = ""
		count.Text = ""
		cell:SetAttribute("ItemIndex", nil)
		return
	end

	icon.Image = string.format("rbxthumb://type=Asset&id=%d&w=150&h=150", item.assetId)
	count.Text = if item.count > 1 then "x" .. item.count else ""
	cell:SetAttribute("ItemIndex", index)
end
```

Read the clicked item from the `ItemIndex` attribute at click time, never from a value captured when the cell was created, because the cell shows a different item after a scroll.

## Gamepad focus

Recycled cells keep their `Selectable` state but change content under the selection. After each render, `keepFocus` moves `GuiService.SelectedObject` off a parked cell onto the first shown cell **[Heuristic]**. Set the first focus when the screen opens; the grid only keeps focus valid.

## Proof

1. Fill the grid with `1000` items in Play and confirm the cell count under the frame never exceeds the visible rows plus one, times the columns.
2. Scroll to the end and back and confirm no cell shows a previous item's icon or count.
3. Capture a MicroProfiler frame while flinging the list on the lowest-end target device and compare it with a plain `UIGridLayout` build of the same list.
4. Run `check_luau` on the module and the bind function.
