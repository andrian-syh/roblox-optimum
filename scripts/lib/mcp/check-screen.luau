--!strict
-- Finds the faults in screens that a screenshot hides, on several simulated devices. It changes nothing in the place.
-- studio-checks.mjs fills in the two settings and runs this in the Edit datamodel, or on the client of a playtest.

local SCREEN = ""
local DEVICES = true

local ContentProvider = game:GetService("ContentProvider")
local CoreGui = game:GetService("CoreGui")
local GuiService = game:GetService("GuiService")
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local Simulator = game:GetService("StudioDeviceSimulatorService")
local StarterGui = game:GetService("StarterGui")
local TextService = game:GetService("TextService")
local UserInputService = game:GetService("UserInputService")

type Area = { low: Vector2, high: Vector2 }
type Limit = { area: Area, name: string, path: string, scrolls: boolean }
type Piece = {
	item: GuiObject, name: string, order: number, words: any, press: boolean, limit: Limit,
	box: Area, ink: Area, -- the letters of a text, else the box
	hit: Area, seen: Area, -- what the frames around it leave of the box and of the ink
	layer: Instance, -- what has to be open to show it, so that only pieces of one layer can collide
	paint: number, color: Color3, picture: boolean, isBroken: boolean,
}
type Child = { item: GuiObject, index: number, z: number }
type Screen = { gui: ScreenGui, layer: Instance, copy: boolean }
type View = { label: string, touch: boolean, device: string?, upright: boolean }
type Found = { detail: string, worst: number, views: { string }, times: { [string]: number } }

local TOUCH = 44 -- px, the floor of check_ui_spec
local SMALLEST_TEXT = 9 -- px, below which Roblox's docs call text unreadable
local TOP_BAR = 58 -- px, which the Edit view does not show
local TOP_BAR_BUTTONS = 164 -- px that Roblox's own buttons take at its left end
local SLACK = 1.5 -- px that rounding can cost
local SOLID = 0.05 -- transparency
local SHOWN = 8
local NEW_TEXT = { Label = true, Button = true, TextBox = true }
local PRESSURE = { "get it now", "last chance", "act now", "before it's gone", "before it’s gone", "hurry", "don't miss" }
local OF_ROBLOX = { TouchGui = true, AbilitiesGui = true, ProximityPrompts = true, BubbleChat = true, Chat = true, Freecam = true }
local KINDS = {
	{ "empty", "FIX has no size, so nobody sees it; set Size or AutomaticSize" },
	{ "cut", "FIX is cut off; keep it inside the screen and inside its frame" },
	{ "lost", "FIX lies where nobody can scroll to; set AutomaticCanvasSize, or use a ScrollingFrame" },
	{ "under", "FIX lies under Roblox's top bar or a cutout of the device; keep ScreenInsets at CoreUISafeInsets" },
	{ "spill", "FIX text is larger than its box; give it room, TextWrapped, or fewer words" },
	{ "tiny", "FIX text too small to read; set TextSize, or a UITextSizeConstraint with MinTextSize" },
	{ "touch", "FIX smaller than 44 px, so thumbs miss it; make the button larger, not only its picture" },
	{ "buttons", "FIX two buttons share a spot, so a press hits the wrong one; move them apart" },
	{ "texts", "FIX two texts lie on each other; move one" },
	{ "faint", "FIX too little contrast between text and background, which needs 4.5, or 3 for large text; change a color or add a UIStroke" },
	{ "new", "FIX still shows the text of a new object" },
	{ "picture", "FIX image did not load; use an id that exists and that this game may use" },
	{ "world", "LOOK readable over some backgrounds only; add a darker panel or a UIStroke" },
	{ "unclear", "LOOK under a text, where no number can judge the contrast; look at a screenshot" },
	{ "over", "LOOK hides other pieces or part of a text; right for an open window, wrong for a background, a badge, or a label" },
	{ "parked", "LOOK waits outside the screen; right for a panel that slides in" },
	{ "emoji", "LOOK uses an emoji as an icon, which looks different on each device; use images of one icon set" },
	{ "later", "LOOK not measured, because the Edit view has no top bar; start a playtest and check again" },
	{ "jump", "LOOK lies where touch screens show the jump button; right in a window that covers the controls" },
	{ "pressure", "LOOK presses players to buy; Roblox asks for neutral words where minors play, such as See Price" },
}

