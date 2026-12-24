---
name: data-analytics
description: "Diagnoses Roblox acquisition, engagement, retention, and monetization funnels using Creator Hub Analytics, AnalyticsService instrumentation, Experiments, and the Open Cloud Analytics Query API. Separates CTR vs QPTR vs bounce vs D1/D7 vs ARPDAU bottlenecks to prescribe targeted fixes in thumbnails, onboarding, economy, or client stability."
license: MIT
compatibility: "Roblox AnalyticsService, Creator Hub Analytics, Experiments, Open Cloud Analytics Query API"
metadata:
  version: "2.1.4"
  pack: "growth-pm"
allowed-tools: "Read Grep Glob"
---

# Roblox analytics triage and experiment readouts

Turn telemetry into specific, testable product decisions by isolating where players drop in the funnel instead of guessing across thumbnails, onboarding, crashes, and pricing.

Goal order: isolate the exact funnel bottleneck, verify sample sufficiency and instrumentation limits, prescribe the narrowest discipline fix, guard experiment validity.

## Funnel bottleneck diagnostic matrix

| Observed symptom | Probable root layer | Target fix & hand-off |
| :--- | :--- | :--- |
| Low Home impressions / low CTR | Icon (`150x150`) or thumbnail clarity, title/genre mismatch | Run 2-5 variant Thumbnail Personalization (`art-2d` -> `growth-publishing`) |
| High CTR but low QPTR / high `< 60s` bounce | Expectation mismatch, slow load, or spawn crash/OOM | Align thumbnail to live game (`growth-publishing`), check `Place Version` OOM/crash (`eng-debug`) |
| Drop in `61-180s` or Step 1-3 onboarding funnel | Tutorial friction, unclear objective, mobile UI block | Shorten FTUE to `< 5` min hook (`design-systems`), audit mobile `ScreenInsets` (`ui-ux-design`) |
| Strong D1, steep D7/D30 drop | Weak mid/long progression or missing social co-play | Add visible D7 quests/collections & 2-4 wk updates (`design-systems`, `growth-publishing`) |
| Strong retention, low Payer Conversion / ARPDAU | Price points, product mix, or broken `ProcessReceipt` | Run price/starter-pack `Experiments` (`economy-monetization`), audit receipts (`eng-review`) |
| Rising currency balances, falling sink velocity | Uncapped late-game faucets | Instrument `LogEconomyEvent` sources/sinks and add sinks (`economy-monetization`) |

## Reference routing

- [funnel-and-experiments.md](references/funnel-and-experiments.md): dashboard access thresholds (`10` / `100` / `1,000` DAU), Open Cloud Analytics Query API (`universe.analytics:read`), `AnalyticsService` rate and cardinality limits, cohort lag rules, and `Experiments` / Sample Ratio Mismatch readouts

## Analytical workflow

1. **Check threshold eligibility:** full Creator Hub KPIs require `> 10` DAU and `10+` playtime hours over `7` consecutive days; Similar Experiences benchmarks and Alerts require `100+` DAU; `Experiments` typically need `1,000+` DAU. Below threshold, rely on `Error Report`, `View Events`, and directed playtest notes.
2. **Verify instrumentation hygiene:** ensure `AnalyticsService` calls run on the **server** in published places only, stay within `120 + 20 * CCU` requests/min, and respect cardinality limits so key dimensions do not collapse into `"Other"`.
3. **Separate cohort lag from live changes:** `D7` and `D30` retention curves index on first-play cohort date; do not misread incomplete recent cohorts or post-spike tourist dilution as product regressions.
4. **Validate experiments before calling winners:** enforce `14-60` day runs, check Sample Ratio Mismatch (`SRM`) in the first 24 hours, isolate concurrent edits, and register players via `GetConfigForPlayerAsync():GetValue()` only when they actually reach the tested feature.

## Connected skills

| Hand-off need | Target skill | MCP URI |
| :--- | :--- | :--- |
| Apply CTR/QPTR fixes to thumbnails, icons, and listings | [growth-publishing](../growth-publishing/SKILL.md) | `skill://roblox-optimum/growth-pm/growth-publishing` |
| Feed experiment outcomes and Alerts into release gates | [pm-production](../pm-production/SKILL.md) | `skill://roblox-optimum/growth-pm/pm-production` |
| Fix early bounce, onboarding pacing, and D1/D7 loops | `design-systems` | `skill://roblox-optimum/design-economy/design-systems` |
| Fix currency inflation, pricing, and payer conversion | `economy-monetization` | `skill://roblox-optimum/design-economy/economy-monetization` |
| Escalate `Place Version` crashes, OOM exits, or errors | `eng-debug` | `skill://roblox-optimum/engineering/eng-debug` |
