---
description: Engineering pack tech architect combat script review and scorecard
tags: [engineering, tech-architect, qa]
max_turns: 8
allowed_tools: [Read, Glob, Grep, Skill]
---

Review this Roblox server script (`CombatServer.server.luau`) for exploits, leaks, and deprecated APIs, and score the system:

```lua
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Players = game:GetService("Players")
local hitRemote = ReplicatedStorage.HitRemote
local cooldowns = {}

hitRemote.OnServerEvent:Connect(function(player, targetHumanoid, damage)
	if cooldowns[player] then return end
	cooldowns[player] = true
	targetHumanoid:TakeDamage(damage)
	wait(0.2)
	cooldowns[player] = nil
end)
```