local isPlaying = RunService:IsRunning()
local root: any = if isPlaying then (Players.LocalPlayer :: any).PlayerGui else StarterGui
local screens: { Screen } = {}
local findings: { [string]: { [string]: Found } } = {}

local function area(low: Vector2, high: Vector2): Area
	return { low = low, high = high }
end

local function shared(a: Area, b: Area): Area
	return area(a.low:Max(b.low), a.high:Min(b.high))
end

local function meets(a: Area, b: Area): boolean
	local both = shared(a, b)
	local size = both.high - both.low
	return math.min(size.X, size.Y) > SLACK
end

local function middle(one: Area): Vector2
	return (one.low + one.high) / 2
end

local function holds(one: Area, point: Vector2): boolean
	return point:Max(one.low):Min(one.high) == point
end

-- How far an area sticks out of another one.
local function beyond(inner: Area, outer: Area): number
	local low, high = outer.low - inner.low, inner.high - outer.high
	return math.max(low.X, low.Y, high.X, high.Y)
end

local function note(kind: string, view: View, name: string, detail: string, amount: number)
	local same = findings[kind] or {}
	local found: Found = same[name] or { detail = detail, worst = amount, views = {}, times = {} }
	if not found.times[view.label] then
		table.insert(found.views, view.label)
	end
	if amount > found.worst then
		found.detail, found.worst = detail, amount
	end
	found.times[view.label] = (found.times[view.label] or 0) + 1
	same[name] = found
	findings[kind] = same
end

-- The outermost frame with the same fault, so that one wrong panel makes one line and not one for each of its pieces.
local function sourceOf(piece: Piece, pieceOf: { [Instance]: Piece }, isWrong: (Area) -> boolean): Piece
	local source, outer = piece, pieceOf[piece.item.Parent :: Instance]
	while outer do
		source = if isWrong(outer.box) then outer else source
		outer = pieceOf[outer.item.Parent :: Instance]
	end
	return source
end

-- A styled property keeps its plain value when it is read directly.
local function styled(item: Instance, property: string): any
	return item:GetStyled(property)
end

-- The box without its UIPadding.
local function insideOf(item: GuiObject, box: Area): Area
	local padding = item:FindFirstChildWhichIsA("UIPadding")
	if not padding then
		return box
	end
	local size = box.high - box.low
	local low = Vector2.new(padding.PaddingLeft.Scale * size.X + padding.PaddingLeft.Offset, padding.PaddingTop.Scale * size.Y + padding.PaddingTop.Offset)
	local high = Vector2.new(padding.PaddingRight.Scale * size.X + padding.PaddingRight.Offset, padding.PaddingBottom.Scale * size.Y + padding.PaddingBottom.Offset)
	return area(box.low + low, box.high - high)
end

-- The place of the letters, because a label is often far wider than its text.
local function inkOf(words: any, box: Area): Area
	local room, bounds = insideOf(words, box), words.TextBounds
	local across, down = styled(words, "TextXAlignment"), styled(words, "TextYAlignment")
	local x = if across == Enum.TextXAlignment.Left then 0 elseif across == Enum.TextXAlignment.Right then 1 else 0.5
	local y = if down == Enum.TextYAlignment.Top then 0 elseif down == Enum.TextYAlignment.Bottom then 1 else 0.5
	local start = room.low + (room.high - room.low - bounds) * Vector2.new(x, y)
	return area(start, start + bounds)
end

local function wordsOf(item: GuiObject): any
	if not (item:IsA("TextLabel") or item:IsA("TextButton") or item:IsA("TextBox")) then
		return nil
	end
	local shows = string.find(item.ContentText, "%S") and item.MaxVisibleGraphemes ~= 0 and styled(item, "TextTransparency") < 0.9
	return if shows then item else nil
