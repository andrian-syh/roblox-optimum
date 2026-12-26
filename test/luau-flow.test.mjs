/**
 * Whole-file rules for purchases, saved data, remotes, and leaks. Each bug sits beside code that
 * looks like it and is right, because a false alarm costs more trust than a missed bug.
 */

import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { checkFile, inspect, inspectHazardsOnly } from "../scripts/lib/validators/luau.mjs";

const SERVICES = `local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local MarketplaceService = game:GetService("MarketplaceService")
local store = game:GetService("DataStoreService"):GetDataStore("Player")
`;
const GRANTED = "Enum.ProductPurchaseDecision.PurchaseGranted";
const LATER = "Enum.ProductPurchaseDecision.NotProcessedYet";
const CLOSE = "\ngame:BindToClose(function() saveAll() end)\n";

const RULES = {
  "ProcessReceipt grants without the player": {
    bugs: [
      `MarketplaceService.ProcessReceipt = function(info)
	local player = Players:GetPlayerByUserId(info.PlayerId)
	if not player then return ${GRANTED} end
	give(player)
	return ${LATER}
end`,
      `local function onReceipt(info: any): Enum.ProductPurchaseDecision
	local player: Player? = Players:GetPlayerByUserId(info.PlayerId)
	if player == nil then
		return ${GRANTED}
	end
	return grant(player, info)
end
MarketplaceService.ProcessReceipt = onReceipt`,
    ],
    right: [
      `MarketplaceService.ProcessReceipt = function(info)
	local player = Players:GetPlayerByUserId(info.PlayerId)
	if not player then return ${LATER} end
	return if grant(player, info) then ${GRANTED} else ${LATER}
end`,
    ],
  },
  "ProcessReceipt never refuses": {
    bugs: [
      `MarketplaceService.ProcessReceipt = function(info)
	give(info.PlayerId)
	return ${GRANTED}
end`,
      `MarketplaceService:BindReceiptHandler(Enum.ReceiptType.DeveloperProduct, function(info)
	give(info.PlayerId)
	return Enum.ReceiptDecision.Processed
end)`,
    ],
    right: [
      `MarketplaceService.ProcessReceipt = function(info)
	if history[info.PurchaseId] then return ${GRANTED} end
	return decide(info)
end`,
      `MarketplaceService.ProcessReceipt = function(info)
	local ok = pcall(give, info)
	if not ok then return ${LATER} end
	return ${GRANTED}
end`,
      `MarketplaceService.ProcessReceipt = decide`,
    ],
  },
  "ProcessReceipt returns nothing": {
    bugs: [`MarketplaceService.ProcessReceipt = function(info)\n\tgive(info.PlayerId)\nend`],
    right: [`MarketplaceService.ProcessReceipt = function() end`, `MarketplaceService.ProcessReceipt = function(info)\n\terror("not ready")\nend`],
  },
  "DataStore:SetAsync() on player data": {
    bugs: [`pcall(function() store:SetAsync(player.UserId, data[player]) end)`],
    right: [
      `pcall(function() store:UpdateAsync(player.UserId, function() return data[player] end) end)`,
      `pcall(function() store:SetAsync(player.UserId, true) end)`,
      `pcall(function() store:SetAsync("version", currentVersion) end)`,
      `local board = game:GetService("DataStoreService"):GetOrderedDataStore("Top")\npcall(function() board:SetAsync(player.UserId, score) end)`,
      `cache:SetAsync(player.UserId, data[player])`,
    ],
  },
  "DataStore call without pcall": {
    bugs: [
      `local version = store:GetAsync("version")`,
      `Players.PlayerAdded:Connect(function(player)\n\tlocal data = store:GetAsync(player.UserId)\n\tuse(player, data)\nend)`,
      `local function load(player)\n\treturn store:GetAsync(player.UserId)\nend\nPlayers.PlayerAdded:Connect(load)`,
    ],
    right: [
      `local ok, version = pcall(store.GetAsync, store, "version")`,
      `local ok, version = pcall(function() return store:GetAsync("version") end)`,
      `local function load(player)\n\treturn store:GetAsync(player.UserId)\nend\nlocal ok, data = pcall(load, player)`,
      `local function load(player)\n\treturn store:GetAsync(player.UserId)\nend\nlocal ok, data = pcall(function() return load(player) end)`,
      `local data = retry(function() return store:GetAsync("version") end)`,
      `function Data.load(player)\n\treturn store:GetAsync(player.UserId)\nend`,
    ],
  },
  "PlayerRemoving save without BindToClose": {
    bugs: [`Players.PlayerRemoving:Connect(function(player)\n\tpcall(function() store:UpdateAsync(player.UserId, merge) end)\nend)`],
    right: [
      `Players.PlayerRemoving:Connect(function(player)\n\tpcall(function() store:UpdateAsync(player.UserId, merge) end)\nend)${CLOSE}`,
      `local Data = {}\nPlayers.PlayerRemoving:Connect(function(player)\n\tpcall(function() store:UpdateAsync(player.UserId, merge) end)\nend)\nreturn Data`,
      `Players.PlayerRemoving:Connect(function(player)\n\tData.save(player)\nend)`,
    ],
  },
  "Unchecked client value": {
    bugs: [
      `BuyItem.OnServerEvent:Connect(function(player, item, price)\n\tplayer.leaderstats.Cash.Value -= price\nend)`,
      `local function onSet(player: Player, key: string, value: any)\n\tprofiles[player][key] = value\nend\nSetValue.OnServerEvent:Connect(onSet)`,
      `Sell.OnServerInvoke = function(player, amount)\n\tcash[player] += amount * 2\n\treturn true\nend`,
    ],
    right: [
      `BuyItem.OnServerEvent:Connect(function(player, itemId)\n\tlocal item = Catalog[itemId]\n\tif not item then return end\n\tcash[player] -= item.Price\nend)`,
      `Sell.OnServerEvent:Connect(function(player, amount)\n\tif typeof(amount) ~= "number" or amount ~= amount or amount < 1 then return end\n\tcash[player] += amount\nend)`,
      `SetValue.OnServerEvent:Connect(function(player, key, value)\n\tif not ALLOWED[key] then return end\n\tprofiles[player][key] = value\nend)`,
      `Move.OnServerEvent:Connect(function(player, step)\n\tstep = sanitize(step)\n\tcount += step\nend)`,
      `button.Activated:Connect(function(input, clicks)\n\ttotal += clicks\nend)`,
    ],
  },
  "RunService connection per player": {
    bugs: [
      `Players.PlayerAdded:Connect(function(player)\n\tRunService.Heartbeat:Connect(function() update(player) end)\nend)`,
      `Players.PlayerAdded:Connect(function(player)\n\tplayer.CharacterAdded:Connect(function(character)\n\t\tRunService.PreSimulation:Connect(function() steer(character) end)\n\tend)\nend)`,
    ],
    right: [
      `RunService.Heartbeat:Connect(function() updateAll() end)`,
      `Players.PlayerAdded:Connect(function(player)\n\tconnections[player] = RunService.Heartbeat:Connect(function() update(player) end)\nend)\nPlayers.PlayerRemoving:Connect(function(player) connections[player]:Disconnect() end)`,
      `Players.PlayerAdded:Connect(function(player)\n\tcleanup:Add(RunService.Heartbeat:Connect(function() update(player) end))\nend)`,
      `Players.PlayerAdded:Connect(function(player)\n\tlocal step = RunService.Heartbeat:Connect(function() update(player) end)\n\tplayer.Destroying:Once(function() step:Disconnect() end)\nend)`,
    ],
  },
  "Player table without cleanup": {
    bugs: [`local cache = {}\nPlayers.PlayerAdded:Connect(function(player)\n\tcache[player] = { Coins = 0 }\nend)`],
    right: [
      `local cache = {}\nPlayers.PlayerAdded:Connect(function(player)\n\tcache[player] = {}\nend)\nPlayers.PlayerRemoving:Connect(function(player) cache[player] = nil end)`,
      `local cache = setmetatable({}, { __mode = "k" })\nPlayers.PlayerAdded:Connect(function(player)\n\tcache[player] = {}\nend)`,
      `local cache = {}\nPlayers.PlayerAdded:Connect(function(player)\n\tcache[player] = {}\nend)\ntrack(cache)`,
      `local cache = {}\nPlayers.PlayerAdded:Connect(function(player)\n\tcache[player] = {}\nend)\nreturn cache`,
    ],
  },
};

