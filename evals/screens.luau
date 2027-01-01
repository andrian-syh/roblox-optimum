-- Two sets of screens for check_screen. Every piece in Faults has the fault in its name, and every piece in
-- Lookalikes resembles one and is right, so the check must not name it.

local StarterGui = game:GetService("StarterGui")

assert(game.GameId == 0, "the test place must be a local one")

local WHITE, INK, PANEL = Color3.new(1, 1, 1), Color3.fromRGB(28, 30, 38), Color3.fromRGB(244, 244, 248)
local LONG = "Collect every gem in the old mine before the lift starts again"

local function make(class, parent, properties)
	local item = Instance.new(class)
	if item:IsA("GuiObject") then
		item.BorderSizePixel = 0
		item.BackgroundTransparency = if item:IsA("Frame") then 0 else 1
		item.BackgroundColor3 = PANEL
	end
	if item:IsA("TextLabel") or item:IsA("TextButton") then
		item.TextColor3, item.TextSize, item.Text = INK, 18, ""
	end
	for name, value in properties do
		item[name] = value
	end
	item.Parent = parent
	return item
end

local function screen(name, properties)
	local item = make("ScreenGui", StarterGui, { Name = name, ResetOnSpawn = false, ZIndexBehavior = Enum.ZIndexBehavior.Sibling })
	for property, value in properties or {} do
		item[property] = value
	end
	return item
end

local function at(x, y)
	return UDim2.fromScale(x, y)
end

local function px(x, y)
	return UDim2.fromOffset(x, y)
end

-- A list with ten rows of 44 px in a window of 150 px.
local function list(parent, name, position, canvas)
	local frame = make("ScrollingFrame", parent, { Name = name, Position = position, Size = px(150, 150), BackgroundTransparency = 0 })
	for property, value in canvas do
		frame[property] = value
	end
	make("UIListLayout", frame, { SortOrder = Enum.SortOrder.LayoutOrder })
	for index = 1, 10 do
		make("TextButton", frame, { Name = "Row" .. index, LayoutOrder = index, Size = UDim2.new(1, 0, 0, 44), Text = "Row " .. index })
	end
	return frame
end

local function plantFaults()
	local panel = make("Frame", screen("Faults"), { Name = "Panel", Size = UDim2.new(1, 0, 0, 255) })
	make("TextButton", panel, { Name = "CutOff", Position = UDim2.new(1, -60, 0, 4), Size = px(120, 48), Text = "Settings" })
	make("TextButton", panel, { Name = "TooSmall", Position = px(4, 4), Size = px(30, 30), Text = "X" })
	make("TextButton", panel, { Name = "BuyOver", Position = px(50, 4), Size = px(80, 48), Text = "Buy" })
	make("TextButton", panel, { Name = "SellOver", Position = px(110, 12), Size = px(80, 48), Text = "Sell", TextXAlignment = Enum.TextXAlignment.Right })
	make("TextLabel", panel, { Name = "TitleOver", Position = px(200, 4), Size = px(150, 30), Text = "Golden shovel" })
	make("TextLabel", panel, { Name = "PriceOver", Position = px(204, 10), Size = px(150, 30), Text = "1,200 coins" })
	make("TextLabel", panel, { Name = "Spills", Position = px(4, 70), Size = px(120, 24), Text = LONG })
	make("TextLabel", panel, { Name = "Faint", Position = px(140, 70), Size = px(120, 24), Text = "Sold out", TextColor3 = Color3.fromRGB(200, 200, 205) })
	make("TextLabel", panel, { Name = "NewObject", Position = px(140, 100), Size = px(120, 24), Text = "Label" })
	make("TextLabel", panel, { Name = "TooTiny", Position = px(140, 130), Size = px(120, 24), Text = "Ends soon", TextSize = 7 })
	make("TextLabel", panel, { Name = "Pushy", Position = px(140, 160), Size = px(200, 24), Text = "LAST CHANCE, ACT NOW" })
	make("TextButton", panel, { Name = "NoSize", Position = px(140, 190), Size = px(0, 0), Text = "Open" })
	make("ImageLabel", panel, { Name = "NoImage", Position = px(300, 70), Size = px(48, 48), Image = "rbxassetid://1" })
	make("TextLabel", panel, { Name = "Emoji", Position = px(300, 160), Size = px(40, 40), Text = "💎" })
	make("TextLabel", panel, { Name = "Behind", Position = px(296, 130), Size = px(78, 28), Text = "Level 4" })
	local art = make("ImageLabel", panel, { Name = "Art", Position = px(500, 70), Size = px(100, 60), Image = "rbxasset://textures/ui/GuiImagePlaceholder.png" })
	make("TextLabel", art, { Name = "OnArt", Size = at(1, 1), Text = "Tier 2" })
	make("TextLabel", panel, { Name = "HalfHidden", Position = px(380, 110), Size = px(100, 30), Text = "Inventory" })
	make("TextLabel", panel, { Name = "Badge", Position = px(460, 106), Size = px(24, 24), Text = "3", TextSize = 14, BackgroundTransparency = 0, BackgroundColor3 = Color3.fromRGB(160, 20, 20), TextColor3 = WHITE })
	make("Frame", panel, { Name = "Cover", Position = px(290, 120), Size = px(90, 40), ZIndex = 5 })
	local title = make("TextLabel", panel, { Name = "NoRoom", Position = px(380, 70), Size = px(70, 24), Text = LONG, TextScaled = true })
	make("UITextSizeConstraint", title, { MinTextSize = 14 })
	list(panel, "DeadEnd", px(4, 100), { CanvasSize = px(0, 200) })
	local wide = make("Frame", screen("FaultsPanel", { Enabled = false }), { Name = "TooWide", AnchorPoint = Vector2.new(0.5, 0.5), Position = at(0.5, 0.5), Size = px(460, 120) })
	for index = 1, 3 do
		make("TextButton", wide, { Name = "Choice" .. index, Position = px(index * 150 - 145, 30), Size = px(140, 60), Text = "Choice " .. index })
	end
	local hud = screen("FaultsHud", { ScreenInsets = Enum.ScreenInsets.None, DisplayOrder = 1 })
	make("TextLabel", hud, { Name = "UnderTopBar", Position = px(60, 6), Size = px(120, 24), Text = "Round 3", TextStrokeTransparency = 0 })
	local glass = make("Frame", hud, { Name = "Glass", AnchorPoint = Vector2.new(0, 1), Position = UDim2.new(0, 4, 1, -4), Size = px(120, 30), BackgroundColor3 = Color3.new(), BackgroundTransparency = 0.7 })
	make("TextLabel", glass, { Name = "OverWorld", Size = at(1, 1), Text = "12 kills", TextColor3 = WHITE })
	make("TextButton", hud, { Name = "OnJump", AnchorPoint = Vector2.new(1, 1), Position = UDim2.new(1, -40, 1, -30), Size = px(60, 60), Text = "Dash", BackgroundTransparency = 0 })