end

-- Signs such as a check mark or a cross are plain text unless U+FE0F asks for the colored picture.
local function isEmoji(text: string): boolean
	local hasPicture = false
	for _, code in utf8.codes(text) do
		if code >= 0x1F000 or code == 0xFE0F then
			hasPicture = true
		elseif code > 32 and code ~= 0x200D and not (code >= 0x2600 and code <= 0x27BF) then
			return false
		end
	end
	return hasPicture
end

local function measureText(words: any, size: number, width: number): Vector2
	local params = Instance.new("GetTextBoundsParams")
	params.Text, params.RichText, params.Font, params.Size, params.Width = words.Text, words.RichText, styled(words, "FontFace"), size, width
	local ok, bounds = pcall(TextService.GetTextBoundsAsync, TextService, params)
	return if ok then bounds else words.TextBounds
end

-- The height of one line on the screen. TextScaled does not say what it chose, so this tries how many lines the text takes.
local function textHeight(words: any, width: number): number
	local bounds = words:FindFirstChildWhichIsA("UITextSizeConstraint")
	if styled(words, "TextScaled") then
		if bounds and not words.TextFits then
			return bounds.MinTextSize
		end
		local natural = measureText(words, 100, 100000)
		local _, breaks = string.gsub(words.ContentText, "\n", "")
		for lines = breaks + 1, 20 do
			local size = words.TextBounds.Y / lines / (natural.Y / (breaks + 1)) * 100
			if natural.X * size / 100 <= lines * width then
				return size
			end
		end
	end
	local scale = 1
	local current: Instance? = words
	while current and not current:IsA("LayerCollector") do
		local own = current:FindFirstChildWhichIsA("UIScale")
		scale *= if own then own.Scale else 1
		current = current.Parent
	end
	local size = styled(words, "TextSize")
	return (if bounds then math.clamp(size, bounds.MinTextSize, bounds.MaxTextSize) else size) * scale
end

-- Every piece of one screen, in the order in which the engine draws them.
local function readScreen(screen: Screen, all: Area, shift: Vector2): { Piece }
	local pieces: { Piece } = {}
	local function visit(parent: Instance, path: string, layer: Instance, window: Area, limit: Limit)
		local children: { Child } = {}
		for index, child in parent:GetChildren() do
			if child:IsA("GuiObject") then
				table.insert(children, { item = child, index = index, z = styled(child, "ZIndex") })
			elseif child:IsA("Folder") then
				visit(child, `{path}.{child.Name}`, layer, window, limit)
			end
		end
		table.sort(children, function(a: Child, b: Child)
			return if a.z == b.z then a.index < b.index else a.z < b.z
		end)
		for _, child in children do
			local item: any = child.item
			local isClosed = not styled(item, "Visible") or (item:IsA("CanvasGroup") and styled(item, "GroupTransparency") > 0.9)
			local itsLayer = if isClosed then item else layer
			local start = item.AbsolutePosition + shift
			local box = area(start, start + item.AbsoluteSize)
			local words = wordsOf(item)
			local ink = if words then inkOf(words, box) else box
			local isImage = (item:IsA("ImageLabel") or item:IsA("ImageButton")) and styled(item, "ImageTransparency") < 0.9
				and (styled(item, "Image") ~= "" or item.ImageContent.SourceType ~= Enum.ContentSourceType.None)
			local isPress = (item:IsA("GuiButton") and styled(item, "Active")) or (item:IsA("TextBox") and item.TextEditable)
			table.insert(pieces, {
				item = item, name = `{path}.{item.Name}`, order = 0, words = words, press = isPress and styled(item, "Interactable"), limit = limit,
				box = box, ink = ink, hit = shared(box, window), seen = shared(ink, window), layer = itsLayer,
				paint = styled(item, "BackgroundTransparency"), color = styled(item, "BackgroundColor3"),
				picture = isImage or item:IsA("ViewportFrame") or item:IsA("VideoFrame") or item:FindFirstChildWhichIsA("UIGradient") ~= nil,
				isBroken = false,
			} :: Piece)
			local itsWindow, itsLimit = window, limit
			if item:IsA("ScrollingFrame") then
				local origin = start - item.CanvasPosition
				itsWindow = shared(window, box)
				itsLimit = { area = area(origin, origin + item.AbsoluteCanvasSize:Max(item.AbsoluteWindowSize)), name = item.Name, path = `{path}.{item.Name}`, scrolls = true }
			elseif styled(item, "ClipsDescendants") or item:IsA("CanvasGroup") then
				local isList = item:FindFirstChildWhichIsA("UIListLayout") or item:FindFirstChildWhichIsA("UIGridLayout")
				itsWindow = shared(window, box)
				itsLimit = { area = shared(limit.area, box), name = item.Name, path = `{path}.{item.Name}`, scrolls = isList ~= nil }
			end
			visit(item, `{path}.{item.Name}`, itsLayer, itsWindow, itsLimit)
		end
	end
	visit(screen.gui, screen.gui.Name, screen.layer, all, { area = all, name = "the screen", path = "", scrolls = false })
	if screen.gui.ZIndexBehavior == Enum.ZIndexBehavior.Global then
		for index, piece in pieces do
			piece.order = index
		end
		table.sort(pieces, function(a: Piece, b: Piece)
			return if a.item.ZIndex == b.item.ZIndex then a.order < b.order else a.item.ZIndex < b.item.ZIndex
		end)
	end
	return pieces
