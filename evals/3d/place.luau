-- Keeps, restores, fills, and reads the test place. ACTION and DATA are put in front of this code.

local EncodingService = game:GetService("EncodingService")
local HttpService = game:GetService("HttpService")
local Lighting = game:GetService("Lighting")
local SerializationService = game:GetService("SerializationService")
local StarterPlayer = game:GetService("StarterPlayer")
local Workspace = game:GetService("Workspace")

local PAGE = 60000
local LIGHT = {
	"Ambient", "Brightness", "ClockTime", "ColorShift_Bottom", "ColorShift_Top", "EnvironmentDiffuseScale",
	"EnvironmentSpecularScale", "ExposureCompensation", "GeographicLatitude", "GlobalShadows", "LightingStyle",
	"OutdoorAmbient", "PrioritizeLightingQuality", "ShadowSoftness",
}
local CONTAINERS = {
	Workspace, Lighting, game:GetService("MaterialService"), game:GetService("ReplicatedFirst"),
	game:GetService("ReplicatedStorage"), game:GetService("ServerScriptService"), game:GetService("ServerStorage"),
	game:GetService("SoundService"), game:GetService("StarterGui"), game:GetService("StarterPack"),
}

assert(game.GameId == 0, "the test place must be a local one")

local function list(...)
	local numbers = table.pack(...)
	for index = 1, numbers.n do
		numbers[index] = math.round(numbers[index] * 10000) / 10000
	end
	numbers.n = nil
	return numbers
end

local function contents(container)
	local found = {}
	for _, child in container:GetChildren() do
		if not child:IsA("Terrain") and not child:IsA("Camera") then
			table.insert(found, child)
		end
	end
	return found
end

local function readLight()
	local values = {}
	for _, name in LIGHT do
		local value = Lighting[name]
		values[name] = if typeof(value) == "Color3" then list(value.R, value.G, value.B) elseif typeof(value) == "EnumItem" then value.Name else value
	end
	return values
end