end

local function plantLookalikes()
	local good = screen("Lookalikes")
	make("Frame", good, { Name = "Backdrop", AnchorPoint = Vector2.new(0.5, 0.5), Position = at(0.5, 0.5), Size = at(1.4, 1.6) })
	local panel = make("Frame", good, { Name = "Panel", Size = at(1, 1) })
	make("TextLabel", panel, { Name = "Shadow", Position = px(6, 6), Size = px(150, 30), Text = "Golden shovel", TextColor3 = Color3.fromRGB(90, 90, 100) })
	make("TextLabel", panel, { Name = "Title", Position = px(4, 4), Size = px(150, 30), Text = "Golden shovel" })
	make("TextLabel", panel, { Name = "LongName", Position = px(4, 40), Size = px(120, 24), Text = LONG, TextTruncate = Enum.TextTruncate.AtEnd })
	make("TextLabel", panel, { Name = "Scaled", Position = px(160, 30), Size = px(190, 34), Text = "Mine and collect", TextScaled = true })
	make("TextLabel", panel, { Name = "WideBox", Position = px(4, 70), Size = UDim2.new(1, -8, 0, 30), Text = "Left", TextXAlignment = Enum.TextXAlignment.Left })
	make("TextLabel", panel, { Name = "AlsoWide", Position = px(4, 70), Size = UDim2.new(1, -8, 0, 30), Text = "Right", TextXAlignment = Enum.TextXAlignment.Right })
	local card = make("ImageButton", panel, { Name = "Card", Position = px(170, 110), Size = px(130, 130), BackgroundTransparency = 0, BackgroundColor3 = WHITE })
	make("TextLabel", card, { Name = "Name", Size = UDim2.new(1, 0, 0, 30), Text = "Shovel" })
	make("TextButton", card, { Name = "Buy", AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.new(0.5, 0, 1, -4), Size = px(100, 46), Text = "Buy", BackgroundTransparency = 0, BackgroundColor3 = Color3.fromRGB(24, 110, 60), TextColor3 = WHITE })
	local mail = make("TextButton", panel, { Name = "Mail", Position = px(180, 264), Size = px(90, 46), Text = "Mail" })
	make("TextLabel", mail, { Name = "Badge", AnchorPoint = Vector2.new(0.5, 0.5), Position = at(1, 0), Size = px(20, 20), Text = "3", TextSize = 12, BackgroundTransparency = 0, BackgroundColor3 = Color3.fromRGB(160, 20, 20), TextColor3 = WHITE })
	local bar = make("Frame", panel, { Name = "Bar", Position = px(310, 110), Size = px(50, 24), BackgroundColor3 = INK })
	make("Frame", bar, { Name = "Fill", Size = at(0.6, 1), BackgroundColor3 = Color3.fromRGB(150, 30, 30) })
	make("TextLabel", bar, { Name = "Amount", Size = at(1, 1), Text = "60", TextColor3 = WHITE })
	make("TextLabel", panel, { Name = "BigGray", Position = px(310, 140), Size = px(54, 40), Text = "42", TextSize = 32, TextColor3 = Color3.fromRGB(130, 130, 135) })
	local pin = make("Frame", panel, { Name = "Pin", Position = px(310, 190), Size = px(0, 0) })
	make("TextLabel", pin, { Name = "Tip", Size = px(54, 24), Text = "New" })
	make("TextLabel", panel, { Name = "Template", Visible = false, Size = px(0, 0), Text = "Label" })
	list(panel, "Scrolls", px(4, 110), { CanvasSize = px(0, 0), AutomaticCanvasSize = Enum.AutomaticSize.Y })
	local glass = make("Frame", screen("LookalikesHud", { DisplayOrder = 1 }), { Name = "Glass", Position = px(110, 274), Size = px(54, 30), BackgroundColor3 = Color3.new(), BackgroundTransparency = 0.35 })
	make("TextLabel", glass, { Name = "OverWorld", Size = at(1, 1), Text = "12", TextColor3 = WHITE })

	-- A closed window with side pages in a clipping frame, a group that is faded out, and buttons at half scale.
	local shop = make("Frame", screen("LookalikesShop", { Enabled = false, DisplayOrder = 2 }), { Name = "Shop", Size = at(1, 1) })
	make("TextButton", shop, { Name = "Close", AnchorPoint = Vector2.new(1, 0), Position = UDim2.new(1, -4, 0, 4), Size = px(48, 48), Text = "✕", TextSize = 24 })
	local pages = make("Frame", shop, { Name = "Pages", Position = px(0, 60), Size = UDim2.new(1, 0, 0, 90), ClipsDescendants = true })
	make("UIPageLayout", pages, { SortOrder = Enum.SortOrder.LayoutOrder })
	for index = 1, 3 do
		local page = make("Frame", pages, { Name = "Page" .. index, LayoutOrder = index, Size = at(1, 1) })
		make("TextButton", page, { Name = "Pick", Position = at(0.3, 0.2), Size = px(110, 48), Text = "Pick" })
	end
	local faded = make("CanvasGroup", shop, { Name = "Faded", Size = at(1, 1), GroupTransparency = 1, ZIndex = 5 })
	make("TextLabel", faded, { Name = "Saved", Size = at(1, 1), Text = "Saved" })
	local half = make("Frame", shop, { Name = "Half", Position = px(4, 160), Size = px(440, 110) })
	make("UIScale", half, { Scale = 0.5 })
	make("UIListLayout", half, { FillDirection = Enum.FillDirection.Horizontal, Padding = UDim.new(0, 20) })
	make("TextButton", half, { Name = "Yes", Size = px(200, 100), Text = "Accept", TextSize = 34 })
	make("TextButton", half, { Name = "No", Size = px(200, 100), Text = "Cancel", TextSize = 34 })

	-- An old screen in global order, whose text has to count as lying above its background.
	local old = screen("LookalikesOld", { ZIndexBehavior = Enum.ZIndexBehavior.Global, Enabled = false, DisplayOrder = 3 })
	local back = make("Frame", old, { Name = "Back", Size = px(300, 250), BackgroundColor3 = INK, ZIndex = 2 })
	make("TextLabel", back, { Name = "Arabic", Size = px(280, 40), Text = "مرحبا بك في اللعبة", TextColor3 = WHITE, ZIndex = 3 })
	make("TextLabel", back, { Name = "Thai", Position = px(0, 40), Size = px(280, 40), Text = "ยินดีต้อนรับ", TextColor3 = WHITE, ZIndex = 3 })
	make("TextButton", back, { Name = "TwoLines", Position = px(10, 90), Size = px(150, 64), Text = "Claim\n500 coins", TextColor3 = WHITE, ZIndex = 3 })
	make("UIStroke", make("TextLabel", back, { Name = "Outlined", Position = px(0, 170), Size = px(280, 40), Text = "Level up!", ZIndex = 3 }), { Color = WHITE, Thickness = 2 })
end

local function clear()
	for _, item in StarterGui:GetChildren() do
		if item:IsA("ScreenGui") and (string.find(item.Name, "^Faults") or string.find(item.Name, "^Lookalikes")) then
			item:Destroy()
		end
	end
end

clear()
if ACTION == "faults" then
	plantFaults()
elseif ACTION == "lookalikes" then
	plantLookalikes()
end
return "ok"