end

-- The lowest and the highest contrast of a text over any 3D world behind it, or the image or gradient that decides instead.
local function contrastOf(pieces: { Piece }, piece: Piece): (number, number, Piece?)
	local words = piece.words
	local point, gathered, left = middle(piece.ink), Vector3.zero, 1
	for order = piece.order, 1, -1 do
		local under = pieces[order]
		if (under.layer == piece.layer or piece.item:IsDescendantOf(under.item)) and holds(under.box, point) then
			if under.picture then
				return 0, 0, under
			end
			gathered += Vector3.new(under.color.R, under.color.G, under.color.B) * left * (1 - under.paint)
			left *= under.paint
			if left < SOLID then
				break
			end
		end
	end
	local lowest: number, highest: number = math.huge, 0
	for _, world in { Vector3.zero, Vector3.one } do
		local back = gathered + world * left
		local ground: any = Color3.new(back.X, back.Y, back.Z)
		local ratio: number = ground:Lerp(styled(words, "TextColor3"), 1 - styled(words, "TextTransparency")):GetContrastRatio(ground)
		lowest, highest = math.min(lowest, ratio), math.max(highest, ratio)
	end
	return lowest, highest, nil
end

local function checkAlone(pieces: { Piece }, pieceOf: { [Instance]: Piece }, piece: Piece, view: View, all: Area, safe: Area, top: Area, jump: Area?)
	local item, name, words, press = piece.item :: any, piece.name, piece.words, piece.press
	local size = piece.box.high - piece.box.low
	if item:IsA("ImageLabel") or item:IsA("ImageButton") then
		local image = styled(item, "Image")
		local status = if image ~= "" then ContentProvider:GetAssetFetchStatus(image) else nil
		if status == Enum.AssetFetchStatus.Failure or status == Enum.AssetFetchStatus.TimedOut then
			note("picture", view, name, image, 1)
		end
	end
	if not (words or press or item:IsA("ScrollingFrame")) then
		return
	elseif math.min(size.X, size.Y) < 1 then
		piece.isBroken = true
		if piece.layer ~= item then
			note("empty", view, name, string.format("%.0f x %.0f px", size.X, size.Y), 1)
		end
		return
	end

	local room = insideOf(item, piece.box)
	local width, height = room.high.X - room.low.X, room.high.Y - room.low.Y
	local letters = if words then textHeight(words, width) else 0
	if words and not words.TextFits and styled(words, "TextTruncate") == Enum.TextTruncate.None and not words:IsA("TextBox") then
		local wraps = styled(words, "TextWrapped")
		local needs = if wraps then measureText(words, letters, math.max(width, 1)) else words.TextBounds
		-- A line is taller than its letters, so half a letter over the edge still looks right.
		if (not wraps and needs.X > width + SLACK) or needs.Y > height + letters / 2 then
			piece.isBroken = true
			note("spill", view, name, string.format("needs %.0f x %.0f px, has %.0f x %.0f", needs.X, needs.Y, width, height), math.max(needs.X - width, needs.Y - height))
		end
	end

	local limit, isOnScreen = piece.limit, piece.limit.area == all
	local body = if press or piece.isBroken then piece.box else piece.ink
	local out = beyond(body, limit.area)
	if out > SLACK then
		piece.isBroken = true
		if limit.scrolls then
			note("lost", view, limit.path, `such as {item.Name}`, out)
			return
		end
		local source = sourceOf(piece, pieceOf, function(box: Area): boolean
			return beyond(box, limit.area) > SLACK and beyond(limit.area, box) > SLACK
		end)
		if meets(body, limit.area) then
			local most = beyond(if source == piece then body else source.box, limit.area)
			note("cut", view, source.name, string.format("%.0f px past the edge of %s", most, limit.name), most)
		elseif isOnScreen then
			note("parked", view, source.name, "", 1)
		end
		return
	elseif isOnScreen and math.min(beyond(body, safe), beyond(body, top)) > SLACK then
		local source = sourceOf(piece, pieceOf, function(box: Area): boolean
			return math.min(beyond(box, safe), beyond(box, top)) > SLACK and beyond(safe, box) > SLACK
		end)
		note("under", view, source.name, `with {item.Name}`, 1)
	end
	if press and view.touch and math.min(size.X, size.Y) < TOUCH - 0.5 then
		note("touch", view, name, string.format("%.0f x %.0f px", size.X, size.Y), -math.min(size.X, size.Y))
	end
	if press and jump and piece.layer == root and meets(piece.hit, jump) and beyond(safe, piece.box) > SLACK then
		note("jump", view, name, "", 1)
	end
	if not words then
		return
	end
	if letters < SMALLEST_TEXT then
		note("tiny", view, name, string.format("%.0f px", letters), -letters)
	end
	if NEW_TEXT[words.Text] and piece.layer == root then
		note("new", view, name, `"{words.Text}"`, 1)
	end
	if isEmoji(words.ContentText) then
		note("emoji", view, name, words.ContentText, 1)
		return
	end
	local said = string.lower(words.ContentText)
	for _, phrase in PRESSURE do
		if string.find(said, phrase, 1, true) then
			note("pressure", view, name, `"{words.ContentText}"`, 1)
			break
		end
	end
	local stroke = words:FindFirstChildWhichIsA("UIStroke")
	local hasEdge = (stroke and stroke.Enabled and stroke.Transparency < 0.5) or styled(words, "TextStrokeTransparency") < 0.5
	if hasEdge or not meets(piece.seen, piece.seen) then
		return
	end
	local low, high, picture = contrastOf(pieces, piece)
	if picture then
		note("unclear", view, picture.name, `such as {piece.name}`, 1)
	else
		local isLarge = letters >= 24 or (letters >= 18.5 and styled(words, "FontFace").Weight.Value >= 700)
		local needed = if isLarge or not styled(item, "Interactable") then 3 else 4.5
		if high < needed then
			note("faint", view, name, string.format("%.1f", high), -high)
		elseif low < needed then
			note("world", view, name, string.format("%.1f at worst", low), -low)
		end
	end
