local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local DataStoreService = game:GetService("DataStoreService")
local store = DataStoreService:GetDataStore("PlayerData")

local MAX_TRIES = 3
local loaded = {} -- [player] = true only after a successful load

local function withRetry(fn)
	for i = 1, MAX_TRIES do
		local ok, result = pcall(fn)
		if ok then
			return true, result
		end
		warn("DataStore error:", result)
		task.wait(i)
	end
	return false
end

local function save(player)
	if not loaded[player] then
		return -- never overwrite real data with a failed/empty load
	end
	local stats = player:FindFirstChild("leaderstats")
	local coins = stats and stats:FindFirstChild("Coins")
	if not coins then
		return
	end
	local value = coins.Value
	withRetry(function()
		store:SetAsync(player.UserId, value)
	end)
end

local function onPlayerAdded(player)
	local ok, saved = withRetry(function()
		return store:GetAsync(player.UserId)
	end)
	if not ok then
		player:Kick("Could not load your data. Please rejoin.")
		return
	end
	if player.Parent ~= Players then
		return
	end

	local stats = Instance.new("Folder")
	stats.Name = "leaderstats"
	local coins = Instance.new("IntValue")
	coins.Name = "Coins"
	coins.Value = saved or 0
	coins.Parent = stats
	stats.Parent = player
	loaded[player] = true
end

local function onPlayerRemoving(player)
	save(player)
	loaded[player] = nil
end

Players.PlayerAdded:Connect(onPlayerAdded)
Players.PlayerRemoving:Connect(onPlayerRemoving)
for _, player in Players:GetPlayers() do
	task.spawn(onPlayerAdded, player)
end

-- Save everyone when the server shuts down
game:BindToClose(function()
	if RunService:IsStudio() then
		task.wait(1)
	end
	for _, player in Players:GetPlayers() do
		task.spawn(function()
			save(player)
			loaded[player] = nil
		end)
	end
	while next(loaded) do
		task.wait()
	end
end)

-- Autosave so crashes lose little
task.spawn(function()
	while true do
		task.wait(120)
		for _, player in Players:GetPlayers() do
			task.spawn(save, player)
		end
	end
end)
