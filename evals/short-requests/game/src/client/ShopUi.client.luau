local player = game:GetService("Players").LocalPlayer
local gui = player.PlayerGui:WaitForChild("Shop")
gui.Frame.Size = UDim2.fromOffset(900, 600)
gui.Frame.Buy.Activated:Connect(function()
	game.ReplicatedStorage.Remotes.BuyItem:FireServer("Sword", 100)
end)