end

-- Whether a piece that is drawn after the first and before the last hides the first one at a point.
local function isHidden(pieces: { Piece }, lower: Piece, last: number, point: Vector2): boolean
	for order = lower.order + 1, last do
		local between = pieces[order]
		if between.layer == lower.layer and (between.paint < 0.3 or between.picture) and holds(between.box, point) then
			return true
		end
	end
	return false
end

local function checkPairs(pieces: { Piece }, view: View)
	local content: { Piece } = {}
	for _, piece in pieces do
		if (piece.words or piece.press) and not piece.isBroken and meets(piece.hit, piece.hit) and piece.item.AbsoluteRotation % 180 == 0 then
			table.insert(content, piece)
		end
	end
	for index, lower in content do
		if index % 50 == 0 then
			task.wait()
		end
		local cover: Piece? = nil
		local body = if lower.words then lower.seen else lower.hit
		for order = lower.order + 1, #pieces do
			local upper = pieces[order]
			if upper.layer == lower.layer and upper.paint <= SOLID and meets(body, upper.hit) and (lower.words or beyond(body, upper.hit) <= SLACK) then
				cover = upper
				break
			end
		end
		if cover then
			note("over", view, cover.name, `such as {lower.name}`, 1)
			if beyond(body, cover.hit) <= SLACK then
				continue
			end
		end
		for next = index + 1, #content do
			local upper = content[next]
			if upper.layer ~= lower.layer or not meets(lower.hit, upper.hit) then
				continue
			end
			local pair = `{lower.name} and {upper.name}`
			if lower.press and upper.press and not upper.item:IsDescendantOf(lower.item) then
				local a, b = lower.box.high - lower.box.low, upper.box.high - upper.box.low
				local isNested = beyond(upper.box, lower.box) <= SLACK or beyond(lower.box, upper.box) <= SLACK
				local ratio = (a.X * a.Y) / (b.X * b.Y)
				if (not isNested or (ratio > 0.7 and ratio < 1.4)) and not isHidden(pieces, lower, upper.order - 1, middle(shared(lower.hit, upper.hit))) then
					note("buttons", view, pair, "", 1)
				end
			elseif lower.words and upper.words and lower.words.Text ~= upper.words.Text and meets(lower.seen, upper.seen) then
				if not isHidden(pieces, lower, upper.order, middle(shared(lower.seen, upper.seen))) then
					note("texts", view, pair, "", 1)
				end
			end
		end
	end
