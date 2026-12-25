# Sinks, faucets, pricing, and monetization policy

Design sustainable virtual economies and monetize without violating Roblox Community Standards, regional laws, or player trust.

## Dual-currency sink and faucet modeling

- **Separate soft vs premium/event currencies:** keep core earnable progression currency (soft) distinct from event-limited currencies (`EventTokens` spent only in an event store) so seasonal rewards never permanently inflate the main economy.
- **Four balancing pillars:** data-driven content, resource planning, impact estimation, and deliberate **resource sinks** (cosmetics, prestige resets, consumables, event-chain entry fees, crafting taxes).
- **Expected Value (EV) math:** calculate `EV = sum(outcome_value * probability)` for every generator, drop table, and crafting loop (for example: `10G * 0.70 + 20G * 0.20 + 30G * 0.10 = 14G` per attempt). Verify that sinks scale alongside late-game faucets so `Source` and `Sink` curves move together without runaway stockpiling.
- **Inflation telemetry (`AnalyticsService:LogEconomyEvent`):** log from the server *only after* the transaction succeeds, passing `FlowType` (`Source` or `Sink`), currency name (keep to `<= 5` primary currencies in dashboard), positive amount, ending balance, `transactionType` (`<= 20` categories before `"Other"` bucketing), and `itemSku` (`<= 100` SKUs). Track earned vs purchased currency spend separately.

## Product types, pricing, and payouts

| Product | Rules & mechanics | Creator share & limits |
| :--- | :--- | :--- |
| Developer Product | Repeatable consumables; `1` to `1B` Robux; handled via single `ProcessReceipt` callback with idempotent `PurchaseId` storage | `70%` creator share (`30%` Marketplace fee); cross-game sales disabled (use Robux Transfers) |
| Game Pass | Permanent perk while owned; check `UserOwnsGamePassAsync` at point of use (never cache/save); Buy Robux page passes require `50` to `800` Robux | `70%`; **Free Trials** fire `PromptGamePassPurchaseFinished` on start only; gate permanent grants on `GetPassOwnershipAsync(...).Owned` |
| Subscription | Recurring bundles, VIP, season passes; `>= 49` Robux or `$2.99`..`$14.99` local tiers; server check via `GetUserSubscriptionStatusAsync` | `70%` Robux (`70%` month 1, `100%` month 2+ on local currency paid in Robux at `$0.01`/Robux after store fees); 60-day price change lock (`>= 30`d notice on increases); deleting active sub refunds full Robux |
| Creator Rewards | Replaced Premium Payouts: Daily Engagement (`5` Robux/day per Active Spender >=10 min in first 3 games) + Audience Expansion (`35%` on first `$100` over 60d) | Paid as Earned Robux (60-day hold on expansion rewards) |
| DevEx | Cash out `>= 30,000` Earned Robux; standard `$0.0038`/Robux (`$0.0054` for eligible US 18+ payer purchases) | US 18+ rate requires R15/custom humanoid or non-humanoid 100% of active playtime (zero R6 spawns) |

- **Regional & Managed Pricing:** Regional Pricing spans `30%` to `100%` of base price; Price Optimization requires `~60,000` transactions in 30 days (smaller games should A/B test prices via `Experiments` + `Configs`). Protect trades and gifts from cross-region price arbitrage using `MarketplaceService:GetUsersPriceLevelsAsync(userIds)` (`1..1000`, where `1000` is global full price).
- **Refund revocation:** handle the Open Cloud `Transaction Refunded` webhook (covers Developer Products, Passes, Private Servers, Paid Access) to revoke durable items server-side; verify webhook signatures.

## Paid random items, ads, and anti-dark-patterns

- **Scope of Paid Random Items:** covers Capsules (eggs, wheels, chests), Enhancements (random upgrade chance), Combinations (fusing), and Probability Modifiers (luck boosts, pity counters, rate-ups) bought directly with Robux OR indirectly with Robux-purchased currency. Free gameplay-only drops are exempt.
- **When `ArePaidRandomItemsRestricted == true`:** enforce one of 6 approved treatments: (1) free earnable path, (2) fixed disclosed deterministic sequence, (3) direct purchase at expected value, (4) hide/remove item, (5) block purchase with clear message, or (6) block entry to that feature area.
- **When `IsPaidItemTradingAllowed == false`:** block trading of paid random items or Robux-bought items for that player.
- **Rewarded Video & Immersive Ads:** gate on `AreAdsAllowed`; never offer rewarded formats or ad-reward mechanics to players under 13, who may see other age-appropriate ads (eligible creators `13+` ID-verified, public game with `>= 2,000` monthly unique visitors; `6` to `30`s video); check `AdService:GetAdAvailabilityNowAsync`, build the reward with `CreateAdRewardFromDevProductId`, and grant a small Developer Product via `ProcessReceipt` after `AdService:ShowRewardedVideoAdAsync`, never Robux or a random item.
- **Kids/Select & anti-dark-pattern standards:** keep discounts real (never perpetually "on sale"), avoid fake timers or artificial scarcity, replace aggressive prompts ("GET IT NOW!") with neutral labels ("View Item"), and ship Kids/Select games without paid random items in v1 (using direct cosmetics or previewable deterministic eggs instead).
