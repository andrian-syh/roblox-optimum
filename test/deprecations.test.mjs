/**
 * Verifies each built-in deprecation rule flags its Roblox call and ignores lookalike
 * community methods, receivers, and identifiers that share part of its name.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { DEPRECATED, builtinDeprecatedNames } from "../scripts/lib/core/catalog.mjs";
import { inspect } from "../scripts/lib/validators/luau.mjs";

const FLAGGED = [
  ["local env = getfenv(1)", "getfenv()"],
  ["setfenv(fn, {})", "setfenv()"],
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
  ["workspace.Terrain:SetCells(region, material, block, orientation)", "Terrain:SetCell() / SetCells() / GetCell()"],
  ['print("kb " .. collectgarbage("count"))', "collectgarbage()"],
  ["local env = prefix..getfenv(2)", "getfenv()"],
  ["local function setfenv() end\nlocal e = getfenv(1)", "getfenv()"],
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
  "gc.collectgarbage()",
  "local function getfenv() end\nlocal e = getfenv(1)",
  "bus:CheckUserBadgesAsync(1, ids)",
  "shop:PromptPremiumPurchase(player)",
  "skin:GetCharacterAppearanceAsync(1)",
  "nav:ComputeRawPathAsync(a, b, 1)",
  "nav:ComputeSmoothPathAsync(a, b, 1)",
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

test("no built-in rule recommends a replacement that is itself flagged", () => {
  const builtin = builtinDeprecatedNames();
  for (const [, name, replacement] of DEPRECATED) {
    if (!builtin.has(name)) continue;
    for (const call of replacement.match(/[A-Za-z_][\w.:]*\(\)/g) ?? []) {
      assert.deepEqual(inspect(call.replace("()", "(x)")).filter((p) => /deprecated|discouraged/.test(p)), [], `${name} recommends ${call}`);
    }
  }
});