end

-- The screens to measure. A closed one has no current size, so an open copy takes its place outside the place's own folders.
local function chooseScreens()
	for _, item in root:GetDescendants() do
		if not item:IsA("ScreenGui") or OF_ROBLOX[item.Name] or (SCREEN ~= "" and item.Name ~= SCREEN) then
			continue
		elseif not isPlaying and item.ScreenInsets == Enum.ScreenInsets.TopbarSafeInsets then
			findings.later = findings.later or {}
			findings.later[item.Name] = { detail = "", worst = 0, views = {}, times = {} }
			continue
		elseif item.Enabled then
			table.insert(screens, { gui = item, layer = root, copy = false })
			continue
		end
		local copy = item:Clone()
		if copy then
			for _, inner in copy:GetDescendants() do
				if inner:IsA("LuaSourceContainer") then
					inner:Destroy()
				end
			end
			local link = root:FindFirstChildWhichIsA("StyleLink")
			if link and not copy:FindFirstChildWhichIsA("StyleLink") then
				link:Clone().Parent = copy
			end
			copy.Enabled, copy.Parent = true, CoreGui
			table.insert(screens, { gui = copy, layer = copy :: Instance, copy = true })
		end
	end
	table.sort(screens, function(a: Screen, b: Screen)
		return a.gui.DisplayOrder < b.gui.DisplayOrder
	end)
end

