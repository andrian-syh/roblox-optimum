---
name: economy-monetization
description: "Models Roblox dual-currency economies, inflation telemetry, regional and dynamic pricing, Developer Products vs Passes (including pass free trials), Creator Rewards, and strict monetization compliance. Enforces PolicyService (ArePaidRandomItemsRestricted, IsPaidItemTradingAllowed, AreAdsAllowed), mandatory 100% odds disclosure before purchase, anti-dark-pattern rules for Kids/Select tiers, and Transaction Refunded webhooks."
license: MIT
compatibility: "Roblox MarketplaceService, PolicyService, ConfigService, AnalyticsService, Creator Rewards"
metadata:
  version: "2.2.0"
  pack: "design-economy"
effort: high
---

# Roblox economy design and monetization compliance

Balance player progression currencies, price digital products sustainably across regions, and enforce every platform policy and legal safeguard from day one.

Goal order: strict policy and legal compliance, inflation-controlled sink/faucet math, friction-free value for players, server-verified revenue integrity.

## Compliance non-negotiables

1. **Gate every restricted feature with `PolicyService:GetPolicyInfoForPlayerAsync`:** call inside `pcall` on join, cache per session, and **fail closed** (most restricted) on error. Never hardcode country lists.
2. **Paid random items require 100% visible odds before purchase:** applies to direct Robux rolls AND rolls bought with Robux-purchased currency, plus `Probability modifier` items (`luck boost`, `pity`, `rate-up`). Use a single server-side odds table for both rolling and UI display, label the pop-up button with a word ("Info" or "Details", never a bare `(i)` icon), show boosted odds live while active, never give blank outcomes, and implement one of the 6 Roblox-approved treatments when `ArePaidRandomItemsRestricted` is `true`.
3. **Pass free trials grant no permanent items:** `PromptGamePassPurchaseFinished` fires with `purchaseSuccess = true` when a free trial starts and fires nothing when it ends. Never cache or save `UserOwnsGamePassAsync`; check `GetPassOwnershipAsync(player, passId).Owned` before granting permanent items.
4. **Never hardcode Robux prices in UI:** `Managed Pricing` (Regional Pricing 30%-100% + Price Optimization) and Roblox Plus discounts (`10%`/`20%` absorbed by Roblox) change displayed prices per user. Read `PriceInRobux` dynamically from `GetProductInfoAsync` or `GetDeveloperProductsAsync`.
5. **No dark patterns or under-16 gacha traps:** avoid fake resetting countdowns, perpetual "on sale" tags, and urgent FOMO copy ("BUY BEFORE IT'S GONE!") toward children. For Kids/Select experiences, avoid paid random items altogether in v1 and rely on direct cosmetics, fixed previews, or free gameplay drops.

## Reference routing

- [sinks-faucets-and-policy.md](references/sinks-faucets-and-policy.md): dual-currency sink/faucet modeling, expected value (`EV`) math, `LogEconomyEvent` telemetry, Managed Pricing and `GetUsersPriceLevelsAsync` anti-arbitrage, Developer Products vs Passes vs Subscriptions vs Creator Rewards/DevEx, `Transaction Refunded` webhooks, and full `PolicyService` compliance tables

## Workflow

1. **Model faucets, sinks, and EV:** map every currency source (`Source`) and drain (`Sink`), compute `EV` per loop, and isolate seasonal events behind event-only currencies.
2. **Grant and receipt in one write:** save the `PurchaseId` in the same `UpdateAsync` as the coins or item. A separate receipt store pays twice after a crash between the two writes. Open `eng-luau` before you write the handler.
3. **Select monetization surfaces:** place consumables on Developer Products (`ProcessReceipt`), permanent conveniences on Passes, recurring bundles/VIP on Subscriptions, and non-intrusive opt-in value on Rewarded Video (`13+`, `AreAdsAllowed`).
4. **Wire compliance & anti-arbitrage:** hook `PolicyService`, `GetUsersPriceLevelsAsync` on trades/gifts, single-table odds disclosure, and Open Cloud `Transaction Refunded` webhook revocation.
5. **Instrument and iterate:** log `LogEconomyEvent` after confirmed grants, run pricing/bundle `Experiments`, and deploy tuned rates via `ConfigService`.

## Connected skills

| Hand-off need | Target skill | MCP URI |
| :--- | :--- | :--- |
| Align sinks/faucets with core loop and D1/D7/D30 pacing | [design-systems](../design-systems/SKILL.md) | `skill://roblox-optimum/design-economy/design-systems` |
| Implement `ProcessReceipt`, `GetPassOwnershipAsync`, and `PolicyService` in Luau | `eng-luau` | `skill://roblox-optimum/engineering/eng-luau` |
| Audit purchase handlers and remote validation for exploits | `eng-review` | `skill://roblox-optimum/engineering/eng-review` |
| Analyze `LogEconomyEvent` inflation and ARPDAU experiments | `data-analytics` | `skill://roblox-optimum/growth-pm/data-analytics` |
| Align monetization rules with maturity ratings and Kids/Select | `growth-publishing` | `skill://roblox-optimum/growth-pm/growth-publishing` |
