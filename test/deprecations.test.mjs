/**
 * Verifies each built-in deprecation rule flags its Roblox call and ignores lookalike
 * community methods, receivers, and identifiers that share part of its name.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { inspect } from "../scripts/lib/validators/luau.mjs";

const FLAGGED = [
  ["local env = getfenv(1)", "getfenv() / setfenv()"],
  ["setfenv(fn, {})", "getfenv() / setfenv()"],
  ["local n = table.getn(list)", "table.getn() / table.foreach() / table.foreachi()"],
  ["table.foreach(list, print)", "table.getn() / table.foreach() / table.foreachi()"],
  ["table.foreachi(list, print)", "table.getn() / table.foreach() / table.foreachi()"],
  ['local kb = collectgarbage("count")', "collectgarbage()"],
  ["BadgeService:CheckUserBadgesAsync(userId, ids)", "BadgeService:CheckUserBadgesAsync()"],
  ["MarketplaceService:PromptPremiumPurchase(player)", "MarketplaceService:PromptPremiumPurchase()"],
  ["Players:GetCharacterAppearanceAsync(userId)", "Players:GetCharacterAppearanceAsync()"],
  ['game:GetService("PathfindingService"):ComputeRawPathAsync(a, b, 512)', "PathfindingService:ComputeRawPathAsync()"],
  ["PathfindingService:ComputeSmoothPathAsync(a, b, 512)", "PathfindingService:ComputeSmoothPathAsync()"],
  ["StarterGui.ResetPlayerGuiOnSpawn = false", "StarterGui.ResetPlayerGuiOnSpawn"],
  ["workspace.Terrain:SetCell(0, 0, 0, material, block, orientation)", "Terrain:SetCell() / SetCells() / GetCell()"],
  ["Workspace.Terrain:GetCell(0, 0, 0)", "Terrain:SetCell() / SetCells() / GetCell()"],
];

const CLEAN = [
  "local kb = gcinfo()",
  "local info = debug.info(1, \"sl\")",
  "local env = Sandbox.getfenv(1)",
  "local n = mytable.getn(list)",
  "local n = #list",
  "Players:GetCharacterAppearanceInfoAsync(userId)",
  "BadgeService:GetUserBadgesAsync(userId, ids)",
  "MarketplaceService:PromptRobloxSubscriptionPurchase(player, id)",
  "local path = PathfindingService:CreatePath()",
  "grid:SetCell(0, 0, value)",
  "voxels:GetCell(0, 0, 0)",
  "screenGui.ResetOnSpawn = false",
];

const findingsFor = (line) => inspect(line).filter((p) => /deprecated/i.test(p));

test("each built-in deprecation rule flags its Roblox call by name", () => {
  for (const [line, name] of FLAGGED) {
    assert.ok(findingsFor(line).some((p) => p.includes(name)), `${line} reports ${name}`);
  }
});

test("lookalike methods and modern replacements are not flagged", () => {
  for (const line of CLEAN) {
    assert.deepEqual(findingsFor(line), [], line);
  }
});