-- The smallest and the largest phone, which also has a cutout, a small tablet, and a TV, in the orientations the game allows.
local function chooseViews(): { View }
	local ids: { string } = Simulator:GetDeviceListAsync() :: any
	local infos: { [string]: any } = {}
	local left = #ids
	for _, id in ids do
		task.spawn(function()
			pcall(function()
				infos[id] = Simulator:GetDeviceInfoAsync(id)
			end)
			left -= 1
		end)
	end
	while left > 0 do
		task.wait()
	end
	local function pick(form: Enum.DeviceForm, sign: number): string?
		local best, least = nil :: string?, math.huge
		for _, id in ids do
			local info = infos[id]
			if info and info.DeviceForm == form and not info.IsCustom and info.Width * info.Height * sign < least then
				best, least = id, info.Width * info.Height * sign
			end
		end
		return best
	end
	local views: { View } = {}
	local function add(label: string, touch: boolean, device: string?, upright: boolean)
		if device then
			table.insert(views, { label = if upright then `{label} upright` else label, touch = touch, device = device, upright = upright })
		end
	end
	local isUpright = root.ScreenOrientation == Enum.ScreenOrientation.Portrait
	if root.ScreenOrientation == Enum.ScreenOrientation.Sensor then
		add("phone", true, pick(Enum.DeviceForm.Phone, 1), true)
	end
	add("phone", true, pick(Enum.DeviceForm.Phone, 1), isUpright)
	add("large phone", true, pick(Enum.DeviceForm.Phone, -1), isUpright)
	add("tablet", true, pick(Enum.DeviceForm.Tablet, 1), isUpright)
	add("TV", false, pick(Enum.DeviceForm.Console, -1), false)
	return views
end

local function settle()
	task.wait(if isPlaying then 0.5 else 0.25)
end

local function inset(kind: Enum.ScreenInsets): Area
	local rect = GuiService:GetInsetArea(kind)
	return area(rect.Min, rect.Max)
end

-- Measures all screens in the view that is set. The Edit view has no top bar, so a simulated screen gives up that height
-- there, except for the screens that reach under the bar.
local function measure(view: View): string
	local resolution = if view.device and not isPlaying then Simulator:GetResolutionAsync() else nil
	local function setHeight(less: number)
		if resolution then
			Simulator:SetResolutionAsync(resolution.X - (if view.upright then less else 0), resolution.Y - (if view.upright then 0 else less))
		end
		settle()
	end
	setHeight(TOP_BAR)
	-- The whole screen, the part that Roblox's own controls leave free, and the free strip beside the top bar buttons.
	local all, safe, top = inset(Enum.ScreenInsets.None), inset(Enum.ScreenInsets.CoreUISafeInsets), inset(Enum.ScreenInsets.TopbarSafeInsets)
	if resolution then
		all = area(all.low - Vector2.new(0, TOP_BAR), all.high)
		top = area(safe.low + Vector2.new(TOP_BAR_BUTTONS, -TOP_BAR), Vector2.new(safe.high.X, safe.low.Y))
	end
	local read: { [Screen]: { Piece } } = {}
	local tall: { Screen } = {}
	for _, screen in screens do
		if not resolution or screen.gui.ScreenInsets == Enum.ScreenInsets.CoreUISafeInsets then
			read[screen] = readScreen(screen, all, Vector2.zero)
		else
			table.insert(tall, screen)
		end
	end
	if #tall > 0 then
		setHeight(0)
		for _, screen in tall do
			read[screen] = readScreen(screen, all, Vector2.new(0, -TOP_BAR))
		end
	end

	local pieces: { Piece } = {}
	local pieceOf: { [Instance]: Piece } = {}
	for _, screen in screens do
		for _, piece in read[screen] do
			table.insert(pieces, piece)
			piece.order, pieceOf[piece.item] = #pieces, piece
		end
	end
	local jump: Area? = nil
	if view.touch then
		-- Size and place of the default jump button, from Roblox's own player scripts.
		local isSmall = math.min(safe.high.X - safe.low.X, safe.high.Y - safe.low.Y + TOP_BAR) <= 500
		local corner = safe.high - (if isSmall then Vector2.new(95, 90) else Vector2.new(170, 210))
		jump = area(corner, corner + Vector2.one * (if isSmall then 70 else 120))
	end
	for index, piece in pieces do
		checkAlone(pieces, pieceOf, piece, view, all, safe, top, jump)
		if index % 200 == 0 then
			task.wait()
		end
	end
	checkPairs(pieces, view)
	local whole = all.high - all.low
	return string.format("%s %.0f x %.0f", view.label, whole.X, whole.Y)
