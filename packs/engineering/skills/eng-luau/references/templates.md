# Script Templates

Canonical, fully-annotated examples of the section layout. Copy the shape, not the content. Omit any subsection that would be empty: never leave placeholder headers.

## Contents

- [Server Script](#server-script)
- [ModuleScript](#modulescript)
- [LocalScript](#localscript)
- [Notes on the templates](#notes-on-the-templates)

## Server Script

```lua
-- // VARIABLES // --
-- | Services | --
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local ServerStorage = game:GetService("ServerStorage")

-- | Modules | --
local PlayerData = require(ServerStorage.Modules.PlayerData)
local Purchases = require(ServerStorage.Modules.Purchases)

-- | Objects | --
local remotes = ReplicatedStorage:WaitForChild("Remotes")
local purchaseRemote = remotes:WaitForChild("Purchase") :: RemoteEvent

-- | Configuration | --
local MAX_PURCHASES_PER_WINDOW = 10
local PURCHASE_WINDOW = 60
local LOAD_FAILED_MESSAGE = "Your data could not be loaded, so nothing was changed. Please rejoin."

-- | State Management | --
local purchaseWindows: { [Player]: { count: number, windowStart: number } } = {}


-- // FUNCTIONS // --
--[[
	Handles a purchase request coming from a client, rejecting anything invalid.

	@param itemId unknown -- Untrusted client argument; validated before use
]]
local function onPurchaseRequest(player: Player, itemId: unknown)
	if typeof(itemId) ~= "string" then
		return
	end

	local now = os.clock()
	local window = purchaseWindows[player]

	if not window or now - window.windowStart > PURCHASE_WINDOW then
		purchaseWindows[player] = { count = 0, windowStart = now }
		window = purchaseWindows[player]
	end

	if window.count >= MAX_PURCHASES_PER_WINDOW then
		return
	end

	window.count += 1
	Purchases.Grant(player, itemId)
end

--[[
	Prepares everything a newly joined player needs, including players already present when this
	script starts.
]]
local function onPlayerAdded(player: Player)
	if not PlayerData.Load(player) and player.Parent then
		player:Kick(LOAD_FAILED_MESSAGE)
	end
end

--[[
	Releases everything owned by a leaving player.
]]
local function onPlayerRemoving(player: Player)
	PlayerData.Save(player)
	purchaseWindows[player] = nil
end

--[[
	Finalizes pending state so the server can shut down safely.
]]
local function onClose()
	PlayerData.SaveAll()
end


-- // INITIALIZATION // --
-- | Player Events | --
Players.PlayerAdded:Connect(onPlayerAdded)
Players.PlayerRemoving:Connect(onPlayerRemoving)

for _, player in Players:GetPlayers() do
	task.spawn(onPlayerAdded, player)
end

-- | Remotes | --
purchaseRemote.OnServerEvent:Connect(onPurchaseRequest)

-- | Lifecycle | --
game:BindToClose(onClose)
```

## ModuleScript

```lua
-- // VARIABLES // --
-- | Services | --
local DataStoreService = game:GetService("DataStoreService")
local HttpService = game:GetService("HttpService")

-- | Configuration | --
export type SaveData = { coins: number, level: number }

type Session = { data: SaveData, lockId: string }

local STORE_NAME = "PlayerData"
local MAX_ATTEMPTS = 5
local RETRY_BASE_DELAY = 1
local AUTOSAVE_INTERVAL = 180
local LOCK_EXPIRY = 600
local DEFAULT_DATA: SaveData = { coins = 0, level = 1 }

-- | State Management | --
local store = DataStoreService:GetDataStore(STORE_NAME)
local sessions: { [Player]: Session } = {}
local runningSaves = 0

local PlayerData = {}


-- // FUNCTIONS // --
-- | Private | --
--[[
	Runs an operation that can fail under this module's retry policy, and reports the last
	failure when no attempt worked.

	@param operation () -> T -- May run more than once
	@return boolean -- Whether an attempt succeeded
	@return T? -- What the successful attempt returned
]]
local function withRetry<T>(operation: () -> T): (boolean, T?)
	local failure = ""

	for attempt = 1, MAX_ATTEMPTS do
		local ok, result = pcall(operation)

		if ok then
			return true, result
		end

		failure = tostring(result)

		if attempt < MAX_ATTEMPTS then
			task.wait(RETRY_BASE_DELAY * 2 ^ (attempt - 1))
		end
	end

	warn(`Data store request failed: {failure}`)

	return false, nil
end

--[[
	Tells whether another session still owns the stored data. Ownership ends when its server
	has stopped refreshing it, so a crash cannot lock a player out for good.
]]
local function isOwnedByOther(keyInfo: DataStoreKeyInfo?, lockId: string): boolean
	if not keyInfo then
		return false
	end

	local owner = keyInfo:GetMetadata().lockId
	local age = os.time() - keyInfo.UpdatedTime // 1000

	return owner ~= nil and owner ~= lockId and age < LOCK_EXPIRY
end

--[[
	Persists a session unless another one has taken over the stored data.

	@param lock { [string]: string } -- The ownership to leave behind; empty gives it up
	@return boolean -- Whether the data reached the store
]]
local function write(player: Player, session: Session, lock: { [string]: string }): boolean
	runningSaves += 1

	local ok, saved = withRetry(function()
		return store:UpdateAsync(`player_{player.UserId}`, function(_, keyInfo: DataStoreKeyInfo?)
			if not keyInfo or keyInfo:GetMetadata().lockId ~= session.lockId then
				return nil
			end

			return session.data, { player.UserId }, lock
		end)
	end)

	runningSaves -= 1

	return ok and saved ~= nil
end

--[[
	Persists every active session at intervals, which also keeps its ownership alive.
]]
local function autosave()
	while true do
		task.wait(AUTOSAVE_INTERVAL)

		for player, session in sessions do
			task.spawn(write, player, session, { lockId = session.lockId })
		end
	end
end


-- | Public | --
--[[
	Makes the player's persistent data available for this session, waiting while the previous
	server still writes it.

	@return boolean -- False when the data could not be claimed or the player has left
]]
function PlayerData.Load(player: Player): boolean
	local lockId = HttpService:GenerateGUID(false)

	local ok, data = withRetry(function(): SaveData
		local claimed = store:UpdateAsync(`player_{player.UserId}`, function(stored: SaveData?, keyInfo: DataStoreKeyInfo?)
			if isOwnedByOther(keyInfo, lockId) then
				return nil
			end

			return stored or table.clone(DEFAULT_DATA), { player.UserId }, { lockId = lockId }
		end)

		return assert(claimed, "another server still owns this data")
	end)

	if not ok or not data then
		return false
	end

	local session: Session = { data = data, lockId = lockId }

	if not player.Parent then
		write(player, session, {})

		return false
	end

	sessions[player] = session

	return true
end

--[[
	Persists the player's session data and ends the session.

	@return boolean -- Whether the data reached the store
]]
function PlayerData.Save(player: Player): boolean
	local session = sessions[player]

	if not session then
		return false
	end

	sessions[player] = nil

	return write(player, session, {})
end

--[[
	Ends every active session, returning only once no save is left running, including those
	that began before this call.
]]
function PlayerData.SaveAll()
	for player in sessions do
		task.spawn(PlayerData.Save, player)
	end

	while runningSaves > 0 do
		task.wait()
	end
end


-- // INITIALIZATION // --
task.spawn(autosave)

return PlayerData
```

## LocalScript

```lua
-- // VARIABLES // --
-- | Services | --
local Players = game:GetService("Players")

-- | Objects | --
local player = Players.LocalPlayer
local playerGui = player:WaitForChild("PlayerGui")
local hud = playerGui:WaitForChild("HUD")
local coinLabel = hud:WaitForChild("CoinLabel") :: TextLabel

-- | Configuration | --
local COIN_ATTRIBUTE = "Coins"

-- | State Management | --
local displayedCoins = 0


-- // FUNCTIONS // --
--[[
	Synchronizes the coin display with the player's current state.
]]
local function updateCoinDisplay()
	local coins = player:GetAttribute(COIN_ATTRIBUTE)

	if typeof(coins) ~= "number" or coins == displayedCoins then
		return
	end

	displayedCoins = coins
	coinLabel.Text = tostring(coins)
end


-- // INITIALIZATION // --
player:GetAttributeChangedSignal(COIN_ATTRIBUTE):Connect(updateCoinDisplay)
updateCoinDisplay()
```

## Notes on the templates

- The ModuleScript's table (`local PlayerData = {}`) lives at the end of State Management. Types stand at the top of Configuration.
- `table.clone` copies one level. Once the default data holds a table, such as an inventory, use the project's deep copy, or every new player shares that table.
- The LocalScript reads state via Attributes rather than a RemoteEvent: prefer attribute/tag replication for simple state; reserve remotes for actions. An attribute on the `Player` replicates to every client, which suits coins shown on a leaderboard anyway; state the design keeps private goes to its owner through a targeted remote ([performance.md](performance-profiling.md#network)).
- Every declared Service/Module/Object/constant in these templates is used. Copy that discipline and declare only what the script needs.
- Bare `WaitForChild` is fine for containers that always replicate (ReplicatedStorage, PlayerGui). For `workspace` descendants under StreamingEnabled, use a timeout or a CollectionService tag signal instead ([patterns/network.md](patterns/network.md#streaming-streamingenabled)).
- The Documentation Comments here model this skill's default style ([section-layout.md](section-layout.md#documentation-comments-the-default-style-and-how-it-flexes)). It is a **default, not a mandate**: a project that documents with Moonwave `--[=[ ]=]` or `---` blocks keeps its own form, and you match it. Three properties survive any style and are the ones to copy:
  - **Contract-level.** Every description says what the function is *for*. None of them names an API the body calls, a step it performs, or a module it delegates to: that is why they would all still be true after a rewrite.
  - **No volatile content.** No thresholds, no Configuration constant names, no system names. `updateCoinDisplay` is documented as synchronizing a display, not as "reads the Coins attribute and writes CoinLabel.Text".
  - **Moonwave tag syntax.** `@param <name> <type> -- <description>` and `@return <type> -- <description>`, present only where they say something the signature does not. The blocks with no tags are correct: their signatures already speak for themselves.
- **No in-body comments.** The templates carry zero prose comments inside any body: the "players already present" case lives in `onPlayerAdded`'s description and the loop's own shape (`GetPlayers` sweep through the same join path), not in a note beside it. That is the standard everywhere: when a statement seems to need a note, rename or restructure until it does not, and put contract-level reasoning in the block above ([section-layout.md](section-layout.md#in-body-comments-banned-self-documenting-code-instead)).
- The templates carry no strictness header on purpose. `--!strict` is opt-in per SKILL.md: match the project's strictness and never add it unbidden.
- **One server owns a player's data at a time.** `Load` writes a lock into the metadata of the key, in the same `UpdateAsync` that reads the data, and every save checks it first. Without the lock, a server the player just left can overwrite what the next one saved, which loses progress and duplicates items ([Roblox](https://create.roblox.com/docs/cloud-services/data-stores/player-data-purchasing#session-locking)) [Roblox]. Metadata stands beside the value, so existing saves keep their shape. Another script that writes the same key must use this module, because a write without metadata removes the lock. ProfileStore does the same with more care ([community-libraries.md](community-libraries.md#data-profilestore--profileservice)).
- `UpdateAsync` alone protects nothing. A callback that ignores the stored value and its key info overwrites it like `SetAsync`.
- **Loading fails loud** ([patterns/data.md](patterns/data.md#failure-policy-what-happens-after-the-last-retry)): without a claim there is no session, so nothing is ever saved over the stored data, and the Server Script tells the player.
- **Shutdown waits for every save.** `Save` ends the session before it yields, so `PlayerRemoving` and `BindToClose` racing for the same player write once, and `SaveAll` waits for the count of running saves, also those it did not start. A guard such as `if saving[player] then return end` without that wait lets the server close in the middle of the save that `PlayerRemoving` began. Never connect `SaveAll` to `game.ServerRestartScheduled`, because players are still in the game and an ended session saves nothing after it. Save there as `autosave` does.
- Keep `LOCK_EXPIRY` well above `AUTOSAVE_INTERVAL`, or a server that is still running loses its claim.