-- Only Workspace and Lighting can be given back, so everything else that restore clears has to be empty.
local function keep()
	for _, container in CONTAINERS do
		local isKept = container == Workspace or container == Lighting
		assert(isKept or #contents(container) == 0, `{container.Name} is not empty; open a new Baseplate`)
	end
	assert(Workspace.Terrain:CountCells() == 0, "the place has terrain; open a new Baseplate")
	local data = { light = readLight() }
	for _, container in { Workspace, Lighting } do
		local packed = SerializationService:SerializeInstancesAsync(contents(container))
		data[container.Name] = buffer.tostring(EncodingService:Base64Encode(packed))
	end
	return data
end

local function restore(data)
	for _, container in CONTAINERS do
		for _, child in contents(container) do
			child:Destroy()
		end
	end
	Workspace.Terrain:Clear()
	for name, value in data.light do
		Lighting[name] = if type(value) == "table" then Color3.new(table.unpack(value)) else value
	end
	for _, container in { Workspace, Lighting } do
		local packed = EncodingService:Base64Decode(buffer.fromstring(data[container.Name]))
		for _, child in SerializationService:DeserializeInstancesAsync(packed) do
			child.Parent = container
		end
	end
	local left = 0
	for _, container in CONTAINERS do
		left += #contents(container)
	end
	return { left = left }
end

local function groundBelow(position)
	local solid = { Workspace.Terrain }
	local floor = Workspace:FindFirstChild("Baseplate")
	if floor then
		table.insert(solid, floor)
	end
	local params = RaycastParams.new()
	params.FilterType = Enum.RaycastFilterType.Include
	params.FilterDescendantsInstances = solid
	params.IgnoreWater = true
	local hit = Workspace:Raycast(Vector3.new(position.X, 900, position.Z), Vector3.new(0, -1800, 0), params)
	return hit and hit.Position.Y
end

local function read(page)
	local parts, others = {}, {}
	for index, item in Workspace:GetDescendants() do
		if item:IsA("Terrain") or item:IsA("Camera") or item:IsDescendantOf(Workspace.Terrain) then
			continue
		end
		if item:IsA("BasePart") then
			table.insert(parts, {
				path = item:GetFullName(), class = item.ClassName, shape = if item:IsA("Part") then item.Shape.Name else nil,
				size = list(item.Size.X, item.Size.Y, item.Size.Z), frame = list(item.CFrame:GetComponents()),
				color = list(item.Color.R, item.Color.G, item.Color.B), material = item.Material.Name, clear = item.Transparency,
				anchored = item.Anchored, solid = item.CanCollide, shadow = item.CastShadow, ground = groundBelow(item.Position),
			})
		else
			table.insert(others, { path = item:GetFullName(), class = item.ClassName, shadows = if item:IsA("Light") then item.Shadows else nil })
		end
		if index % 1000 == 0 then
			task.wait()
		end
	end
	local effects = {}
	for _, item in Lighting:GetChildren() do
		table.insert(effects, item.ClassName)
	end
	local terrain = { cells = Workspace.Terrain:CountCells(), spots = {} }
	if terrain.cells > 0 then
		local params = RaycastParams.new()
		params.FilterType = Enum.RaycastFilterType.Include
		params.FilterDescendantsInstances = { Workspace.Terrain }
		for x = -128, 128, 8 do
			for z = -128, 128, 8 do
				local hit = Workspace:Raycast(Vector3.new(x, 900, z), Vector3.new(0, -1800, 0), params)
				if hit then
					table.insert(terrain.spots, { x, z, math.round(hit.Position.Y * 10) / 10, hit.Material.Name })
				end
			end
		end
	end
	local text = HttpService:JSONEncode({
		parts = parts, others = others, light = readLight(), effects = effects, terrain = terrain,
		player = { speed = StarterPlayer.CharacterWalkSpeed, height = StarterPlayer.CharacterJumpHeight, power = StarterPlayer.CharacterJumpPower, usesPower = StarterPlayer.CharacterUseJumpPower, gravity = Workspace.Gravity },
	})
	return { pages = math.ceil(#text / PAGE), text = string.sub(text, page * PAGE + 1, (page + 1) * PAGE) }
end

-- A small town. With faults, it has 12 loose parts, 6 floating lamps, 8 parts twice in one place,
-- 6 plates that flicker, and 20 lights with shadows.
local function town(faults)
	local map = Instance.new("Model")
	map.Name = "Map"

	local function add(parent, name, size, position, color, class)
		local part = Instance.new(class or "Part")
		part.Name, part.Size, part.Position, part.Color = name, size, position, color
		part.Material, part.Anchored = Enum.Material.SmoothPlastic, true
		part.TopSurface, part.BottomSurface = Enum.SurfaceType.Smooth, Enum.SurfaceType.Smooth
		part.Parent = parent
		return part
	end
	local function group(name)
		local model = Instance.new("Model")
		model.Name, model.Parent = name, map
		return model
	end

	local wall, roof, wood, glass = Color3.fromRGB(236, 214, 170), Color3.fromRGB(178, 74, 60), Color3.fromRGB(112, 74, 46), Color3.fromRGB(130, 190, 220)
	for index = 1, 4 do
		local house = group("House" .. index)
		local x, z = if index % 2 == 0 then 35 else -35, if index > 2 then 90 else 45
		local sunk = if faults then 0.15 else 0
		add(house, "Body", Vector3.new(16, 10, 12), Vector3.new(x, 5, z), wall)
		for side = -1, 1, 2 do
			local slope = add(house, "Roof", Vector3.new(18, 5, 7), Vector3.new(x, 12.5, z + side * 3.5), roof, "WedgePart")
			slope.Orientation = Vector3.new(0, if side > 0 then 180 else 0, 0)
		end
		add(house, "Door", Vector3.new(3, 6, 0.3), Vector3.new(x, 3, z - 6 + sunk), wood)
		if index <= 2 then
			add(house, "Window", Vector3.new(3, 3, 0.3), Vector3.new(x + 5, 5, z - 6 + sunk), glass)
		end
	end
	for index = 1, 20 do
		local lamp = group("Lamp" .. index)
		local lift = if faults and index % 3 == 0 then 3 else 0
		local spot = Vector3.new(if index % 2 == 0 then 12 else -12, lift, 10 + math.ceil(index / 2) * 10)
		add(lamp, "Post", Vector3.new(0.6, 9, 0.6), spot + Vector3.new(0, 4.5, 0), Color3.fromRGB(60, 62, 68))
		local bulb = add(lamp, "Bulb", Vector3.new(1.4, 1.4, 1.4), spot + Vector3.new(0, 9.7, 0), Color3.fromRGB(255, 220, 150))
		bulb.Material = Enum.Material.Neon
		local light = Instance.new("PointLight")
		light.Range, light.Shadows, light.Parent = 18, faults, bulb
	end
	for index = 1, 10 do
		local tree = group("Tree" .. index)
		local spot = Vector3.new(if index % 2 == 0 then 52 else -52, 0, 15 + math.ceil(index / 2) * 18)
		local trunk = add(tree, "Trunk", Vector3.new(1.6, 7, 1.6), spot + Vector3.new(0, 3.5, 0), wood)
		local leaves = add(tree, "Leaves", Vector3.new(8, 8, 8), spot + Vector3.new(0, 10, 0), Color3.fromRGB(86, 148, 72))
		leaves.Shape = Enum.PartType.Ball
		trunk.Anchored, leaves.Anchored = not faults or index > 6, not faults or index > 6
	end
	local street = group("Street")
	for index = 1, 10 do
		add(street, "Stone" .. index, Vector3.new(8, 0.4, 7), Vector3.new(0, 0.2, 12 + index * 10), Color3.fromRGB(150, 148, 142))
	end
	local fence = group("Fence")
	for index = 1, 16 do
		local board = add(fence, "Board" .. index, Vector3.new(7, 4, 0.6), Vector3.new(-64 + index * 8 - 4, 2, 130), wood)
		if faults and index <= 8 then
			board:Clone().Parent = fence
		end
	end
	map.Parent = Workspace
	return { parts = #map:GetDescendants() }
end

-- Sets a blue block as tall as a player beside the build, for the pictures.
local function figure(spot)
	local part = Instance.new("Part")
	part.Name, part.Size, part.Anchored = "Figure", Vector3.new(2, 5, 1), true
	part.Color, part.Material = Color3.fromRGB(25, 64, 178), Enum.Material.SmoothPlastic
	part.Position = Vector3.new(table.unpack(spot)) + Vector3.new(0, 2.5, 0)
	part.Parent = Workspace
	return {}
end

local ACTIONS = { keep = keep, restore = restore, town = town, figure = figure, read = read }
return HttpService:JSONEncode(ACTIONS[ACTION](HttpService:JSONDecode(DATA)))