end

-- Asks for every image, because the engine only reports the images it has tried to load.
local function loadImages()
	local images = {}
	for _, screen in screens do
		for _, item in screen.gui:GetDescendants() do
			if item:IsA("ImageLabel") or item:IsA("ImageButton") then
				table.insert(images, item)
			end
		end
	end
	local isDone = #images == 0
	task.spawn(function()
		pcall(function()
			ContentProvider:PreloadAsync(images)
		end)
		isDone = true
	end)
	local started = os.clock()
	while not isDone and os.clock() - started < 8 do
		task.wait(0.1)
	end
end

-- Measures on each device, and gives Studio back the one it had.
local function sweep(): { string }
	local device, turn = Simulator:GetDeviceAsync(), Simulator:GetOrientationAsync()
	local isSimulating = device ~= "default"
	local resolution = if isSimulating then Simulator:GetResolutionAsync() else Vector2.zero
	local density = if isSimulating then Simulator:GetPixelDensityAsync() else 0
	local views: { View } = if DEVICES
		then chooseViews()
		else { { label = "this view", touch = UserInputService.PreferredInput == Enum.PreferredInput.Touch, device = if isSimulating then device else nil, upright = turn == Enum.ScreenOrientation.Portrait } }
	local measured = {}
	local ok, problem = pcall(function()
		for _, view in views do
			if DEVICES then
				Simulator:SetDeviceAsync(view.device :: string)
				if view.touch then
					Simulator:SetOrientationAsync(if view.upright then Enum.ScreenOrientation.Portrait else Enum.ScreenOrientation.LandscapeLeft)
				end
			end
			table.insert(measured, measure(view))
		end
	end)
	if DEVICES then
		Simulator:SetDeviceAsync(device)
	end
	if isSimulating then
		pcall(function()
			Simulator:SetOrientationAsync(turn)
		end)
		Simulator:SetResolutionAsync(resolution.X, resolution.Y)
		Simulator:SetPixelDensityAsync(density)
	end
	return if ok then measured else error(problem, 0)
end

local function report(measured: { string }): string
	local lines = {}
	for _, kind in KINDS do
		local list = {}
		for name, found in findings[kind[1]] or {} :: { [string]: Found } do
			local most = 0
			for _, times in found.times do
				most = math.max(most, times)
			end
			local often = if most > 1 then ` ({most} pieces)` else ""
			local detail = if found.detail == "" then "" else `, {found.detail}`
			local where = if #found.views % #measured == 0 then "" else ` on {table.concat(found.views, ", ")}`
			table.insert(list, name .. often .. detail .. where)
		end
		if #list > 0 then
			table.sort(list)
			local more = if #list > SHOWN then `\n  - and {#list - SHOWN} more` else ""
			table.insert(lines, `{kind[2]} ({#list}):\n  - {table.concat(list, "\n  - ", 1, math.min(#list, SHOWN))}{more}`)
		end
	end
	local head = `SCREEN CHECK of {root.Name}, {#screens} {if #screens == 1 then "screen" else "screens"}, measured on {table.concat(measured, ", ")}.`
	if #lines == 0 then
		return `{head}\nNo faults found. Now look at one screenshot for the style, and press the main button in a playtest.`
	end
	return `{head}\n{table.concat(lines, "\n")}`
end

local ok, result = pcall(function(): string
	chooseScreens()
	if #screens > 0 then
		loadImages()
		return report(sweep())
	end
	local wanted = if SCREEN == "" then "no ScreenGui" else `no ScreenGui named {SCREEN}`
	return `SCREEN CHECK: {root.Name} holds {wanted} to measure.` .. if isPlaying then "" else " When scripts build the UI, start a playtest and call this again."
end)
for _, screen in screens do
	if screen.copy then
		screen.gui:Destroy()
	end
end
return if ok then result else error(result, 0)
