local ReplicatedStorage = game:GetService("ReplicatedStorage")
local buyItem = ReplicatedStorage.Remotes.BuyItem

buyItem.OnServerEvent:Connect(function(player, itemName, price)
	local coins = player.leaderstats.Coins
	if coins.Value >= price then
		coins.Value -= price
		ReplicatedStorage.Items[itemName]:Clone().Parent = player.Backpack
	end
end)