for (const [rule, { bugs, right }] of Object.entries(RULES)) {
  test(`${rule}: reports the bug and leaves correct code alone`, () => {
    for (const code of bugs) {
      const found = inspect(SERVICES + code, "Main.server.luau").filter((finding) => finding.includes(rule));
      assert.equal(found.length, 1, `missed in:\n${code}`);
      assert.match(found[0], /^Line \d+: /);
    }
    for (const code of right) {
      const found = inspect(SERVICES + code, "Main.server.luau").filter((finding) => finding.includes(rule));
      assert.deepEqual(found, [], `false alarm in:\n${code}`);
    }
  });
}

test("a finding names the line of the bug, and an allow directive silences it", () => {
  const code = `${SERVICES}Sell.OnServerEvent:Connect(function(player, amount)\n\n\tcash[player] += amount\nend)`;
  assert.match(inspect(code, "Main.server.luau")[0], /^Line 7: Unchecked client value: amount /);
  const allowed = code.replace("+= amount", "+= amount -- roblox-optimum: allow(unchecked-client-value)");
  assert.deepEqual(inspect(allowed, "Main.server.luau"), []);
});

test("hazards-only mode keeps the rules for a file, and a Studio fragment skips them", () => {
  const code = `${SERVICES}Sell.OnServerEvent:Connect(function(player, amount) cash[player] += amount end)`;
  assert.deepEqual(inspectHazardsOnly(code), []);
  const dir = mkdtempSync(join(tmpdir(), "ro-flow-"));
  try {
    const file = join(dir, "Sell.server.luau");
    writeFileSync(file, code);
    assert.equal(checkFile(file, { hazardsOnly: true }).problems.length, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("broken or hostile code neither crashes the rules nor slows them down", () => {
  const long = `Remote.OnServerEvent:Connect(function(player, value) ${"x(".repeat(4000)}`;
  const many = `Remote.OnServerEvent:Connect(function(player, value) total += value end)\n`.repeat(1500);
  const started = performance.now();
  for (const code of ["ProcessReceipt = function(", "PlayerAdded:Connect(function(", ")]}".repeat(500) + "OnServerEvent", long, many]) {
    assert.doesNotThrow(() => inspect(code, "Main.server.luau"));
  }
  assert.ok(performance.now() - started < 4000);
});

test("a yielding function after an UpdateAsync call is not taken for its callback", () => {
  const rule = "UpdateAsync() callback is unsafe";
  const passed = "local function change(key, transform)\n\treturn backing:UpdateAsync(key, transform, 60)\nend\nlocal function later(key)\n\ttask.wait(1)\nend";
  assert.deepEqual(inspect(passed).filter((finding) => finding.includes(rule)), []);
  const inPlace = "store:UpdateAsync(tostring(id), function(old)\n\ttask.wait(1)\n\treturn old\nend)";
  assert.equal(inspect(inPlace).filter((finding) => finding.includes(rule)).length, 1);
});
